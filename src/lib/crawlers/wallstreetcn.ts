import "server-only";

import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

interface LiveItem {
  id: number;
  title?: string;
  content_text: string;
  display_time: number;
  uri: string;
}

interface NewsItem {
  resource_type?: string;
  resource: {
    id: number;
    title?: string;
    content_short: string;
    display_time: number;
    uri: string;
    type?: string;
  };
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

async function fetchLive(limit = 20): Promise<CrawlItem[]> {
  const res = await fetch(
    `https://api-one.wallstcn.com/apiv1/content/lives?channel=global-channel&limit=${limit}`,
    { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) },
  );
  const json = (await res.json()) as { data: { items: LiveItem[] } };
  return json.data.items.map((k) => ({
    title: k.title || k.content_text.replace(/<[^>]+>/g, ""),
    url: k.uri || `https://wallstreetcn.com/live/${k.id}`,
    text: k.content_text.replace(/<[^>]+>/g, "").slice(0, 300),
  }));
}

async function fetchNews(limit = 20): Promise<CrawlItem[]> {
  const res = await fetch(
    `https://api-one.wallstcn.com/apiv1/content/information-flow?channel=global-channel&accept=article&limit=${limit}`,
    { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) },
  );
  const json = (await res.json()) as { data: { items: NewsItem[] } };
  return json.data.items
    .filter((k) => k.resource_type !== "theme" && k.resource_type !== "ad" && k.resource.type !== "live")
    .map(({ resource: h }) => ({
      title: h.title || h.content_short,
      url: h.uri,
      text: h.content_short.slice(0, 300),
    }));
}

const schema = Type.Object({
  limit: Type.Optional(Type.Number({ description: "返回条数，默认 20" })),
});

export function createWallstreetcnTool(limit = 20): AgentTool<typeof schema> {
  return {
    name: "wallstreetcn",
    label: "华尔街见闻",
    description: "华尔街见闻实时快讯",
    parameters: schema,
    execute: async () => {
      const items = await fetchLive(limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条快讯` }],
        details: items,
      };
    },
  };
}

export function createWallstreetcnNewsTool(limit = 20): AgentTool<typeof schema> {
  return {
    name: "wallstreetcn-news",
    label: "华尔街见闻资讯",
    description: "华尔街见闻深度资讯",
    parameters: schema,
    execute: async () => {
      const items = await fetchNews(limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 篇资讯` }],
        details: items,
      };
    },
  };
}
