"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { validSnapshot, migrate } = require("./engine.js");
const MAX = 20 * 1024 * 1024;
const digest = (v) => crypto.createHash("sha256").update(v).digest("hex");
function encode(value) {
  if (!validSnapshot(value))
    throw Error("invalid journal format; no saved data was changed");
  const data = JSON.stringify(value);
  if (Buffer.byteLength(data) > MAX)
    throw Error("journal exceeds the storage limit");
  return data;
}
function decode(text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > MAX)
    throw Error("invalid or oversized backup");
  const parsed = JSON.parse(text);
  const value = migrate(parsed?.days ? parsed : parsed?.data);
  encode(value);
  return value;
}
function createJournal(filename, box = null) {
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  const sql = new DatabaseSync(filename);
  sql.exec(
    "PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS revisions (id INTEGER PRIMARY KEY, saved_at TEXT NOT NULL, contents TEXT NOT NULL, checksum TEXT NOT NULL);",
  );
  if (sql.prepare("PRAGMA quick_check").get().quick_check !== "ok") {
    sql.close();
    throw Error(
      "the journal database is damaged; its files have not been overwritten",
    );
  }
  const latest = sql.prepare(
    "SELECT id,saved_at,contents,checksum FROM revisions ORDER BY id DESC LIMIT 1",
  );
  function verify(row) {
    if (!row) return null;
    if (row.contents.startsWith("dpapi:"))
      row.contents = box.decryptString(
        Buffer.from(row.contents.slice(6), "base64"),
      );
    if (digest(row.contents) !== row.checksum)
      throw Error("saved revision checksum mismatch");
    return { id: row.id, date: row.saved_at, data: decode(row.contents) };
  }
  function save(value) {
    const contents = encode(value),
      check = digest(contents);
    sql.exec("BEGIN IMMEDIATE");
    try {
      const prior = latest.get();
      if (prior && prior.checksum === check && verify(prior)) {
        sql.exec("COMMIT");
        return prior.id;
      }
      const result = sql
        .prepare(
          "INSERT INTO revisions(saved_at,contents,checksum) VALUES(?,?,?)",
        )
        .run(
          new Date().toISOString(),
          box
            ? "dpapi:" + box.encryptString(contents).toString("base64")
            : contents,
          check,
        );
      // Keep recent transactions plus the last snapshot of each older day.
      if (Number(result.lastInsertRowid) % 50 === 0)
        sql.exec(
          "DELETE FROM revisions WHERE id < (SELECT max(id)-149 FROM revisions) AND id NOT IN (SELECT max(id) FROM revisions GROUP BY substr(saved_at,1,10))",
        );
      sql.exec("COMMIT");
      return Number(result.lastInsertRowid);
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  }
  return {
    load: () => verify(latest.get()),
    save,
    history: () =>
      sql
        .prepare(
          "SELECT id,saved_at as date FROM revisions ORDER BY id DESC LIMIT 365",
        )
        .all(),
    revision: (id) => {
      if (!Number.isSafeInteger(id) || id < 1) throw Error("invalid revision");
      return verify(
        sql
          .prepare(
            "SELECT id,saved_at,contents,checksum FROM revisions WHERE id=?",
          )
          .get(id),
      );
    },
    restore: (id) => {
      const row = verify(
        sql
          .prepare(
            "SELECT id,saved_at,contents,checksum FROM revisions WHERE id=?",
          )
          .get(id),
      );
      if (!row) throw Error("revision missing");
      save(row.data);
      return row.data;
    },
    close: () => sql.close(),
  };
}
module.exports = { createJournal, encode, decode, MAX };
