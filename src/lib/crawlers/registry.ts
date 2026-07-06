import "server-only";

import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

export type ToolFactory = (params: Record<string, unknown>) => AgentTool<any>;

interface ToolMeta {
  label: string;
  description: string;
  configurable: boolean; // true = needs URL/config from user (rss, scrape)
}

const registry = new Map<string, ToolFactory>();
const meta = new Map<string, ToolMeta>();

export function registerTool(type: string, factory: ToolFactory, info: ToolMeta): void {
  registry.set(type, factory);
  meta.set(type, info);
}

export function getToolFactory(type: string): ToolFactory | undefined {
  return registry.get(type);
}

export function getToolMeta(type: string): ToolMeta | undefined {
  return meta.get(type);
}

export function listRegisteredTypes(): string[] {
  return [...registry.keys()];
}

export function listToolMetas(): Array<{ type: string } & ToolMeta> {
  return [...meta.entries()].map(([type, m]) => ({ type, ...m }));
}

export function buildTool(type: string, params: Record<string, unknown>): AgentTool<any> | undefined {
  const factory = registry.get(type);
  if (!factory) return undefined;
  return factory(params);
}

/** 从 AgentTool 执行结果中提取 CrawlItem[] */
export function extractCrawlItems(result: { details?: unknown }): CrawlItem[] {
  const d = result.details;
  if (Array.isArray(d)) return d as CrawlItem[];
  if (d && typeof d === "object" && Array.isArray((d as { items?: unknown }).items)) {
    return (d as { items: CrawlItem[] }).items;
  }
  return [];
}

/** 注册 MCP 服务器的所有工具 */
export function registerMcpTools(
  serverName: string,
  tools: Array<{ name: string; factory: ToolFactory; info: Omit<ToolMeta, "configurable"> }>,
): void {
  for (const t of tools) {
    const type = `mcp:${serverName}:${t.name}`;
    registerTool(type, t.factory, { ...t.info, configurable: false });
  }
}

/** 注销 MCP 服务器的所有工具 */
export function unregisterMcpTools(serverName: string): void {
  const prefix = `mcp:${serverName}:`;
  for (const key of registry.keys()) {
    if (key.startsWith(prefix)) {
      registry.delete(key);
      meta.delete(key);
    }
  }
}

/** 列出所有已注册的 MCP 工具类型 */
export function listMcpToolTypes(): string[] {
  return [...registry.keys()].filter((k) => k.startsWith("mcp:"));
}

// Auto-register all built-in tools on import
import { createBaaiTool } from "./baai";
import { createAibotTool } from "./ai-bot";
import { createHfTool } from "./hf-mirror";
import { createGoogleTool } from "./google-news";
import { createDuckTool } from "./duckduckgo";
import { createRssTool } from "./rss";
import { createScrapeTool } from "./scrape";
import { createTrafilaturaTool } from "./trafilatura";
import { createWallstreetcnTool, createWallstreetcnNewsTool } from "./wallstreetcn";
import { createZhihuTool } from "./zhihu";
import { create36krTool } from "./kr36";
import { createV2exTool } from "./v2ex";
import { createJin10Tool } from "./jin10";
import { createZhihuSubTool } from "./zhihu-sub";
import { createGithubTool } from "./github-sub";
import { createListpageTool } from "./listpage";
import { createSitemapTool } from "./sitemap";
import { createApiTool, type FieldMapping } from "./api";

registerTool("baai", (p) => createBaaiTool((p.limit as number) ?? 10), {
  label: "BAAI 论文",
  description: "智源 BAAI Hub 最新论文",
  configurable: false,
});
registerTool("aibot", (p) => createAibotTool((p.limit as number) ?? 10), {
  label: "AI-Bot 快讯",
  description: "AI-Bot 每日 AI 新闻",
  configurable: false,
});
registerTool("hf", (p) => createHfTool((p.limit as number) ?? 10), {
  label: "HuggingFace 新模型",
  description: "HuggingFace 镜像最新模型",
  configurable: false,
});
registerTool("google", (p) => createGoogleTool((p.limit as number) ?? 10, p.serpApiKey as string | undefined, p.query as string | undefined, p.timeFilter as string | undefined), {
  label: "Google 新闻",
  description: "Google 新闻 (需要 SerpAPI Key)",
  configurable: false,
});
registerTool("duck", (p) => createDuckTool((p.limit as number) ?? 10, p.query as string | undefined), {
  label: "DuckDuckGo 聚合",
  description: "DuckDuckGo HTML 搜索",
  configurable: false,
});
registerTool("rss", (p) => createRssTool(p.url as string, (p.limit as number) ?? 15), {
  label: "RSS/Atom",
  description: "RSS/Atom Feed 订阅",
  configurable: true,
});
registerTool("scrape", (p) => createScrapeTool(p.url as string, p.selectors as { item: string; title: string; link: string; snippet: string }, (p.limit as number) ?? 15), {
  label: "网页抓取",
  description: "CSS 选择器网页抓取",
  configurable: true,
});
registerTool("trafilatura", (p) => createTrafilaturaTool(p.url as string, (p.limit as number) ?? 1), {
  label: "正文提取",
  description: "智能网页正文提取（Readability）",
  configurable: true,
});
registerTool("wallstreetcn", (p) => createWallstreetcnTool((p.limit as number) ?? 20), {
  label: "华尔街见闻",
  description: "华尔街见闻实时快讯",
  configurable: false,
});
registerTool("wallstreetcn-news", (p) => createWallstreetcnNewsTool((p.limit as number) ?? 20), {
  label: "华尔街见闻资讯",
  description: "华尔街见闻深度资讯",
  configurable: false,
});
registerTool("zhihu", (p) => createZhihuTool((p.limit as number) ?? 20), {
  label: "知乎热榜",
  description: "知乎热门话题",
  configurable: false,
});
registerTool("36kr", (p) => create36krTool((p.limit as number) ?? 15), {
  label: "36氪快讯",
  description: "36氪科技快讯",
  configurable: false,
});
registerTool("v2ex", (p) => createV2exTool((p.limit as number) ?? 20), {
  label: "V2EX",
  description: "V2EX 社区热门帖子",
  configurable: false,
});
registerTool("jin10", (p) => createJin10Tool((p.limit as number) ?? 30), {
  label: "金十快讯",
  description: "金十数据财经快讯",
  configurable: false,
});
registerTool("zhihu-sub", (p) => createZhihuSubTool((p.limit as number) ?? 5), {
  label: "知乎博主",
  description: "订阅的知乎博主最新想法和动态",
  configurable: false,
});
registerTool("github", (p) => createGithubTool(p.repos as string[] | undefined, (p.limit as number) ?? 5), {
  label: "GitHub 项目",
  description: "抓取 GitHub 项目最新 PR 和 Issue",
  configurable: true,
});
registerTool("listpage", (p) => createListpageTool(p.url as string, (p.limit as number) ?? 20), {
  label: "列表页抓取",
  description: "智能探测 HTML 列表结构并提取条目",
  configurable: true,
});
registerTool("sitemap", (p) => createSitemapTool(p.url as string, (p.limit as number) ?? 30), {
  label: "Sitemap 抓取",
  description: "通过 sitemap.xml 自动发现网站文章",
  configurable: true,
});
registerTool("api", (p) => createApiTool(
  p.url as string,
  p.itemsPath as string,
  (p.mapping ?? { title: "title", url: "url", text: "text" }) as FieldMapping,
  (p.limit as number) ?? 20,
), {
  label: "JSON API",
  description: "通用 JSON API 接口抓取，支持字段映射",
  configurable: true,
});
