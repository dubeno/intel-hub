import "server-only";

import type { CrawlItem } from "./types";
import type { IndustryConfig } from "../store/industry";
import { getToolFactory, extractCrawlItems } from "./registry";

export type { CrawlItem } from "./types";
export { listRegisteredTypes } from "./registry";

export interface IndustryCrawlResult {
  items: Array<CrawlItem & { source: string; premium: boolean }>;
  errors: string[];
}

export async function crawlIndustrySources(
  industry: IndustryConfig,
  opts: { serpApiKey?: string; limitPerSource?: number } = {},
): Promise<IndustryCrawlResult> {
  const limit = opts.limitPerSource ?? 10;
  const items: IndustryCrawlResult["items"] = [];
  const errors: string[] = [];

  const tasks = industry.sources.map(async (entry) => {
    const factory = getToolFactory(entry.type);
    if (!factory) {
      errors.push(`未知数据源类型: ${entry.type}`);
      return;
    }

    const params: Record<string, unknown> = { ...entry, limit };
    if (entry.type === "google") {
      params.serpApiKey = opts.serpApiKey;
      if (entry.query) params.query = entry.query;
      if ((entry as any).timeFilter) params.timeFilter = (entry as any).timeFilter;
    }

    try {
      const tool = factory(params);
      const result = await tool.execute(`crawl-${entry.type}`, params);
      const crawlItems = extractCrawlItems(result);
      const sourceName = entry.name ?? entry.type;
      for (const item of crawlItems) {
        items.push({ ...item, source: sourceName, premium: entry.premium });
      }
    } catch (e) {
      errors.push(`${entry.type}: ${e}`);
    }
  });

  await Promise.allSettled(tasks);
  return { items, errors };
}
