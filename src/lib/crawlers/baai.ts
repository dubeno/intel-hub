import "server-only";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

const BAAI_LIST = "https://hub-api.baai.ac.cn/api/v3/paper/list";

/** 智源 BAAI Hub 论文 API（同 ai-phs-news paper） */
export async function crawlBaaiPapers(): Promise<CrawlItem[]> {
  const res = await fetch(BAAI_LIST, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "pi-scheduler-intel/1.0",
    },
    body: JSON.stringify({
      page: 1,
      type: "newest",
      area: "agent,nlp,multimodal",
    }),
  });
  if (!res.ok) return [];
  const j = (await res.json()) as { data?: Array<Record<string, unknown>> };
  const data = j.data ?? [];
  const out: CrawlItem[] = [];
  for (const item of data) {
    const title = String(item.title ?? "").trim();
    const url = String(item.source ?? "").trim();
    const intro = String(item.introduction ?? "").trim();
    if (!title) continue;
    out.push({
      title,
      url: url || "https://hub.baai.ac.cn",
      text: intro ? intro.slice(0, 500) : title,
    });
  }
  return out;
}

const schema = Type.Object({ limit: Type.Optional(Type.Number()) });

export function createBaaiTool(limit: number): AgentTool<typeof schema> {
  return {
    name: "baai",
    label: "BAAI 论文",
    description: "获取智源 BAAI Hub 最新论文",
    parameters: schema,
    execute: async () => {
      const items = await crawlBaaiPapers();
      const sliced = items.slice(0, limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${sliced.length} 篇论文` }],
        details: sliced,
      };
    },
  };
}
