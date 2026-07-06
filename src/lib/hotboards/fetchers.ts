import "server-only";

import { crawlRssFeed } from "../crawlers/rss";
import { filterByPools } from "../filters";
import { loadContentFilters } from "../store/content-filters";
import {
  loadHotBoardsConfig,
  resolveSourceMeta,
  type HotBoardSourceConfig,
} from "./config";
import { fetchNewsNowBoard } from "./newsnow";
import { clsSign } from "./sign";
import type { HotBoard, HotBoardItem } from "./types";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "User-Agent": UA, ...init?.headers },
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

function baiduTag(item: {
  hotTag?: string;
  newHotName?: string;
  labelTagName?: string;
}): string | undefined {
  if (item.newHotName) return item.newHotName;
  if (item.labelTagName) return item.labelTagName;
  if (item.hotTag === "1") return "热";
  if (item.hotTag === "3") return "沸";
  return undefined;
}

function bilibiliTag(wordType?: number): string | undefined {
  const map: Record<number, string> = { 4: "新", 5: "热", 7: "直播", 9: "梗", 12: "独家" };
  return wordType !== undefined ? map[wordType] : undefined;
}

const SELF_FETCHERS: Record<string, (limit: number) => Promise<HotBoardItem[]>> = {
  baidu: async (limit) => {
    const json = await fetchJson<{
      data?: { cards?: Array<{ content?: Array<{ content?: Array<Record<string, unknown>> }> }> };
    }>("https://top.baidu.com/api/board?platform=wise&tab=realtime");
    const list = json.data?.cards?.[0]?.content?.[0]?.content ?? [];
    return list
      .filter((x) => typeof x.word === "string" && x.word)
      .slice(0, limit)
      .map((x) => ({
        title: String(x.word),
        url: String(x.url ?? `https://www.baidu.com/s?wd=${encodeURIComponent(String(x.word))}`),
        tag: baiduTag(x as Parameters<typeof baiduTag>[0]),
      }));
  },
  bilibili: async (limit) => {
    const json = await fetchJson<{
      data?: { trending?: { list?: Array<{ show_name?: string; keyword?: string; word_type?: number }> } };
    }>(`https://api.bilibili.com/x/web-interface/search/square?limit=${Math.min(limit, 50)}`);
    return (json.data?.trending?.list ?? []).slice(0, limit).map((x) => ({
      title: x.show_name || x.keyword || "",
      url: `https://search.bilibili.com/all?keyword=${encodeURIComponent(x.keyword || x.show_name || "")}`,
      tag: bilibiliTag(x.word_type),
    }));
  },
  chongbuluo: async (limit) => {
    const items = await crawlRssFeed(
      "https://www.chongbuluo.com/forum.php?mod=guide&view=hot&rss=1",
      limit,
    );
    return items.map((x) => ({ title: x.title, url: x.url }));
  },
  cls: async (limit) => {
    const paramStr = "app=CailianpressWeb&os=web&page=1&size=20&sv=8.4.6";
    const url = `https://www.cls.cn/v2/article/hot/list?${paramStr}&sign=${clsSign(paramStr)}`;
    const json = await fetchJson<{
      data?: Array<{ title?: string; id?: number; brief?: string }>;
    }>(url, { headers: { Referer: "https://www.cls.cn/" } });
    return (json.data ?? []).slice(0, limit).map((x) => ({
      title: x.title || x.brief || "",
      url: x.id ? `https://www.cls.cn/detail/${x.id}` : "https://www.cls.cn/",
    }));
  },
};

function applyHotBoardFilters(items: HotBoardItem[]): HotBoardItem[] {
  const pools = loadContentFilters();
  return filterByPools(items, pools, (item) => item.title).kept;
}

async function fetchSelfBoard(src: HotBoardSourceConfig, limit: number): Promise<HotBoard> {
  const meta = resolveSourceMeta(src);
  const fetcher = SELF_FETCHERS[src.id];

  if (!fetcher) {
    return {
      id: src.id,
      name: meta.name,
      subtitle: meta.subtitle,
      items: [],
      fetchedAt: new Date().toISOString(),
      error: `未知自爬源: ${src.id}`,
    };
  }

  try {
    const raw = await fetcher(limit);
    const items = applyHotBoardFilters(raw);
    return {
      id: src.id,
      name: meta.name,
      subtitle: meta.subtitle,
      items,
      fetchedAt: new Date().toISOString(),
    };
  } catch (e) {
    return {
      id: src.id,
      name: meta.name,
      subtitle: meta.subtitle,
      items: [],
      fetchedAt: new Date().toISOString(),
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

export async function fetchHotBoard(id: string, limit = 15): Promise<HotBoard> {
  const config = loadHotBoardsConfig();
  const src = config.sources.find((s) => s.id === id);
  if (!src) throw new Error(`unknown board: ${id}`);

  if (src.provider === "self") {
    return fetchSelfBoard(src, limit);
  }

  const meta = resolveSourceMeta(src);
  return fetchNewsNowBoard(src.id, config.newsnowBaseUrl, meta, limit);
}

export async function fetchAllHotBoards(limit = 15): Promise<HotBoard[]> {
  const config = loadHotBoardsConfig();
  return Promise.all(config.sources.map((s) => fetchHotBoard(s.id, limit)));
}

export function getHotBoardIds(): string[] {
  return loadHotBoardsConfig().sources.map((s) => s.id);
}

/** @deprecated use getHotBoardIds */
export const HOT_BOARD_IDS = getHotBoardIds();
