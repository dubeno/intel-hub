import "server-only";

import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import { domainFromUrl, markProfileFailure, markProfileSuccess } from "@/lib/store/site-profiles";
import {
  isQualityList,
  tryCachedProfile,
  tryLearnAndSaveProfile,
  type ListPageMeta,
  type ListPageTier,
} from "./learn-profile";
import type { CrawlItem } from "./types";

interface DetectedItem {
  title: string;
  url: string;
  date: string;
  snippet: string;
  score: number;
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

/** Noise selectors to ignore when detecting list items */
const NOISE = [
  "script", "style", "nav", "header", "footer", "aside",
  ".nav", ".header", ".footer", ".sidebar", ".menu", ".breadcrumb",
  ".ad", ".ads", ".copyright", ".pagination", ".pager",
];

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

function scoreListCandidates($: ReturnType<typeof load>, candidates: string[]): Array<{ selector: string; score: number; count: number }> {
  const results: Array<{ selector: string; score: number; count: number }> = [];

  for (const sel of candidates) {
    const els = $(sel);
    if (els.length < 3) continue;

    const first = els.first();
    const parent = first.parent();
    const siblings = parent.children().length;

    let score = els.length;
    const withLinks = els.filter((_, el) => $(el).find("a").length > 0).length;
    score += withLinks * 2;
    const withDates = els.filter((_, el) => DATE_RE.some((re) => re.test($(el).text()))).length;
    score += withDates * 3;
    if (siblings >= els.length * 0.8) score += 5;

    const lengths = els.map((_, el) => $(el).text().trim().length).get();
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const variance = lengths.reduce((a, l) => a + (l - avg) ** 2, 0) / lengths.length;
    if (variance < avg * avg * 0.5) score += 3;

    results.push({ selector: sel, score, count: els.length });
  }

  return results.sort((a, b) => b.score - a.score);
}

const LIST_CANDIDATES = [
  "ul li", "ol li", "dl dt", "table tbody tr",
  ".list li", ".list-item", ".news-list li", ".article-list li",
  ".result-list li", ".info-list li", ".data-list tr",
  ".content-list li", ".item-list li", ".news-item", ".article-item",
  ".policy-list li", ".notice-list li", ".announcement-list li",
  "#list li", "#newsList li", "#contentList li",
  ".item", ".entry", ".record",
];

function detectListItems(html: string, pageUrl: string, maxItems: number): DetectedItem[] {
  const $ = load(html);
  $(NOISE.join(",")).remove();

  const scored = scoreListCandidates($, LIST_CANDIDATES);
  if (scored.length === 0) return [];

  const best = scored[0];
  const items: DetectedItem[] = [];

  $(best.selector).each((_, el) => {
    if (items.length >= maxItems) return;
    const $el = $(el);
    const $link = $el.find("a").first();
    const title =
      ($link.length ? $link.text().trim() : $el.find("h3, h4, .title").first().text().trim()) ||
      $el.text().trim().slice(0, 100);
    const url = resolveUrl($link.attr("href") ?? "", pageUrl);
    const date = extractDate($el.text());
    const fullText = $el.text().trim().replace(/\s+/g, " ");
    const snippet = fullText.replace(title, "").trim().slice(0, 200);

    if (title && title.length > 2) {
      items.push({ title, url, date, snippet, score: best.score });
    }
  });

  return items;
}

function extractWithItemSelector(
  html: string,
  pageUrl: string,
  itemSelector: string,
  maxItems: number,
): DetectedItem[] {
  const $ = load(html);
  $(NOISE.join(",")).remove();
  const detected: DetectedItem[] = [];

  $(itemSelector).each((_, el) => {
    if (detected.length >= maxItems) return;
    const $el = $(el);
    const $link = $el.find("a").first();
    const title =
      ($link.length ? $link.text().trim() : $el.find("h3, h4, .title").first().text().trim()) ||
      $el.text().trim().slice(0, 100);
    const url = resolveUrl($link.attr("href") ?? "", pageUrl);
    const date = extractDate($el.text());
    const snippet = $el.text().trim().replace(/\s+/g, " ").replace(title, "").trim().slice(0, 200);
    if (title && title.length > 2) {
      detected.push({ title, url, date, snippet, score: 0 });
    }
  });

  return detected;
}

async function followLinks(urls: string[], limit: number): Promise<Map<string, string>> {
  const contents = new Map<string, string>();
  const toFetch = urls.filter(Boolean).slice(0, limit);
  const BATCH_SIZE = 5;

  for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
    const batch = toFetch.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(
      batch.map(async (url) => {
        try {
          const res = await fetch(url, {
            headers: { "User-Agent": UA },
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) return;
          const html = await res.text();
          const $ = load(html);
          NOISE.forEach((s) => $(s).remove());
          for (const sel of ["article", '[role="main"]', ".content", ".article-content", ".post-content", "main"]) {
            const text = $(sel).first().text().trim().replace(/\s+/g, " ");
            if (text.length > 100) {
              contents.set(url, text.slice(0, 2000));
              return;
            }
          }
          const bodyText = $("body").text().trim().replace(/\s+/g, " ");
          if (bodyText.length > 50) contents.set(url, bodyText.slice(0, 2000));
        } catch {
          // skip
        }
      }),
    );
  }

  return contents;
}

interface ListPagePreset {
  name: string;
  urlPattern: RegExp;
  itemSelector?: string;
}

const PRESETS: ListPagePreset[] = [
  { name: "国务院", urlPattern: /gov\.cn/, itemSelector: ".news_box .list li, .list_list li, .listCon li" },
  { name: "工信部", urlPattern: /miit\.gov\.cn/, itemSelector: ".list ul li, .xxgk_list li, .list_con li" },
  { name: "科技部", urlPattern: /most\.gov\.cn/, itemSelector: ".list01 li, .zclist li" },
];

function findPreset(url: string): ListPagePreset | undefined {
  return PRESETS.find((p) => p.urlPattern.test(url));
}

function detectedToCrawlItems(
  detected: DetectedItem[],
  linkContents?: Map<string, string>,
): CrawlItem[] {
  return detected.map((d) => {
    const fullContent = linkContents?.get(d.url);
    const text = [d.snippet, d.date ? `日期: ${d.date}` : "", fullContent ? fullContent.slice(0, 500) : ""]
      .filter(Boolean)
      .join(" | ");
    return { title: d.title, url: d.url, text: text || d.title };
  });
}

export interface ListPageCrawlResult {
  items: CrawlItem[];
  meta: ListPageMeta;
}

export async function crawlListPageWithMeta(
  pageUrl: string,
  opts: {
    limit?: number;
    followLinks?: boolean;
    followLimit?: number;
    itemSelector?: string;
    autoLearn?: boolean;
  } = {},
): Promise<ListPageCrawlResult> {
  const maxItems = opts.limit ?? 20;
  const domain = domainFromUrl(pageUrl);
  const meta: ListPageMeta = { tier: "none", domain };

  try {
    const res = await fetch(pageUrl, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { items: [], meta };
    const html = await res.text();

    let items: CrawlItem[] = [];
    let tier: ListPageTier = "none";

    // Tier 0: cached site profile
    const cached = tryCachedProfile(pageUrl, html, maxItems);
    if (cached.profile?.stale) meta.profileStale = true;
    if (cached.items.length > 0) {
      items = cached.items;
      tier = "profile";
      markProfileSuccess(domain);
    } else if (cached.profile && !cached.profile.stale) {
      markProfileFailure(domain);
    }

    // Tier 1: custom selector or domain preset
    if (items.length === 0) {
      const preset = findPreset(pageUrl);
      const customSel = opts.itemSelector ?? preset?.itemSelector;
      if (customSel) {
        const detected = extractWithItemSelector(html, pageUrl, customSel, maxItems);
        const crawlItems = detectedToCrawlItems(detected);
        if (isQualityList(crawlItems)) {
          items = crawlItems;
          tier = opts.itemSelector ? "custom" : "preset";
        }
      }
    }

    // Tier 2: heuristic auto-detect
    if (items.length === 0) {
      const detected = detectListItems(html, pageUrl, maxItems);
      const crawlItems = detectedToCrawlItems(detected);
      if (isQualityList(crawlItems)) {
        items = crawlItems;
        tier = "heuristic";
      } else if (crawlItems.length > 0) {
        items = crawlItems;
        tier = "heuristic";
      }
    }

    // Tier 3: AI learn selectors and persist
    const shouldLearn =
      opts.autoLearn !== false && (items.length === 0 || !isQualityList(items));
    if (shouldLearn) {
      const learned = await tryLearnAndSaveProfile(pageUrl, html, maxItems);
      if (learned.items.length > 0) {
        items = learned.items;
        tier = "learned";
        meta.learned = true;
      }
    }

    meta.tier = tier;
    if (items.length === 0) return { items: [], meta };

    if (opts.followLinks) {
      const urls = items.map((i) => i.url).filter(Boolean);
      const linkContents = await followLinks(urls, opts.followLimit ?? 5);
      items = items.map((item) => {
        const extra = linkContents.get(item.url);
        if (!extra) return item;
        return { ...item, text: [item.text, extra.slice(0, 500)].filter(Boolean).join(" | ") };
      });
    }

    return { items, meta };
  } catch {
    return { items: [], meta };
  }
}

export async function crawlListPage(
  pageUrl: string,
  opts: {
    limit?: number;
    followLinks?: boolean;
    followLimit?: number;
    itemSelector?: string;
    autoLearn?: boolean;
  } = {},
): Promise<CrawlItem[]> {
  const { items } = await crawlListPageWithMeta(pageUrl, opts);
  return items;
}

const schema = Type.Object({
  url: Type.String({ description: "列表页 URL" }),
  limit: Type.Optional(Type.Number({ description: "最多抓取条数，默认 20" })),
  followLinks: Type.Optional(Type.Boolean({ description: "是否跟进链接提取正文，默认 false" })),
  followLimit: Type.Optional(Type.Number({ description: "跟进链接数量上限，默认 5" })),
  itemSelector: Type.Optional(Type.String({ description: "自定义 CSS 选择器覆盖自动探测" })),
  autoLearn: Type.Optional(Type.Boolean({ description: "规则失败时是否 AI 学习 selectors，默认 true" })),
});

export function createListpageTool(url: string, limit = 20): AgentTool<typeof schema> {
  return {
    name: "listpage",
    label: "列表页抓取",
    description: `智能列表页抓取: ${url}`,
    parameters: schema,
    execute: async (_id, params) => {
      const p = params as Record<string, unknown>;
      const { items, meta } = await crawlListPageWithMeta((p.url as string) ?? url, {
        limit: (p.limit as number) ?? limit,
        followLinks: p.followLinks as boolean | undefined,
        followLimit: p.followLimit as number | undefined,
        itemSelector: p.itemSelector as string | undefined,
        autoLearn: p.autoLearn as boolean | undefined,
      });
      return {
        content: [
          {
            type: "text" as const,
            text: `抓取到 ${items.length} 条列表项 (${meta.tier}${meta.learned ? ", 新学习" : ""})`,
          },
        ],
        details: { items, meta },
      };
    },
  };
}

export type { ListPageMeta };
