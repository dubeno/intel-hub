import "server-only";

import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

interface Jin10Item {
  id: string;
  time: string;
  type: number;
  data: {
    title?: string;
    content?: string;
    source?: string;
    source_link?: string;
  };
  important: number;
  tags: string[];
  channel: number[];
}

async function fetchJin10(limit = 30): Promise<CrawlItem[]> {
  const res = await fetch(`https://www.jin10.com/flash_newest.js?t=${Date.now()}`, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
    signal: AbortSignal.timeout(10_000),
  });
  const raw = await res.text();
  const jsonStr = raw.replace(/^var\s+newest\s*=\s*/, "").replace(/;*$/, "").trim();
  const data: Jin10Item[] = JSON.parse(jsonStr);

  return data
    .filter((k) => (k.data.title || k.data.content) && !k.channel?.includes(5))
    .slice(0, limit)
    .map((k) => {
      const text = (k.data.title || k.data.content)!.replace(/<\/?b>/g, "");
      const match = text.match(/^【([^】]*)】(.*)$/);
      return {
        title: match?.[1] ?? text.slice(0, 60),
        url: `https://flash.jin10.com/detail/${k.id}`,
        text: (match?.[2] ?? text).slice(0, 300),
      };
    });
}

const schema = Type.Object({
  limit: Type.Optional(Type.Number({ description: "返回条数，默认 30" })),
});

export function createJin10Tool(limit = 30): AgentTool<typeof schema> {
  return {
    name: "jin10",
    label: "金十快讯",
    description: "金十数据财经快讯",
    parameters: schema,
    execute: async () => {
      const items = await fetchJin10(limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条快讯` }],
        details: items,
      };
    },
  };
}
