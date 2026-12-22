import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    shell: process.platform === "win32" && cmd.endsWith(".cmd"),
  });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status || 1);
};
const builder = resolve(
  "node_modules/.bin/electron-builder" +
    (process.platform === "win32" ? ".cmd" : ""),
);
run(builder, ["--win", "dir", "--x64", "--publish", "never"]);
run(process.execPath, ["prepare.mjs"]);
const compiler = process.env.MAKENSIS || "makensis";
run(compiler, [process.platform === "win32" ? "/V3" : "-V3", "setup.nsi"]);
