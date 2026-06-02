import "server-only";

import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

/**
 * Field mapping config: maps JSON response fields to CrawlItem fields.
 * Each value can be:
 * - A simple field name: "title"
 * - A dot path: "data.items.0.title"
 * - An array path: "results.*.name" (* iterates)
 */
export interface FieldMapping {
  title: string;
  url: string;
  text: string;
}

/**
 * Resolve a dot-path value from a JSON object.
 * Supports basic dot notation: "data.items.title"
 */
function resolvePath(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  const parts = path.split(".");
  let current: unknown = obj;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      // If we hit an array mid-path, try each element
      const idx = parseInt(part, 10);
      if (!isNaN(idx)) {
        current = (current as Record<number, unknown>)[idx];
      } else {
        // Not a number — return array for wildcard handling
        return current;
      }
    } else if (typeof current === "object") {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return current;
}

/**
 * Find the array to iterate over in the response.
 * Given itemsPath like "data.items" or "results", resolve to an array.
 */
function resolveItemsArray(data: unknown, itemsPath: string): unknown[] {
  const resolved = resolvePath(data, itemsPath);
  if (Array.isArray(resolved)) return resolved;
  return [];
}

/**
 * Convert a raw JSON object to a CrawlItem using field mapping.
 */
function mapToCrawlItem(item: unknown, mapping: FieldMapping): CrawlItem | null {
  const title = String(resolvePath(item, mapping.title) ?? "").trim();
  const rawUrl = String(resolvePath(item, mapping.url) ?? "").trim();
  const text = String(resolvePath(item, mapping.text) ?? "").trim();

  if (!title) return null;

  return {
    title,
    url: rawUrl || "",
    text: text || title,
  };
}

/**
 * Crawl a JSON API endpoint and map results to CrawlItems.
 */
export async function crawlApi(
  apiUrl: string,
  opts: {
    itemsPath: string;
    mapping: FieldMapping;
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
    limit?: number;
  },
): Promise<CrawlItem[]> {
  try {
    const fetchOpts: RequestInit = {
      method: opts.method ?? "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json",
        ...opts.headers,
      },
      signal: AbortSignal.timeout(15_000),
    };

    if (opts.body && (opts.method ?? "GET") !== "GET") {
      fetchOpts.body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
      if (!fetchOpts.headers) fetchOpts.headers = {};
      (fetchOpts.headers as Record<string, string>)["Content-Type"] ??= "application/json";
    }

    const res = await fetch(apiUrl, fetchOpts);
    if (!res.ok) return [];

    const data: unknown = await res.json();
    const items = resolveItemsArray(data, opts.itemsPath);
    if (items.length === 0) return [];

    const limit = opts.limit ?? 20;
    const results: CrawlItem[] = [];

    for (const item of items.slice(0, limit)) {
      const mapped = mapToCrawlItem(item, opts.mapping);
      if (mapped) results.push(mapped);
    }

    return results;
  } catch {
    return [];
  }
}

// ─── AgentTool ───

const schema = Type.Object({
  url: Type.String({ description: "API 端点 URL" }),
  itemsPath: Type.String({ description: "数组字段路径，如 'data.items' 或 'results'" }),
  mapping: Type.Object({
    title: Type.String({ description: "标题字段路径" }),
    url: Type.String({ description: "链接字段路径" }),
    text: Type.String({ description: "摘要字段路径" }),
  }),
  method: Type.Optional(Type.String({ description: "HTTP 方法，默认 GET" })),
  headers: Type.Optional(Type.Record(Type.String(), Type.String())),
  limit: Type.Optional(Type.Number({ description: "最多返回条数，默认 20" })),
});

export function createApiTool(
  apiUrl: string,
  itemsPath: string,
  mapping: FieldMapping,
  limit = 20,
): AgentTool<typeof schema> {
  return {
    name: "api",
    label: "JSON API",
    description: `通用 JSON API 抓取: ${apiUrl}`,
    parameters: schema,
    execute: async (_id, params) => {
      const p = params as Record<string, unknown>;
      const items = await crawlApi(p.url as string ?? apiUrl, {
        itemsPath: (p.itemsPath as string) ?? itemsPath,
        mapping: (p.mapping as FieldMapping) ?? mapping,
        method: p.method as string | undefined,
        headers: p.headers as Record<string, string> | undefined,
        body: p.body,
        limit: (p.limit as number) ?? limit,
      });
      return {
        content: [{ type: "text" as const, text: `获取 ${items.length} 条 API 数据` }],
        details: items,
      };
    },
  };
}
