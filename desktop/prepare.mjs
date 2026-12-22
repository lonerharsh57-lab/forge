import { readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const base = resolve("release/win-unpacked");
const files = [],
  dirs = [];
function scan(rel = "") {
  for (const x of readdirSync(resolve(base, rel), { withFileTypes: true })) {
    const p = (rel ? rel + "/" : "") + x.name;
    if (x.isDirectory()) {
      scan(p);
      dirs.push(p);
    } else if (x.isFile()) files.push(p);
  }
}
scan();
const nsis = (p) => p.replaceAll("/", "\\");
writeFileSync(
  "remove-package.nsh",
  [
    ...files.map((p) => 'Delete "$INSTDIR\\' + nsis(p) + '"'),
    ...dirs.map((p) => 'RMDir "$INSTDIR\\' + nsis(p) + '"'),
  ].join("\n") + "\n",
);
