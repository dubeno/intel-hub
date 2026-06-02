import "server-only";

import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

interface SitemapEntry {
  url: string;
  lastmod: string;
  title: string;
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

    // Filter by date if since is provided
    let filtered = entries;
    if (opts.since) {
      filtered = entries.filter((e) => !e.lastmod || e.lastmod >= opts.since!);
    }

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

  // Optionally extract content from pages
  if (opts.extractContent) {
    const BATCH = 5;
    const contents = new Map<string, string>();
    const urls = entries.map((e) => e.url).filter(Boolean);

    for (let i = 0; i < Math.min(urls.length, maxEntries); i += BATCH) {
      const batch = urls.slice(i, i + BATCH);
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
      void results;
    }

    return entries.map((e) => ({
      title: e.title || new URL(e.url).pathname.slice(0, 80),
      url: e.url,
      text: contents.get(e.url) || e.lastmod ? `更新: ${e.lastmod}` : "",
    }));
  }

  return entries.map((e) => ({
    title: e.title || new URL(e.url).pathname.slice(0, 80),
    url: e.url,
    text: e.lastmod ? `更新: ${e.lastmod}` : e.url,
  }));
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
