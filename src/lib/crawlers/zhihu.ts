import "server-only";

import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

interface ZhihuFeed {
  target: {
    title_area: { text: string };
    excerpt_area: { text: string };
    metrics_area: { text: string };
    link: { url: string };
  };
}

async function fetchZhihuHot(limit = 20): Promise<CrawlItem[]> {
  const res = await fetch(
    `https://www.zhihu.com/api/v3/feed/topstory/hot-list-web?limit=${limit}&desktop=true`,
    {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      signal: AbortSignal.timeout(10_000),
    },
  );
  const json = (await res.json()) as { data: ZhihuFeed[] };
  return json.data.map((k) => ({
    title: k.target.title_area.text,
    url: k.target.link.url,
    text: `${k.target.metrics_area.text} — ${k.target.excerpt_area.text}`.slice(0, 300),
  }));
}

const schema = Type.Object({
  limit: Type.Optional(Type.Number({ description: "返回条数，默认 20" })),
});

export function createZhihuTool(limit = 20): AgentTool<typeof schema> {
  return {
    name: "zhihu",
    label: "知乎热榜",
    description: "知乎热门话题",
    parameters: schema,
    execute: async () => {
      const items = await fetchZhihuHot(limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条热榜` }],
        details: items,
      };
    },
  };
}
