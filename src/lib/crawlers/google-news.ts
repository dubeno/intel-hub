import "server-only";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

interface SerpNewsResult {
  title?: string;
  link?: string;
  snippet?: string;
  source?: string;
}

interface SerpOrganicResult {
  title?: string;
  link?: string;
  snippet?: string;
}

interface SerpResponse {
  news_results?: SerpNewsResult[];
  organic_results?: SerpOrganicResult[];
}

/** 通过 SerpAPI 获取 Google 新闻 */
export async function crawlGoogleNews(
  serpApiKey: string | undefined,
  query = "ai 芯片 大模型",
  limit = 30,
): Promise<CrawlItem[]> {
  if (!serpApiKey) return [];
  const params = new URLSearchParams({
    engine: "google",
    q: query,
    hl: "zh-cn",
    gl: "cn",
    tbs: "qdr:d",
    tbm: "nws",
    num: String(Math.min(limit, 100)),
    api_key: serpApiKey,
  });
  const res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return [];
  const j = (await res.json()) as SerpResponse;
  const news = j.news_results ?? [];
  return news.slice(0, limit).map((n) => ({
    title: (n.title ?? "").trim(),
    url: n.link || "https://news.google.com",
    text: (n.snippet ?? n.title ?? "").slice(0, 300),
  }));
}

/** 通过 SerpAPI 获取 Google 通用搜索结果（支持 site: 语法） */
export async function crawlGoogleWeb(
  serpApiKey: string | undefined,
  query: string,
  limit = 10,
  timeFilter?: string,
): Promise<CrawlItem[]> {
  if (!serpApiKey || !query) return [];
  const params: Record<string, string> = {
    engine: "google",
    q: query,
    hl: "zh-cn",
    gl: "cn",
    num: String(Math.min(limit, 20)),
    api_key: serpApiKey,
  };
  if (timeFilter) params.tbs = timeFilter;
  const searchParams = new URLSearchParams(params);
  const res = await fetch(`https://serpapi.com/search.json?${searchParams.toString()}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return [];
  const j = (await res.json()) as SerpResponse;
  const organic = j.organic_results ?? [];
  return organic.slice(0, limit).map((r) => ({
    title: (r.title ?? "").trim(),
    url: r.link || "",
    text: (r.snippet ?? r.title ?? "").slice(0, 300),
  }));
}

const schema = Type.Object({
  limit: Type.Optional(Type.Number({ description: "返回条数，默认 30" })),
  query: Type.Optional(Type.String({ description: "搜索关键词，支持 site:zhihu.com 等语法" })),
  timeFilter: Type.Optional(Type.String({ description: "时间过滤: qdr:d(天)/qdr:w(周)/qdr:m(月)" })),
});

export function createGoogleTool(limit = 30, serpApiKey?: string, defaultQuery?: string, defaultTimeFilter?: string): AgentTool<typeof schema> {
  return {
    name: "google",
    label: "Google 搜索",
    description: "通过 SerpAPI 获取 Google 搜索结果。有 query 时用通用搜索（支持 site: 语法），无 query 时用新闻搜索",
    parameters: schema,
    execute: async (_id, params) => {
      const q = (params as any).query as string | undefined || defaultQuery;
      const tf = (params as any).timeFilter as string | undefined || defaultTimeFilter;
      if (!serpApiKey) {
        return {
          content: [{ type: "text" as const, text: "未配置 SerpAPI Key，请在 config/intel.yaml 中设置 serpApiKey" }],
          details: [],
        };
      }
      if (q) {
        // 通用搜索，支持 site:domain.com
        const items = await crawlGoogleWeb(serpApiKey, q, limit, tf);
        return {
          content: [{ type: "text" as const, text: `搜索到 ${items.length} 条结果` }],
          details: items,
        };
      }
      // 默认新闻搜索
      const items = await crawlGoogleNews(serpApiKey, "ai 芯片 大模型", limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条新闻` }],
        details: items,
      };
    },
  };
}
