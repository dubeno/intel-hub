import "server-only";

import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";
import { listSubscriptions } from "../store/zhihu-subscriptions";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

interface ZhihuPin {
  id: string;
  updated: number;
  like_count: number;
  content: Array<{ content?: string; type?: string }>;
}

interface ZhihuPinResponse {
  data: ZhihuPin[];
  paging: { is_end: boolean; totals: number };
}

/** 从知乎想法 API 拉取博主的最新想法 */
async function fetchPins(slug: string, limit = 10): Promise<CrawlItem[]> {
  const res = await fetch(
    `https://www.zhihu.com/api/v4/members/${slug}/pins?limit=${limit}`,
    {
      headers: { "User-Agent": UA, "Accept": "application/json" },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!res.ok) return [];
  const json = (await res.json()) as ZhihuPinResponse;
  return (json.data ?? []).map((pin) => {
    const text = (pin.content ?? [])
      .filter((c) => c.type === "text" || !c.type)
      .map((c) => c.content ?? "")
      .join("")
      .replace(/<[^>]+>/g, "")
      .trim();
    return {
      title: text.slice(0, 60) || `想法 ${pin.id}`,
      url: `https://www.zhihu.com/pin/${pin.id}`,
      text: text.slice(0, 300),
    };
  });
}

/** 批量获取所有订阅博主的内容 */
async function fetchAllSubscribed(limitPerAuthor = 5): Promise<{ items: CrawlItem[]; authors: string[] }> {
  const subs = listSubscriptions().filter((s) => s.enabled);
  if (subs.length === 0) return { items: [], authors: [] };

  const results = await Promise.allSettled(
    subs.map((sub) => fetchPins(sub.slug, limitPerAuthor)),
  );

  const items = results
    .filter((r): r is PromiseFulfilledResult<CrawlItem[]> => r.status === "fulfilled")
    .flatMap((r) => r.value);

  // 按时间排序（最新的在前，通过原始数据顺序已经是）
  return { items, authors: subs.map((s) => s.name) };
}

const schema = Type.Object({
  limit: Type.Optional(Type.Number({ description: "每位博主返回条数，默认 5" })),
});

export function createZhihuSubTool(limit = 5): AgentTool<typeof schema> {
  return {
    name: "zhihu-sub",
    label: "知乎博主",
    description: "获取订阅的知乎博主最新想法和动态",
    parameters: schema,
    execute: async () => {
      const subs = listSubscriptions().filter((s) => s.enabled);
      if (subs.length === 0) {
        return {
          content: [{ type: "text" as const, text: "暂无订阅的知乎博主，请在配置中添加" }],
          details: [],
        };
      }
      const { items, authors } = await fetchAllSubscribed(limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${authors.join("、")} 共 ${items.length} 条动态` }],
        details: items,
      };
    },
  };
}
