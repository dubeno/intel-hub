import "server-only";
import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

const HF_MIRROR_MODELS = "https://hf-mirror.com/models";

/** Hugging Face 镜像新模型（同 ai-phs-news hugging_face，链接指向 huggingface.co） */
export async function crawlHfMirrorModels(): Promise<CrawlItem[]> {
  const res = await fetch(HF_MIRROR_MODELS, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; pi-scheduler/1.0)",
    },
    next: { revalidate: 0 },
  });
  if (!res.ok) return [];
  const $ = load(await res.text());
  const out: CrawlItem[] = [];
  $("article.overview-card-wrapper").each((_, el) => {
    const a = $(el).find("a").first();
    if (!a.length) return;
    const href = a.attr("href")?.trim() ?? "";
    const header = a.find("header");
    const title =
      header.attr("title")?.trim() || header.text().trim() || a.text().trim();
    if (!title) return;
    const url = href
      ? href.startsWith("http")
        ? href
        : `https://huggingface.co${href}`
      : "https://huggingface.co/models";
    out.push({ title, url, text: title });
  });
  return out;
}

const schema = Type.Object({ limit: Type.Optional(Type.Number()) });

export function createHfTool(limit: number): AgentTool<typeof schema> {
  return {
    name: "hf",
    label: "HuggingFace 新模型",
    description: "获取 HuggingFace 镜像最新模型",
    parameters: schema,
    execute: async () => {
      const items = await crawlHfMirrorModels();
      const sliced = items.slice(0, limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${sliced.length} 个模型` }],
        details: sliced,
      };
    },
  };
}
