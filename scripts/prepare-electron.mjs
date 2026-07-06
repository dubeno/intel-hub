/** 将 static 复制到 standalone 内，避免 Electron 首次启动时再拷贝 */
import { cpSync, existsSync, mkdirSync } from "fs";
import { join } from "path";

const root = process.cwd();
const staticSrc = join(root, ".next", "static");
const standaloneBase = join(root, ".next", "standalone");

function resolveStandaloneDir(base) {
  if (existsSync(join(base, "server.js"))) return base;
  const nested = join(base, "intel-hub");
  if (existsSync(join(nested, "server.js"))) return nested;
  return base;
}

const standaloneDir = resolveStandaloneDir(standaloneBase);
const staticDest = join(standaloneDir, ".next", "static");

if (!existsSync(staticSrc)) {
  console.error("[prepare-electron] missing .next/static — run npm run build first");
  process.exit(1);
}

mkdirSync(join(standaloneDir, ".next"), { recursive: true });
cpSync(staticSrc, staticDest, { recursive: true });
console.log("[prepare-electron] copied static ->", staticDest);
