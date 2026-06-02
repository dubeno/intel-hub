import "server-only";

import { load as cheerioLoad } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

async function fetch36kr(limit = 15): Promise<CrawlItem[]> {
  const res = await fetch("https://www.36kr.com/newsflashes", {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(10_000),
  });
  const html = await res.text();
  const $ = cheerioLoad(html);
  const items: CrawlItem[] = [];

  $(".newsflash-item").each((_, el) => {
    if (items.length >= limit) return false;
    const $el = $(el);
    const $a = $el.find("a.item-title");
    const href = $a.attr("href");
    const title = $a.text().trim();
    if (href && title) {
      items.push({
        title,
        url: `https://www.36kr.com${href}`,
        text: $el.find(".newsflash-item-summary").text().trim().slice(0, 300) || title,
      });
    }
  });

  return items;
}

const schema = Type.Object({
  limit: Type.Optional(Type.Number({ description: "返回条数，默认 15" })),
});

export function create36krTool(limit = 15): AgentTool<typeof schema> {
  return {
    name: "36kr",
    label: "36氪快讯",
    description: "36氪科技快讯",
    parameters: schema,
    execute: async () => {
      const items = await fetch36kr(limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条快讯` }],
        details: items,
      };
    },
  };
}
