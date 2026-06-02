import "server-only";
import { load } from "cheerio";
import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

const AI_BOT_DAILY = "https://ai-bot.cn/daily-ai-news/";

/** ai-bot 每日快讯（同 ai-phs-news ai_bot） */
export async function crawlAiBotNews(): Promise<CrawlItem[]> {
  const res = await fetch(AI_BOT_DAILY, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; pi-scheduler/1.0; +https://github.com/badlogic/pi-mono)",
    },
    next: { revalidate: 0 },
  });
  if (!res.ok) return [];
  const $ = load(await res.text());
  const out: CrawlItem[] = [];
  $("div.news-item").each((_, el) => {
    const a = $(el).find("h2 a").first();
    const title = a.text().trim();
    let href = a.attr("href")?.trim() ?? "";
    if (!title) return;
    if (href && !href.startsWith("http")) {
      href = new URL(href, AI_BOT_DAILY).href;
    }
    out.push({ title, url: href || AI_BOT_DAILY, text: title });
  });
  return out;
}

const schema = Type.Object({ limit: Type.Optional(Type.Number()) });

export function createAibotTool(limit: number): AgentTool<typeof schema> {
  return {
    name: "aibot",
    label: "AI-Bot 快讯",
    description: "获取 AI-Bot 每日 AI 新闻",
    parameters: schema,
    execute: async () => {
      const items = await crawlAiBotNews();
      const sliced = items.slice(0, limit);
      return {
        content: [{ type: "text" as const, text: `获取 ${sliced.length} 条新闻` }],
        details: sliced,
      };
    },
  };
}
