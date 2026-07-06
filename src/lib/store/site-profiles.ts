import "server-only";

import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import { getDataDir } from "@/lib/paths";

export interface SiteProfileSelectors {
  item: string;
  title: string;
  link: string;
  snippet: string;
}

export interface SiteProfile {
  domain: string;
  selectors: SiteProfileSelectors;
  learnedAt: string;
  sourceUrl?: string;
  lastOk?: string;
  failCount: number;
  stale?: boolean;
  confidence?: number;
}

const PROFILES_DIR = join(getDataDir(), "site-profiles");

function ensureDir() {
  if (!existsSync(PROFILES_DIR)) mkdirSync(PROFILES_DIR, { recursive: true });
}

function profilePath(domain: string): string {
  const safe = domain.replace(/[^a-zA-Z0-9.-]/g, "_");
  return join(PROFILES_DIR, `${safe}.yaml`);
}

export function domainFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function loadSiteProfile(domain: string): SiteProfile | null {
  ensureDir();
  const path = profilePath(domain);
  if (!existsSync(path)) return null;
  try {
    const parsed = YAML.parse(readFileSync(path, "utf-8")) as Partial<SiteProfile>;
    if (!parsed?.domain || !parsed.selectors?.item) return null;
    return {
      domain: parsed.domain,
      selectors: {
        item: parsed.selectors.item,
        title: parsed.selectors.title || "a",
        link: parsed.selectors.link || "a",
        snippet: parsed.selectors.snippet || "",
      },
      learnedAt: parsed.learnedAt ?? "",
      sourceUrl: parsed.sourceUrl,
      lastOk: parsed.lastOk,
      failCount: parsed.failCount ?? 0,
      stale: parsed.stale ?? false,
      confidence: parsed.confidence,
    };
  } catch {
    return null;
  }
}

export function saveSiteProfile(profile: SiteProfile): void {
  ensureDir();
  writeFileSync(profilePath(profile.domain), YAML.stringify(profile), "utf-8");
}

export function listSiteProfiles(): SiteProfile[] {
  ensureDir();
  const profiles: SiteProfile[] = [];
  for (const f of readdirSync(PROFILES_DIR)) {
    if (!f.endsWith(".yaml") && !f.endsWith(".yml")) continue;
    try {
      const parsed = YAML.parse(readFileSync(join(PROFILES_DIR, f), "utf-8")) as Partial<SiteProfile>;
      if (parsed?.domain && parsed.selectors?.item) {
        profiles.push({
          domain: parsed.domain,
          selectors: {
            item: parsed.selectors.item,
            title: parsed.selectors.title || "a",
            link: parsed.selectors.link || "a",
            snippet: parsed.selectors.snippet || "",
          },
          learnedAt: parsed.learnedAt ?? "",
          sourceUrl: parsed.sourceUrl,
          lastOk: parsed.lastOk,
          failCount: parsed.failCount ?? 0,
          stale: parsed.stale ?? false,
          confidence: parsed.confidence,
        });
      }
    } catch {
      // skip corrupt file
    }
  }
  return profiles;
}

export function deleteSiteProfile(domain: string): boolean {
  const path = profilePath(domain);
  if (!existsSync(path)) return false;
  unlinkSync(path);
  return true;
}

export function markProfileSuccess(domain: string): void {
  const profile = loadSiteProfile(domain);
  if (!profile) return;
  saveSiteProfile({
    ...profile,
    lastOk: new Date().toISOString(),
    failCount: 0,
    stale: false,
  });
}

export function markProfileFailure(domain: string): void {
  const profile = loadSiteProfile(domain);
  if (!profile) return;
  const failCount = (profile.failCount ?? 0) + 1;
  saveSiteProfile({
    ...profile,
    failCount,
    stale: failCount >= 2 ? true : profile.stale,
  });
}
