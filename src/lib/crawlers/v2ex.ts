import "server-only";

import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

interface V2exFeed {
  items: {
    id: string;
    title: string;
    url: string;
    date_modified?: string;
    date_published: string;
    content_html: string;
  }[];
}

async function fetchV2ex(limit = 20): Promise<CrawlItem[]> {
  const categories = ["create", "ideas", "programmer", "share"];
  const results = await Promise.allSettled(
    categories.map((cat) =>
      fetch(`https://www.v2ex.com/feed/${cat}.json`, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
        signal: AbortSignal.timeout(10_000),
      }).then((r) => r.json() as Promise<V2exFeed>),
    ),
  );

  const items = results
    .filter((r): r is PromiseFulfilledResult<V2exFeed> => r.status === "fulfilled")
    .flatMap((r) => r.value.items)
    .sort((a, b) => (b.date_modified ?? b.date_published).localeCompare(a.date_modified ?? a.date_published))
    .slice(0, limit);

  return items.map((k) => ({
    title: k.title,
    url: k.url,
    text: k.content_html.replace(/<[^>]+>/g, "").slice(0, 300),
  }));
}

const schema = Type.Object({
  limit: Type.Optional(Type.Number({ description: "返回条数，默认 20" })),
});

export function createV2exTool(limit = 20): AgentTool<typeof schema> {
  return {
    name: "v2ex",
    label: "V2EX",
    description: "V2EX 社区热门帖子",
    parameters: schema,
    execute: async () => {
      const items = await fetchV2ex(limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条帖子` }],
        details: items,
      };
    },
  };
}
