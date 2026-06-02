import "server-only";
import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

/** 采编/旧脚本未传关键词时的默认聚合（与历史行为兼容） */
export const DUCKDUCKGO_DEFAULT_QUERY = "大模型 新闻 芯片 ai 绘图";

/**
 * 半导体/行业快讯等首页公网面推荐默认词（可通过参数覆盖）
 */
export const DUCKDUCKGO_SEMICONDUCTOR_QUERY =
  "半导体 芯片 大模型 AI 算力 行业 动态";

/**
 * DuckDuckGo HTML 结果，不依赖官方 API Key；页面结构可能变化，失败时返回 []。
 * @param query 搜索词，默认与历史 `DUCKDUCKGO_DEFAULT_QUERY` 一致
 * @param maxResults 最多条数
 */
export async function crawlDuckDuckGoHtml(
  query: string = DUCKDUCKGO_DEFAULT_QUERY,
  maxResults = 15,
): Promise<CrawlItem[]> {
  const u = new URL("https://html.duckduckgo.com/html/");
  u.searchParams.set("q", query);
  let res: Response;
  try {
    res = await fetch(u, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });
  } catch {
    return [];
  }
  if (!res.ok) return [];
  const $ = load(await res.text());
  const out: CrawlItem[] = [];
  $(".result, .web-result").each((_, el) => {
    const a = $(el).find("a.result__a, a.result__url").first();
    if (!a.length) return;
    const title = a.text().trim();
    let href = a.attr("href")?.trim() ?? "";
    if (!title) return;
    if (href.startsWith("//")) href = `https:${href}`;
    if (href && !href.startsWith("http")) return;
    out.push({ title, url: href || "https://duckduckgo.com", text: title });
  });
  return out.slice(0, Math.max(1, Math.min(20, maxResults)));
}

const schema = Type.Object({
  limit: Type.Optional(Type.Number()),
  query: Type.Optional(Type.String()),
});

export function createDuckTool(limit: number, query?: string): AgentTool<typeof schema> {
  return {
    name: "duck",
    label: "DuckDuckGo 聚合",
    description: "DuckDuckGo HTML 搜索",
    parameters: schema,
    execute: async () => {
      const items = await crawlDuckDuckGoHtml(query, limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条结果` }],
        details: items,
      };
    },
  };
}
