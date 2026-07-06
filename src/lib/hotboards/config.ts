import "server-only";

import { existsSync, readFileSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import { getConfigDir } from "@/lib/paths";

export type HotBoardProvider = "newsnow" | "self";

export interface HotBoardSourceConfig {
  id: string;
  provider: HotBoardProvider;
  name?: string;
  subtitle?: string;
}

export interface HotBoardsConfig {
  newsnowBaseUrl: string;
  sources: HotBoardSourceConfig[];
}

/** NewsNow sources.json 常用显示名（id → 平台名） */
export const NEWSNOW_SOURCE_NAMES: Record<string, { name: string; subtitle?: string }> = {
  baidu: { name: "百度热搜", subtitle: "热搜" },
  weibo: { name: "微博", subtitle: "实时热搜" },
  zhihu: { name: "知乎", subtitle: "热榜" },
  "bilibili-hot-search": { name: "哔哩哔哩", subtitle: "热搜" },
  "bilibili-hot-video": { name: "哔哩哔哩", subtitle: "热门视频" },
  toutiao: { name: "今日头条", subtitle: "热榜" },
  thepaper: { name: "澎湃新闻", subtitle: "热榜" },
  "cls-telegraph": { name: "财联社", subtitle: "电报" },
  "cls-hot": { name: "财联社", subtitle: "热门" },
  "wallstreetcn-quick": { name: "华尔街见闻", subtitle: "快讯" },
  "wallstreetcn-news": { name: "华尔街见闻", subtitle: "资讯" },
  jin10: { name: "金十数据", subtitle: "快讯" },
  "36kr-quick": { name: "36氪", subtitle: "快讯" },
  "36kr-renqi": { name: "36氪", subtitle: "人气榜" },
  "v2ex-share": { name: "V2EX", subtitle: "最新分享" },
  hackernews: { name: "Hacker News", subtitle: "热门" },
  "github-trending-today": { name: "GitHub", subtitle: "Trending" },
  ithome: { name: "IT之家", subtitle: "快讯" },
  juejin: { name: "稀土掘金", subtitle: "热榜" },
  "chongbuluo-hot": { name: "虫部落", subtitle: "最热" },
  coolapk: { name: "酷安", subtitle: "今日最热" },
  douyin: { name: "抖音", subtitle: "热榜" },
  hupu: { name: "虎扑", subtitle: "热帖" },
  tieba: { name: "百度贴吧", subtitle: "热议" },
  solidot: { name: "Solidot", subtitle: "科技" },
  sspai: { name: "少数派", subtitle: "热门" },
  bilibili: { name: "哔哩哔哩", subtitle: "热搜" },
  chongbuluo: { name: "虫部落", subtitle: "最新" },
  cls: { name: "财联社", subtitle: "电报" },
  wallstreetcn: { name: "华尔街见闻", subtitle: "快讯" },
  "36kr": { name: "36氪", subtitle: "快讯" },
  v2ex: { name: "V2EX", subtitle: "分享" },
};

const CONFIG_PATH = join(getConfigDir(), "hotboards.yaml");

const DEFAULT_CONFIG: HotBoardsConfig = {
  newsnowBaseUrl: "https://newsnow.busiyi.world",
  sources: [
    { id: "baidu", provider: "newsnow" },
    { id: "bilibili-hot-search", provider: "newsnow" },
    { id: "zhihu", provider: "newsnow" },
    { id: "cls-telegraph", provider: "newsnow" },
  ],
};

let _cache: HotBoardsConfig | null = null;
let _cacheTime = 0;

export function invalidateHotBoardsCache(): void {
  _cache = null;
  _cacheTime = 0;
}

export function loadHotBoardsConfig(): HotBoardsConfig {
  const now = Date.now();
  if (_cache && now - _cacheTime < 5000) return _cache;

  if (!existsSync(CONFIG_PATH)) {
    _cache = DEFAULT_CONFIG;
    _cacheTime = now;
    return DEFAULT_CONFIG;
  }

  try {
    const parsed = YAML.parse(readFileSync(CONFIG_PATH, "utf-8")) as Partial<HotBoardsConfig>;
    const config: HotBoardsConfig = {
      newsnowBaseUrl: parsed.newsnowBaseUrl || DEFAULT_CONFIG.newsnowBaseUrl,
      sources: Array.isArray(parsed.sources)
        ? parsed.sources
            .filter((s) => s?.id)
            .map((s) => ({
              id: String(s.id),
              provider: (s.provider === "self" ? "self" : "newsnow") as HotBoardProvider,
              name: s.name,
              subtitle: s.subtitle,
            }))
        : DEFAULT_CONFIG.sources,
    };
    _cache = config;
    _cacheTime = now;
    return config;
  } catch {
    _cache = DEFAULT_CONFIG;
    _cacheTime = now;
    return DEFAULT_CONFIG;
  }
}

export function resolveSourceMeta(src: HotBoardSourceConfig): { name: string; subtitle: string } {
  if (src.name) {
    return { name: src.name, subtitle: src.subtitle ?? "热榜" };
  }
  const meta = NEWSNOW_SOURCE_NAMES[src.id];
  if (meta) return { name: meta.name, subtitle: src.subtitle ?? meta.subtitle ?? "热榜" };
  return { name: src.id, subtitle: src.subtitle ?? "热榜" };
}

export function listCatalogIds(): string[] {
  return Object.keys(NEWSNOW_SOURCE_NAMES);
}
