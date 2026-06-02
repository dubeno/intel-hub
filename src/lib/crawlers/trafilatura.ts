import "server-only";

import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";
import { extractToCrawlItem, extractBatch } from "./extractor";

const schema = Type.Object({
  url: Type.String({ description: "要提取正文的网页 URL" }),
  limit: Type.Optional(Type.Number({ description: "提取页面数量，默认 1" })),
});

export async function crawlTrafilatura(
  urls: string[],
  limit = 5,
): Promise<CrawlItem[]> {
  const contents = await extractBatch(urls, limit);
  return contents.map((c) => ({
    title: c.title,
    url: c.url,
    text: c.textContent.slice(0, 500),
  }));
}

export function createTrafilaturaTool(url: string, limit = 1): AgentTool<typeof schema> {
  return {
    name: "trafilatura",
    label: "正文提取",
    description: "智能提取网页正文内容（Readability）",
    parameters: schema,
    execute: async () => {
      const urls = [url];
      const items = await crawlTrafilatura(urls, limit);
      const text = items.map((i) => `${i.title}\n${i.text}`).join("\n\n") || "未提取到内容";
      return {
        content: [{ type: "text" as const, text: `提取 ${items.length} 个页面` }],
        details: items,
      };
    },
  };
}
