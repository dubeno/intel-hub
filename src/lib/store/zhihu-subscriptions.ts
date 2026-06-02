import "server-only";

import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import { getConfigDir } from "../paths";

export interface ZhihuSubscription {
  slug: string;
  name: string;
  enabled: boolean;
}

const CONFIG_PATH = join(getConfigDir(), "zhihu-subscriptions.yaml");

let _cache: ZhihuSubscription[] | null = null;
let _cacheTime = 0;
const CACHE_TTL = 5000;

export function listSubscriptions(): ZhihuSubscription[] {
  const now = Date.now();
  if (_cache && now - _cacheTime < CACHE_TTL) return _cache;

  if (!existsSync(CONFIG_PATH)) {
    _cache = [];
    _cacheTime = now;
    return [];
  }

  const raw = readFileSync(CONFIG_PATH, "utf-8");
  const parsed = YAML.parse(raw);
  const subs: ZhihuSubscription[] = (parsed?.subscriptions ?? []).map((s: any) => ({
    slug: s.slug,
    name: s.name || s.slug,
    enabled: s.enabled ?? true,
  }));

  _cache = subs;
  _cacheTime = now;
  return subs;
}

export function saveSubscriptions(subs: ZhihuSubscription[]): void {
  const yaml = YAML.stringify({ subscriptions: subs });
  writeFileSync(CONFIG_PATH, yaml, "utf-8");
  _cache = null;
}

export function addSubscription(slug: string, name?: string): ZhihuSubscription {
  const subs = listSubscriptions();
  if (subs.find((s) => s.slug === slug)) {
    throw new Error(`已订阅: ${slug}`);
  }
  const sub: ZhihuSubscription = { slug, name: name || slug, enabled: true };
  saveSubscriptions([...subs, sub]);
  return sub;
}

export function removeSubscription(slug: string): boolean {
  const subs = listSubscriptions();
  const filtered = subs.filter((s) => s.slug !== slug);
  if (filtered.length === subs.length) return false;
  saveSubscriptions(filtered);
  return true;
}
