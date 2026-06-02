import "server-only";

import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

interface DetectedItem {
  title: string;
  url: string;
  date: string;
  snippet: string;
  score: number;
}

/** Noise selectors to ignore when detecting list items */
const NOISE = [
  "script", "style", "nav", "header", "footer", "aside",
  ".nav", ".header", ".footer", ".sidebar", ".menu", ".breadcrumb",
  ".ad", ".ads", ".copyright", ".pagination", ".pager",
];

/** Date patterns commonly found in Chinese government/news sites */
const DATE_RE = [
  /\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/,
  /\d{4}年\d{1,2}月\d{1,2}日/,
  /\d{2}[-/.]\d{1,2}[-/.]\d{1,2}/,
];

function extractDate(text: string): string {
  for (const re of DATE_RE) {
    const m = text.match(re);
    if (m) return m[0];
  }
  return "";
}

function resolveUrl(href: string, base: string): string {
  if (!href) return "";
  if (href.startsWith("http")) return href;
  try {
    return new URL(href, base).href;
  } catch {
    return "";
  }
}

/**
 * Score a list of candidate elements by how "list-like" they are.
 * Repeating same-tag siblings with similar structure = likely a list.
 */
function scoreListCandidates($: ReturnType<typeof load>, candidates: string[]): Array<{ selector: string; score: number; count: number }> {
  const results: Array<{ selector: string; score: number; count: number }> = [];

  for (const sel of candidates) {
    const els = $(sel);
    if (els.length < 3) continue;

    // Check if they share a common parent with multiple same-tag children
    const first = els.first();
    const parent = first.parent();
    const siblings = parent.children().length;

    // Score: number of items * structural similarity bonus
    let score = els.length;

    // Bonus: items have links
    const withLinks = els.filter((_, el) => $(el).find("a").length > 0).length;
    score += withLinks * 2;

    // Bonus: items have date-like text
    const withDates = els.filter((_, el) => DATE_RE.some((re) => re.test($(el).text()))).length;
    score += withDates * 3;

    // Bonus: parent has many similar siblings (strong list signal)
    if (siblings >= els.length * 0.8) score += 5;

    // Bonus: items have similar text length (structural consistency)
    const lengths = els.map((_, el) => $(el).text().trim().length).get();
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const variance = lengths.reduce((a, l) => a + (l - avg) ** 2, 0) / lengths.length;
    if (variance < avg * avg * 0.5) score += 3; // low variance = consistent

    results.push({ selector: sel, score, count: els.length });
  }

  return results.sort((a, b) => b.score - a.score);
}

/** Common list container selectors for Chinese sites */
const LIST_CANDIDATES = [
  // Semantic
  "ul li", "ol li", "dl dt", "table tbody tr",
  // Common class patterns
  ".list li", ".list-item", ".news-list li", ".article-list li",
  ".result-list li", ".info-list li", ".data-list tr",
  ".content-list li", ".item-list li", ".news-item", ".article-item",
  ".policy-list li", ".notice-list li", ".announcement-list li",
  // Common id patterns
  "#list li", "#newsList li", "#contentList li",
  // Generic repeating divs (lower priority)
  ".item", ".entry", ".record",
];

/**
 * Auto-detect list items on an HTML page.
 * Returns the best-detected list of items with title, url, date, snippet.
 */
function detectListItems(html: string, pageUrl: string, maxItems: number): DetectedItem[] {
  const $ = load(html);

  // Remove noise elements
  $(NOISE.join(",")).remove();

  // Try each candidate selector
  const scored = scoreListCandidates($, LIST_CANDIDATES);
  if (scored.length === 0) return [];

  // Use the best-scoring selector
  const best = scored[0];
  const items: DetectedItem[] = [];

  $(best.selector).each((_, el) => {
    if (items.length >= maxItems) return;
    const $el = $(el);

    // Find the best link
    const $link = $el.find("a").first();
    const title = ($link.length ? $link.text().trim() : $el.find("h3, h4, .title").first().text().trim()) || $el.text().trim().slice(0, 100);
    const url = resolveUrl($link.attr("href") ?? "", pageUrl);

    // Find date
    const elText = $el.text();
    const date = extractDate(elText);

    // Find snippet (remaining text after title)
    const fullText = $el.text().trim().replace(/\s+/g, " ");
    const snippet = fullText.replace(title, "").trim().slice(0, 200);

    if (title && title.length > 2) {
      items.push({ title, url, date, snippet, score: best.score });
    }
  });

  return items;
}

/**
 * Fetch full content from linked article pages.
 * Runs in parallel with concurrency limit.
 */
async function followLinks(urls: string[], limit: number): Promise<Map<string, string>> {
  const contents = new Map<string, string>();
  const toFetch = urls.filter(Boolean).slice(0, limit);

  const BATCH_SIZE = 5;
  for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
    const batch = toFetch.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(async (url) => {
        try {
          const res = await fetch(url, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) return;
          const html = await res.text();
          const $ = load(html);

          // Remove noise
          NOISE.forEach((s) => $(s).remove());

          // Try content selectors
          for (const sel of ["article", '[role="main"]', ".content", ".article-content", ".post-content", "main"]) {
            const text = $(sel).first().text().trim().replace(/\s+/g, " ");
            if (text.length > 100) {
              contents.set(url, text.slice(0, 2000));
              return;
            }
          }

          // Fallback: body
          const bodyText = $("body").text().trim().replace(/\s+/g, " ");
          if (bodyText.length > 50) {
            contents.set(url, bodyText.slice(0, 2000));
          }
        } catch {
          // skip failed fetches
        }
      }),
    );
    // results consumed by promise.allSettled
    void results;
  }

  return contents;
}

// ─── Built-in presets for common Chinese government/news sites ───

interface ListPagePreset {
  name: string;
  urlPattern: RegExp;
  /** Custom selector override if auto-detect fails */
  itemSelector?: string;
  titleSelector?: string;
  linkSelector?: string;
  dateSelector?: string;
}

const PRESETS: ListPagePreset[] = [
  {
    name: "国务院",
    urlPattern: /gov\.cn/,
    itemSelector: ".news_box .list li, .list_list li, .listCon li",
  },
  {
    name: "工信部",
    urlPattern: /miit\.gov\.cn/,
    itemSelector: ".list ul li, .xxgk_list li, .list_con li",
  },
  {
    name: "科技部",
    urlPattern: /most\.gov\.cn/,
    itemSelector: ".list01 li, .zclist li",
  },
];

function findPreset(url: string): ListPagePreset | undefined {
  return PRESETS.find((p) => p.urlPattern.test(url));
}

// ─── Main crawl function ───

export async function crawlListPage(
  pageUrl: string,
  opts: { limit?: number; followLinks?: boolean; followLimit?: number; itemSelector?: string } = {},
): Promise<CrawlItem[]> {
  const maxItems = opts.limit ?? 20;

  try {
    const res = await fetch(pageUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return [];
    const html = await res.text();

    let detected: DetectedItem[];

    // Use custom selector or preset if available
    const preset = findPreset(pageUrl);
    const customSel = opts.itemSelector ?? preset?.itemSelector;

    if (customSel) {
      // Use provided selector with smart field extraction
      const $ = load(html);
      $(NOISE.join(",")).remove();
      detected = [];
      $(customSel).each((_, el) => {
        if (detected.length >= maxItems) return;
        const $el = $(el);
        const $link = $el.find("a").first();
        const title = ($link.length ? $link.text().trim() : $el.find("h3, h4, .title").first().text().trim()) || $el.text().trim().slice(0, 100);
        const url = resolveUrl($link.attr("href") ?? "", pageUrl);
        const date = extractDate($el.text());
        const snippet = $el.text().trim().replace(/\s+/g, " ").replace(title, "").trim().slice(0, 200);
        if (title && title.length > 2) {
          detected.push({ title, url, date, snippet, score: 0 });
        }
      });
    } else {
      detected = detectListItems(html, pageUrl, maxItems);
    }

    if (detected.length === 0) return [];

    // Optionally follow links for full content
    let linkContents: Map<string, string> | undefined;
    if (opts.followLinks) {
      const urls = detected.map((d) => d.url).filter(Boolean);
      linkContents = await followLinks(urls, opts.followLimit ?? 5);
    }

    return detected.map((d) => {
      const fullContent = linkContents?.get(d.url);
      const text = [
        d.snippet,
        d.date ? `日期: ${d.date}` : "",
        fullContent ? fullContent.slice(0, 500) : "",
      ].filter(Boolean).join(" | ");

      return {
        title: d.title,
        url: d.url,
        text: text || d.title,
      };
    });
  } catch {
    return [];
  }
}

// ─── AgentTool registration ───

const schema = Type.Object({
  url: Type.String({ description: "列表页 URL" }),
  limit: Type.Optional(Type.Number({ description: "最多抓取条数，默认 20" })),
  followLinks: Type.Optional(Type.Boolean({ description: "是否跟进链接提取正文，默认 false" })),
  followLimit: Type.Optional(Type.Number({ description: "跟进链接数量上限，默认 5" })),
  itemSelector: Type.Optional(Type.String({ description: "自定义 CSS 选择器覆盖自动探测" })),
});

export function createListpageTool(url: string, limit = 20): AgentTool<typeof schema> {
  return {
    name: "listpage",
    label: "列表页抓取",
    description: `智能列表页抓取: ${url}`,
    parameters: schema,
    execute: async (_id, params) => {
      const p = params as Record<string, unknown>;
      const items = await crawlListPage(p.url as string ?? url, {
        limit: (p.limit as number) ?? limit,
        followLinks: p.followLinks as boolean | undefined,
        followLimit: p.followLimit as number | undefined,
        itemSelector: p.itemSelector as string | undefined,
      });
      return {
        content: [{ type: "text" as const, text: `抓取到 ${items.length} 条列表项` }],
        details: items,
      };
    },
  };
}
