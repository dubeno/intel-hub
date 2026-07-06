import "server-only";

import { filterByPools, isPathLikeTitle, type ContentFilterPools } from "@/lib/filters";
import type { CrawlItem } from "./types";

export type CrawlItemWithMeta = CrawlItem & { source: string; premium: boolean };

export function filterCrawlItems(
  items: CrawlItemWithMeta[],
  pools: ContentFilterPools,
): { items: CrawlItemWithMeta[]; removed: number } {
  const valid = items.filter((item) => !isPathLikeTitle(item.title));
  const garbageRemoved = items.length - valid.length;

  const { kept, removed } = filterByPools(
    valid,
    pools,
    (item) => `${item.title} ${item.text ?? ""}`,
  );
  return { items: kept, removed: removed + garbageRemoved };
}
