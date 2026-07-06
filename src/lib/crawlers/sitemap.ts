import "server-only";

import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import { isPathLikeTitle } from "../filters";
import type { CrawlItem } from "./types";

interface SitemapEntry {
  url: string;
  lastmod: string;
  title: string;
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

function normalizeDate(iso: string): string {
  return iso.slice(0, 10);
}

function cleanPageTitle(raw: string): string {
  return raw
    .replace(/_[_-]?中国政府网.*$/i, "")
    .replace(/\s*[-|—]\s*中国政府网.*$/i, "")
    .replace(/\s*[-|—]\s*国务院.*$/i, "")
    .trim();
}

async function fetchPageMeta(url: string): Promise<{ title: string; snippet: string } | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const $ = load(html);
    const og = $('meta[property="og:title"]').attr("content")?.trim();
    const docTitle = $("title").first().text().trim();
    const h1 = $("h1").first().text().trim();
    const title = cleanPageTitle(og || h1 || docTitle || "");
    if (!title || isPathLikeTitle(title)) return null;
    const snippet =
      $('meta[name="description"]').attr("content")?.trim() ||
      $('meta[property="og:description"]').attr("content")?.trim() ||
      "";
    return { title, snippet };
  } catch {
    return null;
  }
}

async function fetchPageMetaBatch(urls: string[]): Promise<Map<string, { title: string; snippet: string }>> {
  const map = new Map<string, { title: string; snippet: string }>();
  const BATCH = 5;
  for (let i = 0; i < urls.length; i += BATCH) {
    const batch = urls.slice(i, i + BATCH);
    await Promise.allSettled(
      batch.map(async (url) => {
        const meta = await fetchPageMeta(url);
        if (meta) map.set(url, meta);
      }),
    );
  }
  return map;
}

/**
 * Parse a sitemap XML (urlset or sitemapindex).
 * Returns entries and nested sitemap URLs.
 */
function parseSitemap(xml: string): { entries: SitemapEntry[]; sitemaps: string[] } {
  const $ = load(xml, { xmlMode: true });
  const entries: SitemapEntry[] = [];
  const sitemaps: string[] = [];

  // Parse urlset
  $("url").each((_, el) => {
    const url = $(el).find("loc").first().text().trim();
    const lastmod = $(el).find("lastmod").first().text().trim();
    const title = $(el).find("news\\:title, title").first().text().trim();
    if (url) entries.push({ url, lastmod, title });
  });

  // Parse sitemapindex
  $("sitemap").each((_, el) => {
    const url = $(el).find("loc").first().text().trim();
    if (url) sitemaps.push(url);
  });

  return { entries, sitemaps };
}

/**
 * Fetch and parse a sitemap, recursively following sitemap indexes.
 */
async function fetchSitemap(
  sitemapUrl: string,
  opts: { maxEntries: number; since?: string; depth: number; visited: Set<string> },
): Promise<SitemapEntry[]> {
  if (opts.depth > 3 || opts.visited.has(sitemapUrl)) return [];
  opts.visited.add(sitemapUrl);

  try {
    const res = await fetch(sitemapUrl, {
      headers: { "User-Agent": "pi-scheduler-intel/1.0" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const { entries, sitemaps } = parseSitemap(xml);

    // Filter by date if since is provided (strict: must have lastmod on/after since)
    let filtered = entries;
    if (opts.since) {
      const since = normalizeDate(opts.since);
      filtered = entries.filter((e) => e.lastmod && normalizeDate(e.lastmod) >= since);
    }

    filtered.sort((a, b) => (b.lastmod || "").localeCompare(a.lastmod || ""));
    const result = filtered.slice(0, opts.maxEntries);

    // Recurse into nested sitemaps if we need more entries
    if (result.length < opts.maxEntries && sitemaps.length > 0) {
      const remaining = opts.maxEntries - result.length;
      const perSitemap = Math.ceil(remaining / sitemaps.length);

      for (const subUrl of sitemaps.slice(0, 10)) {
        const subEntries = await fetchSitemap(subUrl, {
          maxEntries: perSitemap,
          since: opts.since,
          depth: opts.depth + 1,
          visited: opts.visited,
        });
        result.push(...subEntries);
        if (result.length >= opts.maxEntries) break;
      }
    }

    return result.slice(0, opts.maxEntries);
  } catch {
    return [];
  }
}

/**
 * Auto-discover sitemap URL from a website's robots.txt or common paths.
 */
async function discoverSitemap(baseUrl: string): Promise<string | null> {
  // Try robots.txt first
  try {
    const robotsUrl = new URL("/robots.txt", baseUrl).href;
    const res = await fetch(robotsUrl, {
      headers: { "User-Agent": "pi-scheduler-intel/1.0" },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const text = await res.text();
      const match = text.match(/Sitemap:\s*(.+)/i);
      if (match) return match[1].trim();
    }
  } catch {
    // fall through
  }

  // Try common paths
  const candidates = ["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml", "/sitemaps.xml"];
  for (const path of candidates) {
    try {
      const url = new URL(path, baseUrl).href;
      const res = await fetch(url, {
        headers: { "User-Agent": "pi-scheduler-intel/1.0" },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const text = await res.text();
        if (text.includes("<urlset") || text.includes("<sitemapindex")) return url;
      }
    } catch {
      // continue
    }
  }

  return null;
}

/**
 * Main crawl function.
 * Given a website URL or direct sitemap URL, fetch entries.
 */
export async function crawlSitemap(
  targetUrl: string,
  opts: { limit?: number; since?: string; extractContent?: boolean } = {},
): Promise<CrawlItem[]> {
  const maxEntries = opts.limit ?? 30;

  // Determine sitemap URL
  let sitemapUrl = targetUrl;
  if (!targetUrl.includes("sitemap")) {
    const discovered = await discoverSitemap(targetUrl);
    if (!discovered) return [];
    sitemapUrl = discovered;
  }

  const entries = await fetchSitemap(sitemapUrl, {
    maxEntries,
    since: opts.since,
    depth: 0,
    visited: new Set(),
  });

  if (entries.length === 0) return [];

  const needsTitle = entries.filter((e) => !e.title || isPathLikeTitle(e.title));
  const titleMeta = await fetchPageMetaBatch(needsTitle.map((e) => e.url));

  // Optionally extract full content from pages
  const contents = new Map<string, string>();
  if (opts.extractContent) {
    const urls = entries.map((e) => e.url).filter(Boolean);
    const BATCH = 5;
    for (let i = 0; i < Math.min(urls.length, maxEntries); i += BATCH) {
      const batch = urls.slice(i, i + BATCH);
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
            ["script", "style", "nav", "header", "footer", "aside"].forEach((s) => $(s).remove());
            for (const sel of ["article", '[role="main"]', ".content", "main"]) {
              const text = $(sel).first().text().trim().replace(/\s+/g, " ");
              if (text.length > 100) {
                contents.set(url, text.slice(0, 1000));
                return;
              }
            }
            const body = $("body").text().trim().replace(/\s+/g, " ");
            if (body.length > 50) contents.set(url, body.slice(0, 1000));
          } catch {
            // skip
          }
        }),
      );
    }
  }

  const items: CrawlItem[] = [];
  for (const e of entries) {
    const meta = titleMeta.get(e.url);
    const title = meta?.title || (e.title && !isPathLikeTitle(e.title) ? e.title : "");
    if (!title || isPathLikeTitle(title)) continue;

    const textParts = [
      meta?.snippet,
      contents.get(e.url),
      e.lastmod ? `更新: ${e.lastmod}` : "",
    ].filter(Boolean);

    items.push({
      title,
      url: e.url,
      text: textParts.join(" | ") || title,
    });
  }

  return items.slice(0, maxEntries);
}

// ─── AgentTool ───

const schema = Type.Object({
  url: Type.String({ description: "网站根 URL 或 sitemap.xml 直接链接" }),
  limit: Type.Optional(Type.Number({ description: "最多返回条数，默认 30" })),
  since: Type.Optional(Type.String({ description: "只返回该日期之后更新的内容 (YYYY-MM-DD)" })),
  extractContent: Type.Optional(Type.Boolean({ description: "是否提取页面正文，默认 false" })),
});

export function createSitemapTool(url: string, limit = 30): AgentTool<typeof schema> {
  return {
    name: "sitemap",
    label: "Sitemap 抓取",
    description: `通过 Sitemap 发现文章: ${url}`,
    parameters: schema,
    execute: async (_id, params) => {
      const p = params as Record<string, unknown>;
      const items = await crawlSitemap(p.url as string ?? url, {
        limit: (p.limit as number) ?? limit,
        since: p.since as string | undefined,
        extractContent: p.extractContent as boolean | undefined,
      });
      return {
        content: [{ type: "text" as const, text: `发现 ${items.length} 个页面` }],
        details: items,
      };
    },
  };
}
