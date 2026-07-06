import "server-only";

import { load } from "cheerio";
import { Agent } from "@mariozechner/pi-agent-core";
import { isPathLikeTitle } from "@/lib/filters";
import { buildModel } from "@/lib/model";
import { loadConfig } from "@/lib/store/config";
import {
  domainFromUrl,
  loadSiteProfile,
  saveSiteProfile,
  type SiteProfile,
  type SiteProfileSelectors,
} from "@/lib/store/site-profiles";
import { extractBySelectors, type ScrapeSelectors } from "./scrape";
import type { CrawlItem } from "./types";

const NOISE = [
  "script", "style", "nav", "header", "footer", "aside",
  ".nav", ".header", ".footer", ".sidebar", ".menu", ".breadcrumb",
];

export type ListPageTier = "profile" | "preset" | "custom" | "heuristic" | "learned" | "none";

export interface ListPageMeta {
  tier: ListPageTier;
  domain?: string;
  learned?: boolean;
  profileStale?: boolean;
}

const MIN_VALID_ITEMS = 3;

export function isQualityList(items: CrawlItem[]): boolean {
  const valid = items.filter(
    (i) => i.title.length > 4 && i.url.startsWith("http") && !isPathLikeTitle(i.title),
  );
  return valid.length >= MIN_VALID_ITEMS;
}

function simplifyHtmlForAi(html: string): string {
  const $ = load(html);
  $(NOISE.join(",")).remove();
  const main =
    $("main").html() ||
    $('[role="main"]').html() ||
    $(".content").first().html() ||
    $("body").html() ||
    "";
  return main.replace(/\s+/g, " ").slice(0, 14_000);
}

function parseSelectorsJson(text: string): SiteProfileSelectors | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as Partial<SiteProfileSelectors>;
    if (!parsed.item?.trim()) return null;
    return {
      item: parsed.item.trim(),
      title: parsed.title?.trim() || "a",
      link: parsed.link?.trim() || "a",
      snippet: parsed.snippet?.trim() || "",
    };
  } catch {
    return null;
  }
}

export async function learnListSelectors(
  pageUrl: string,
  html: string,
): Promise<SiteProfileSelectors | null> {
  const config = loadConfig();
  if (!config.model.apiKey?.trim()) return null;

  const snippet = simplifyHtmlForAi(html);
  const model = buildModel();

  const systemPrompt = `你是网页列表结构分析助手。根据 HTML 片段，推断用于抓取新闻/政策/公告列表的 CSS 选择器。
只输出一个 JSON 对象，不要 markdown，不要解释。字段：
- item: 每条列表项的 CSS 选择器（必填）
- title: item 内标题的相对选择器，常用 "a" 或 "h3 a"（必填）
- link: item 内链接的相对选择器，常用 "a"（必填）
- snippet: item 内摘要的相对选择器，没有则填空字符串 ""
选择器必须能在 cheerio 中使用，优先 class/id，避免 :nth-child 除非必要。`;

  const userMessage = `列表页 URL: ${pageUrl}

HTML 片段:
${snippet}

输出 JSON:`;

  const agent = new Agent({
    initialState: { systemPrompt, model, tools: [], messages: [] },
    getApiKey: async () => config.model.apiKey,
  });

  await agent.prompt(userMessage);
  await agent.waitForIdle();

  const lastAsst = [...agent.state.messages].reverse().find((m) => m.role === "assistant");
  const text =
    lastAsst && "content" in lastAsst
      ? (lastAsst as { content: Array<{ type: string; text?: string }> }).content
          .filter((c) => c.type === "text")
          .map((c) => c.text ?? "")
          .join("\n")
      : "";

  return parseSelectorsJson(text);
}

export function validateAndExtract(
  html: string,
  pageUrl: string,
  selectors: ScrapeSelectors,
  maxItems: number,
): CrawlItem[] {
  const items = extractBySelectors(html, pageUrl, selectors, maxItems);
  return isQualityList(items) ? items : [];
}

export async function tryLearnAndSaveProfile(
  pageUrl: string,
  html: string,
  maxItems: number,
): Promise<{ items: CrawlItem[]; profile: SiteProfile | null }> {
  const domain = domainFromUrl(pageUrl);
  if (!domain) return { items: [], profile: null };

  const selectors = await learnListSelectors(pageUrl, html);
  if (!selectors) return { items: [], profile: null };

  const items = validateAndExtract(html, pageUrl, selectors, maxItems);
  if (items.length === 0) return { items: [], profile: null };

  const profile: SiteProfile = {
    domain,
    selectors,
    learnedAt: new Date().toISOString(),
    sourceUrl: pageUrl,
    lastOk: new Date().toISOString(),
    failCount: 0,
    stale: false,
    confidence: Math.min(1, items.length / 10),
  };
  saveSiteProfile(profile);
  return { items, profile };
}

export function tryCachedProfile(
  pageUrl: string,
  html: string,
  maxItems: number,
): { items: CrawlItem[]; profile: SiteProfile | null } {
  const domain = domainFromUrl(pageUrl);
  if (!domain) return { items: [], profile: null };

  const profile = loadSiteProfile(domain);
  if (!profile || profile.stale) return { items: [], profile: profile ?? null };

  const items = validateAndExtract(html, pageUrl, profile.selectors, maxItems);
  return { items, profile };
}
