import "server-only";

import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

export async function crawlRssFeed(url: string, maxItems = 15): Promise<CrawlItem[]> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "pi-scheduler-intel/1.0" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const $ = load(xml, { xmlMode: true });

    const items: CrawlItem[] = [];
    $("item").each((_, el) => {
      const title = $(el).find("title").text().trim();
      const link = $(el).find("link").text().trim();
      const desc = $(el).find("description").text().trim();
      if (title && link) {
        items.push({ title, url: link, text: desc || title });
      }
    });

    // Also try Atom format
    if (items.length === 0) {
      $("entry").each((_, el) => {
        const title = $(el).find("title").text().trim();
        const link = $(el).find("link").attr("href")?.trim() ?? "";
        const desc = $(el).find("summary").text().trim() || $(el).find("content").text().trim();
        if (title && link) {
          items.push({ title, url: link, text: desc || title });
        }
      });
    }

    return items.slice(0, maxItems);
  } catch {
    return [];
  }
}

const schema = Type.Object({
  url: Type.String(),
  limit: Type.Optional(Type.Number()),
});

export function createRssTool(url: string, limit: number): AgentTool<typeof schema> {
  return {
    name: "rss",
    label: "RSS/Atom",
    description: `RSS 订阅: ${url}`,
    parameters: schema,
    execute: async () => {
      const items = await crawlRssFeed(url, limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条 RSS 条目` }],
        details: items,
      };
    },
  };
}
