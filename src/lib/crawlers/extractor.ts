import "server-only";

import { load as cheerioLoad } from "cheerio";
import type { CrawlItem } from "./types";

export interface ExtractedContent {
  title: string;
  url: string;
  textContent: string;
  excerpt: string;
  siteName: string;
  publishedTime: string;
  author: string;
  wordCount: number;
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Content scoring selectors — higher priority content areas */
const CONTENT_SELECTORS = [
  "article",
  '[role="main"]',
  ".post-content",
  ".article-content",
  ".entry-content",
  ".content",
  "main",
];

/** Elements to remove before extraction */
const NOISE_SELECTORS = [
  "script", "style", "nav", "header", "footer", "aside",
  ".ad", ".ads", ".advertisement", ".sidebar", ".comment",
  ".comments", ".related", ".share", ".social", ".widget",
  ".cookie", ".popup", ".modal", "[aria-hidden]",
];

function extractFromSelector($: ReturnType<typeof cheerioLoad>, selector: string): string {
  const el = $(selector).first();
  if (!el.length) return "";
  // Remove noise
  NOISE_SELECTORS.forEach((s) => el.find(s).remove());
  return el.text().trim().replace(/\s+/g, " ");
}

export async function extractContent(url: string): Promise<ExtractedContent | null> {
  try {
    const html = await fetchHtml(url);
    const $ = cheerioLoad(html);

    // Metadata
    const title =
      $('meta[property="og:title"]').attr("content") ||
      $("title").first().text().trim() ||
      $("h1").first().text().trim() ||
      url;

    const publishedTime =
      $('meta[property="article:published_time"]').attr("content") ||
      $('meta[name="pubdate"]').attr("content") ||
      $('meta[name="date"]').attr("content") ||
      $("time[datetime]").first().attr("datetime") ||
      "";

    const author =
      $('meta[name="author"]').attr("content") ||
      $('meta[property="article:author"]').attr("content") ||
      $('[rel="author"]').first().text().trim() ||
      "";

    const siteName =
      $('meta[property="og:site_name"]').attr("content") ||
      "";

    const ogDescription =
      $('meta[property="og:description"]').attr("content") ||
      $('meta[name="description"]').attr("content") ||
      "";

    // Try content selectors in priority order
    let textContent = "";
    for (const sel of CONTENT_SELECTORS) {
      textContent = extractFromSelector($, sel);
      if (textContent.length > 100) break;
    }

    // Fallback: body text
    if (textContent.length < 100) {
      $("body").find(NOISE_SELECTORS.join(",")).remove();
      textContent = $("body").text().trim().replace(/\s+/g, " ");
    }

    if (textContent.length < 30) return null;

    const excerpt = ogDescription || textContent.slice(0, 200);
    const trimmed = textContent.slice(0, 5000);

    return {
      title,
      url,
      textContent: trimmed,
      excerpt,
      siteName,
      publishedTime,
      author,
      wordCount: trimmed.split(/\s+/).length,
    };
  } catch {
    return null;
  }
}

export async function extractToCrawlItem(url: string): Promise<CrawlItem | null> {
  const content = await extractContent(url);
  if (!content) return null;
  return {
    title: content.title,
    url: content.url,
    text: `${content.excerpt}\n${content.textContent.slice(0, 500)}`,
  };
}

export async function extractBatch(
  urls: string[],
  limit = 5,
): Promise<ExtractedContent[]> {
  const tasks = urls.slice(0, limit).map((url) => extractContent(url));
  const results = await Promise.allSettled(tasks);
  return results
    .filter((r): r is PromiseFulfilledResult<ExtractedContent | null> => r.status === "fulfilled")
    .map((r) => r.value)
    .filter((v): v is ExtractedContent => v !== null);
}
