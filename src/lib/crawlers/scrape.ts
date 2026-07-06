import "server-only";

import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

export interface ScrapeSelectors {
  item: string;
  title: string;
  link: string;
  snippet: string;
}

function resolveLink(href: string, pageUrl: string): string {
  if (!href) return "";
  if (href.startsWith("http")) return href;
  try {
    return new URL(href, pageUrl).href;
  } catch {
    return "";
  }
}

/** 从已有 HTML 按 selectors 提取列表（供 listpage / profile 复用） */
export function extractBySelectors(
  html: string,
  pageUrl: string,
  selectors: ScrapeSelectors,
  maxItems = 15,
): CrawlItem[] {
  const $ = load(html);
  const items: CrawlItem[] = [];

  $(selectors.item).each((_, el) => {
    if (items.length >= maxItems) return;
    const $el = $(el);
    const titleSel = selectors.title || "a";
    const linkSel = selectors.link || "a";
    const title =
      $el.find(titleSel).first().text().trim() ||
      $el.find("h3, h4, .title").first().text().trim();
    const linkEl = $el.find(linkSel).first();
    let link = linkEl.attr("href")?.trim() ?? "";
    if (!link && linkSel === "a") link = $el.find("a").first().attr("href")?.trim() ?? "";
    link = resolveLink(link, pageUrl);
    const snippet = selectors.snippet ? $el.find(selectors.snippet).first().text().trim() : "";

    if (title && link) {
      items.push({ title, url: link, text: snippet || title });
    }
  });

  return items.slice(0, maxItems);
}

export async function crawlBySelectors(
  pageUrl: string,
  selectors: ScrapeSelectors,
  maxItems = 15,
): Promise<CrawlItem[]> {
  try {
    const res = await fetch(pageUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    return extractBySelectors(await res.text(), pageUrl, selectors, maxItems);
  } catch {
    return [];
  }
}

const schema = Type.Object({
  url: Type.String(),
  selectors: Type.Object({
    item: Type.String(),
    title: Type.String(),
    link: Type.String(),
    snippet: Type.String(),
  }),
  limit: Type.Optional(Type.Number()),
});

export function createScrapeTool(url: string, selectors: ScrapeSelectors, limit: number): AgentTool<typeof schema> {
  return {
    name: "scrape",
    label: "网页抓取",
    description: `CSS 选择器抓取: ${url}`,
    parameters: schema,
    execute: async () => {
      const items = await crawlBySelectors(url, selectors, limit);
      return {
        content: [{ type: "text" as const, text: `抓取 ${items.length} 条内容` }],
        details: items,
      };
    },
  };
}
