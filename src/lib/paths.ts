import "server-only";

import { join } from "path";
import { existsSync, mkdirSync, cpSync } from "fs";

/** App root directory — overrides process.cwd() in Electron mode */
function getAppRoot(): string {
  return process.env.INTEL_HUB_ROOT ?? process.cwd();
}

/** Config directory (read-only defaults, writable user overrides) */
export function getConfigDir(): string {
  return join(getAppRoot(), "config");
}

/** Data directory (writable) */
export function getDataDir(): string {
  const dir = join(getAppRoot(), "data");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Initialize directories for Electron mode.
 * Copies default config from resources to userData on first run.
 */
export function ensureElectronDirs(): void {
  if (!process.env.INTEL_HUB_ROOT) return;

  const root = getAppRoot();
  const configDir = join(root, "config");

  if (!existsSync(configDir)) {
    // Copy default config from Electron resources
    const resPath = (process as any).resourcesPath as string | undefined;
    const srcConfig = resPath
      ? join(resPath, "config")
      : join(process.cwd(), "config");

    if (existsSync(srcConfig)) {
      mkdirSync(configDir, { recursive: true });
      cpSync(srcConfig, configDir, { recursive: true });
    }
  }

  const dataDir = join(root, "data");
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
}
