import "server-only";

import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

export interface ScrapeSelectors {
  item: string;
  title: string;
  link: string;
  snippet: string;
}

export async function crawlBySelectors(
  pageUrl: string,
  selectors: ScrapeSelectors,
  maxItems = 15,
): Promise<CrawlItem[]> {
  try {
    const res = await fetch(pageUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const $ = load(await res.text());

    const items: CrawlItem[] = [];
    $(selectors.item).each((_, el) => {
      const $el = $(el);
      const title = $el.find(selectors.title).first().text().trim();
      let link = $el.find(selectors.link).first().attr("href")?.trim() ?? "";
      const snippet = $el.find(selectors.snippet).first().text().trim();

      if (link && !link.startsWith("http")) {
        try {
          const base = new URL(pageUrl);
          link = new URL(link, base.origin).href;
        } catch {
          // ignore malformed URLs
        }
      }
      if (title && link) {
        items.push({ title, url: link, text: snippet || title });
      }
    });
    return items.slice(0, maxItems);
  } catch {
    return [];
  }
}

const schema = Type.Object({
  url: Type.String(),
  selectors: Type.Object({
    item: Type.String(),
    title: Type.String(),
    link: Type.String(),
    snippet: Type.String(),
  }),
  limit: Type.Optional(Type.Number()),
});

export function createScrapeTool(url: string, selectors: ScrapeSelectors, limit: number): AgentTool<typeof schema> {
  return {
    name: "scrape",
    label: "网页抓取",
    description: `CSS 选择器抓取: ${url}`,
    parameters: schema,
    execute: async () => {
      const items = await crawlBySelectors(url, selectors, limit);
      return {
        content: [{ type: "text" as const, text: `抓取 ${items.length} 条内容` }],
        details: items,
      };
    },
  };
}
