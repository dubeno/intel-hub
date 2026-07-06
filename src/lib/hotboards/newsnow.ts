import "server-only";

import { filterByPools } from "@/lib/filters";
import { loadContentFilters } from "@/lib/store/content-filters";
import type { HotBoard, HotBoardItem } from "./types";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

interface NewsNowItem {
  id: string | number;
  title: string;
  url: string;
  extra?: { info?: string; hover?: string };
}

interface NewsNowResponse {
  status: string;
  id: string;
  updatedTime: number | string;
  items: NewsNowItem[];
  error?: string;
}

function mapNewsNowItem(item: NewsNowItem): HotBoardItem {
  const tag = item.extra?.info?.slice(0, 8);
  return {
    title: item.title,
    url: item.url,
    tag: tag && tag.length <= 6 ? tag : undefined,
  };
}

export async function fetchNewsNowBoard(
  sourceId: string,
  baseUrl: string,
  meta: { name: string; subtitle: string },
  limit = 15,
): Promise<HotBoard> {
  const url = `${baseUrl.replace(/\/$/, "")}/api/s?id=${encodeURIComponent(sourceId)}&latest=true`;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`NewsNow HTTP ${res.status}`);

    const json = (await res.json()) as NewsNowResponse;
    if (!json.items?.length) throw new Error("NewsNow 返回空列表");

    const pools = loadContentFilters();
    const raw = json.items.slice(0, limit).map(mapNewsNowItem);
    const items = filterByPools(raw, pools, (i) => i.title).kept;

    const updated =
      typeof json.updatedTime === "number"
        ? new Date(json.updatedTime).toISOString()
        : new Date().toISOString();

    return {
      id: sourceId,
      name: meta.name,
      subtitle: meta.subtitle,
      items,
      fetchedAt: updated,
    };
  } catch (e) {
    return {
      id: sourceId,
      name: meta.name,
      subtitle: meta.subtitle,
      items: [],
      fetchedAt: new Date().toISOString(),
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
