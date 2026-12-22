"use strict";
const {
  safeStorage,
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  Menu,
} = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { createJournal, decode, encode, MAX } = require("./storage.cjs");
app.setName("Forge");
let win, journal;
const root = __dirname;
const safe =
  (fn) =>
  (event, ...args) => {
    if (
      event.sender !== win?.webContents ||
      event.senderFrame !== win.webContents.mainFrame
    )
      return { ok: false, error: "invalid sender" };
    try {
      return { ok: true, value: fn(...args) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  };
const trusted = (e) =>
  e.sender === win?.webContents && e.senderFrame === win.webContents.mainFrame;
function handlers() {
  ipcMain.on("forge:load", (e) => {
    e.returnValue = safe(() => journal.load()?.data || null)(e);
  });
  ipcMain.on("forge:save", (e, value) => {
    e.returnValue = safe((v) => journal.save(v))(e, value);
  });
  ipcMain.on("forge:history", (e) => {
    e.returnValue = safe(() => journal.history())(e);
  });
  ipcMain.handle("forge:export", async (e, value) => {
    if (!trusted(e)) return { ok: false, error: "invalid sender" };
    try {
      const data = encode(value);
      const result = await dialog.showSaveDialog(win, {
        title: "export journal backup",
        defaultPath: "forge-" + new Date().toISOString().slice(0, 10) + ".json",
        filters: [{ name: "Forge backup", extensions: ["json"] }],
      });
      if (result.canceled) return { ok: true, value: false };
      fs.writeFileSync(result.filePath, data, {
        encoding: "utf8",
        flush: true,
      });
      return { ok: true, value: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  ipcMain.handle("forge:csv", async (e, value) => {
    if (!trusted(e)) return { ok: false };
    try {
      const r = await dialog.showSaveDialog(win, {
        defaultPath: "forge.csv",
        filters: [{ name: "CSV", extensions: ["csv"] }],
      });
      if (!r.canceled) fs.writeFileSync(r.filePath, value, { flush: true });
      return { ok: true, value: !r.canceled };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  ipcMain.on("forge:photo", (e, key, v) => {
    e.returnValue = safe(() => {
      const dir = path.join(app.getPath("userData"), "photos");
      fs.mkdirSync(dir, { recursive: true });
      if (key === "list")
        return fs.readdirSync(dir).filter((k) => /^\d{4}-\d\d-\d\d$/.test(k));
      if (!/^\d{4}-\d\d-\d\d$/.test(key)) throw Error("invalid date");
      const file = path.join(dir, key);
      if (v === "delete") fs.unlinkSync(file);
      else if (v) {
        if (!v.startsWith("data:image/jpeg;base64,") || v.length > 6000000)
          throw Error("invalid photo");
        fs.writeFileSync(file, safeStorage.encryptString(v), {
          flag: "wx",
          flush: true,
        });
      } else return safeStorage.decryptString(fs.readFileSync(file));
    })(e);
  });
  ipcMain.handle("forge:restore", async (e, id) => {
    if (!trusted(e)) return { ok: false, error: "invalid sender" };
    try {
      const v = journal.revision(id);
      if (!v) throw Error("revision not found");
      const confirm = await dialog.showMessageBox(win, {
        type: "question",
        buttons: ["Cancel", "Restore version"],
        defaultId: 0,
        cancelId: 0,
        title: "Restore version?",
        message: "Restore the selected saved version?",
        detail: "The current version will remain in history.",
      });
      if (confirm.response !== 1) return { ok: true, value: null };
      return { ok: true, value: journal.restore(id) };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  ipcMain.handle("forge:folder", async (e) => {
    if (!trusted(e)) return { ok: false, error: "invalid sender" };
    const err = await shell.openPath(app.getPath("userData"));
    return err ? { ok: false, error: err } : { ok: true, value: true };
  });
}
function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    title: "Forge",
    width: 1380,
    height: 900,
    minWidth: 880,
    minHeight: 640,
    backgroundColor: "#0c0c0d",
    show: false,
    autoHideMenuBar: true,
    icon: path.join(root, "icon-512.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const u = new URL(url);
      if (
        u.protocol === "https:" &&
        [
          "pubmed.ncbi.nlm.nih.gov",
          "www.nin.res.in",
          "acsm.org",
          "fdc.nal.usda.gov",
        ].includes(u.hostname)
      )
        shell.openExternal(url);
    } catch {}
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault();
  });
  win.webContents.session.setPermissionRequestHandler((_w, _p, cb) =>
    cb(false),
  );
  win.on("closed", () => {
    win = null;
  });
  win.once("ready-to-show", () => win.show());
  win.loadFile(path.join(root, "index.html"));
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    try {
      if (!safeStorage.isEncryptionAvailable())
        throw Error("Windows encryption unavailable");
      journal = createJournal(
        path.join(app.getPath("userData"), "journal.sqlite"),
        safeStorage,
      );
      handlers();
      createWindow();
    } catch (e) {
      dialog.showErrorBox(
        "Forge storage error",
        e.message + "\nYour saved files have been left intact.",
      );
      app.quit();
    }
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => {
    try {
      journal?.close();
    } catch {}
  });
}
