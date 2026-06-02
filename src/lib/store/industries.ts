import "server-only";

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import type { IndustryConfig, SourceEntry } from "./industry";

const INDUSTRIES_DIR = join(process.cwd(), "config", "industries");

let _cache: IndustryConfig[] | null = null;
let _cacheTime = 0;
const CACHE_TTL = 5000;

function ensureDir() {
  if (!existsSync(INDUSTRIES_DIR)) mkdirSync(INDUSTRIES_DIR, { recursive: true });
}

/** Convert old builtinSources + customSources format to unified sources */
function migrateOldFormat(parsed: Record<string, unknown>): SourceEntry[] {
  const sources: SourceEntry[] = [];

  // Old builtinSources: [{ id: "baai", premium: false }]
  const builtin = parsed.builtinSources as Array<{ id: string; premium?: boolean }> | undefined;
  if (builtin) {
    for (const s of builtin) {
      sources.push({ type: s.id, premium: s.premium ?? false });
    }
  }

  // Old customSources: [{ type: "rss"|"scrape", name, url, premium, selectors? }]
  const custom = parsed.customSources as Array<Record<string, unknown>> | undefined;
  if (custom) {
    for (const s of custom) {
      if (s.type === "scrape") {
        sources.push({
          type: "scrape",
          name: s.name as string,
          url: s.url as string,
          premium: (s.premium as boolean) ?? false,
          selectors: s.selectors as SourceEntry["selectors"],
        });
      } else {
        sources.push({
          type: "rss",
          name: s.name as string,
          url: s.url as string,
          premium: (s.premium as boolean) ?? false,
        });
      }
    }
  }

  return sources;
}

function parseIndustry(raw: string, filename: string): IndustryConfig | null {
  try {
    const parsed = YAML.parse(raw);
    if (!parsed?.slug || !parsed?.name) return null;

    // Support both new `sources` array and old `builtinSources`+`customSources`
    let sources: SourceEntry[];
    if (parsed.sources && Array.isArray(parsed.sources)) {
      sources = parsed.sources.map((s: Record<string, unknown>) => ({
        type: s.type as string,
        name: s.name as string | undefined,
        premium: (s.premium as boolean) ?? false,
        url: s.url as string | undefined,
        query: s.query as string | undefined,
        selectors: s.selectors as SourceEntry["selectors"],
      }));
    } else {
      sources = migrateOldFormat(parsed);
    }

    return {
      slug: parsed.slug,
      name: parsed.name,
      enabled: parsed.enabled ?? true,
      icon: parsed.icon ?? "",
      queries: parsed.queries ?? [],
      sources,
    };
  } catch {
    console.error(`Failed to parse industry config: ${filename}`);
    return null;
  }
}

export function listIndustries(): IndustryConfig[] {
  const now = Date.now();
  if (_cache && now - _cacheTime < CACHE_TTL) return _cache;

  ensureDir();
  const files = readdirSync(INDUSTRIES_DIR).filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"));
  const industries: IndustryConfig[] = [];

  for (const file of files) {
    const raw = readFileSync(join(INDUSTRIES_DIR, file), "utf-8");
    const industry = parseIndustry(raw, file);
    if (industry) industries.push(industry);
  }

  _cache = industries;
  _cacheTime = now;
  return industries;
}

export function getIndustry(slug: string): IndustryConfig | null {
  return listIndustries().find((i) => i.slug === slug) ?? null;
}

export function saveIndustry(config: IndustryConfig): void {
  ensureDir();
  const filePath = join(INDUSTRIES_DIR, `${config.slug}.yaml`);
  const yaml = YAML.stringify(config);
  writeFileSync(filePath, yaml, "utf-8");
  _cache = null;
}

export function deleteIndustry(slug: string): boolean {
  const filePath = join(INDUSTRIES_DIR, `${slug}.yaml`);
  if (!existsSync(filePath)) return false;
  unlinkSync(filePath);
  _cache = null;
  return true;
}

export function invalidateIndustryCache(): void {
  _cache = null;
}
