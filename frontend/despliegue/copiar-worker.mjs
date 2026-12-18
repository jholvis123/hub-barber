import { copyFileSync } from "node:fs";

for (const archivo of ["_worker.js", "_routes.json"]) {
  copyFileSync(new URL(archivo, import.meta.url), `dist/${archivo}`);
}
