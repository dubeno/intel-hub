import "server-only";

import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import type { ContentFilterPools } from "@/lib/filters";
import { getConfigDir } from "@/lib/paths";

const FILTERS_PATH = join(getConfigDir(), "filters.yaml");

const EMPTY: ContentFilterPools = { include: [], exclude: [] };

export function loadContentFilters(): ContentFilterPools {
  if (!existsSync(FILTERS_PATH)) return { ...EMPTY };
  try {
    const parsed = YAML.parse(readFileSync(FILTERS_PATH, "utf-8")) as Partial<ContentFilterPools>;
    return {
      include: Array.isArray(parsed?.include) ? parsed.include.filter(Boolean) : [],
      exclude: Array.isArray(parsed?.exclude) ? parsed.exclude.filter(Boolean) : [],
    };
  } catch {
    return { ...EMPTY };
  }
}

export function saveContentFilters(pools: ContentFilterPools): void {
  writeFileSync(
    FILTERS_PATH,
    YAML.stringify({ include: pools.include, exclude: pools.exclude }),
    "utf-8",
  );
}
