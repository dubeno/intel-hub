import "server-only";

import { Cron } from "croner";
import { Agent } from "@mariozechner/pi-agent-core";
import { loadConfig } from "./store/config";
import { crawlIndustrySources } from "./crawlers";
import { ingestAlerts, listAlerts } from "./store/alerts";
import { classifySignal } from "./analyzer/signals";
import { analyzeAlerts } from "./analyzer/agent";
import { saveReport, updateReportPush, type InsightSection, type ReportAlert } from "./store/reports";
import { pushToFeishu } from "./pusher/feishu";
import { pushToDingTalk } from "./pusher/dingtalk";
import { listIndustries } from "./store/industries";
import { buildModel } from "./model";

function log(msg: string, ...args: unknown[]) {
  console.error(`[scheduler] ${msg}`, ...args);
}

async function runCrawl() {
  log("starting crawl...");
  try {
    const industries = listIndustries().filter((i) => i.enabled);
    if (industries.length === 0) {
      log("no enabled industries, skipping crawl");
      return;
    }

    for (const industry of industries) {
      log(`crawling industry: ${industry.name} (${industry.slug})`);
      try {
        const cfg = loadConfig();
        const result = await crawlIndustrySources(industry, {
          serpApiKey: cfg.serpApiKey,
          limitPerSource: 10,
        });

        // Classify signals and prepare for ingestion
        const classified = result.items.map((item) => ({
          title: item.title,
          url: item.url,
          snippet: item.text,
          source: item.source,
          signal: classifySignal(item.title, item.text),
          industry: industry.slug,
          premium: item.premium,
        }));

        const { ingested, skipped } = ingestAlerts(classified);
        log(`  ${industry.slug}: ${ingested} new, ${skipped} duplicates`);
        if (result.errors.length > 0) {
          log(`  ${industry.slug} errors:`, result.errors);
        }
      } catch (e) {
        log(`  ${industry.slug} crawl error:`, e);
      }
    }

    log("crawl done for all industries");
  } catch (e) {
    log("crawl error:", e);
  }
}

async function runAnalyze() {
  log("starting analysis...");
  try {
    const unanalyzed = listAlerts({ analyzed: false, limit: 50 });
    if (unanalyzed.length === 0) {
      log("no unanalyzed alerts");
      return;
    }

    const results = await analyzeAlerts(unanalyzed);
    for (const r of results) {
      if (r.alertId) {
        const { updateAlertAnalysis } = await import("./store/alerts");
        updateAlertAnalysis(r.alertId, `${r.summary}\n关键点: ${r.keyPoints.join("; ")}\n风险: ${r.risk}`, r.signal, { importance: r.importance, tags: r.tags, insight: r.insight });
      }
    }
    log(`analysis done: ${results.length} alerts analyzed`);
  } catch (e) {
    log("analysis error:", e);
  }
}

export async function runReport() {
  log("generating report...");
  try {
    const config = loadConfig();
    const industries = listIndustries();
    const alerts = listAlerts({ limit: 80 });
    const today = new Date().toISOString().slice(0, 10);

    // Build signal breakdown
    const breakdown: Record<string, number> = { red: 0, green: 0, blue: 0, yellow: 0 };
    for (const a of alerts) breakdown[a.signal]++;

    // Build raw alert data for drill-down
    const industryMap = new Map(industries.map((i) => [i.slug, i]));
    const reportAlerts: ReportAlert[] = alerts.map((a) => ({
      title: a.title,
      url: a.url,
      snippet: a.snippet,
      source: a.source,
      signal: a.signal,
      importance: a.importance,
      tags: a.tags,
      insight: a.insight,
      analysis: a.analysis,
    }));

    // Generate LLM-driven report
    let summary = "";
    let sections: InsightSection[] = [];

    if (config.model.apiKey?.trim()) {
      try {
        const result = await generateReportWithLLM(alerts, industries, config);
        summary = result.summary;
        sections = result.sections;
      } catch (e) {
        log("LLM report generation failed, falling back to template:", e);
      }
    }

    // Fallback: simple template if no LLM or LLM failed
    if (!summary) {
      const lines = [`科技情报日报 ${today}`, `共 ${alerts.length} 条情报：🔴${breakdown.red} 🟢${breakdown.green} 🔵${breakdown.blue} 🟡${breakdown.yellow}`, ""];
      const topAlerts = [...alerts].sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0)).slice(0, 10);
      for (const a of topAlerts) {
        const ind = industryMap.get(a.industry);
        lines.push(`• [${ind?.name ?? a.industry}] ${a.title}`);
        if (a.insight) lines.push(`  洞察：${a.insight}`);
      }
      summary = lines.join("\n");
      sections = [
        { title: "今日要点", items: topAlerts.slice(0, 5).map((a) => a.title) },
        { title: "数据概览", items: [`共 ${alerts.length} 条情报`, `🔴 竞对 ${breakdown.red}  🟢 机会 ${breakdown.green}  🔵 政策 ${breakdown.blue}  🟡 趋势 ${breakdown.yellow}`] },
      ];
    }

    const report = saveReport({
      title: `科技情报日报 ${today}`,
      summary,
      sections,
      alerts: reportAlerts,
      alertCount: alerts.length,
      signalBreakdown: breakdown,
      pushed: { feishu: false, dingtalk: false },
    });

    // Push LLM summary
    if (config.push.feishu.enabled && config.push.feishu.webhook) {
      const r = await pushToFeishu(config.push.feishu.webhook, report.title, summary.slice(0, 4000));
      updateReportPush(report.id, "feishu", r.ok);
      log(`feishu push: ${r.ok ? "ok" : r.error}`);
    }
    if (config.push.dingtalk.enabled && config.push.dingtalk.webhook) {
      const r = await pushToDingTalk(config.push.dingtalk.webhook, report.title, summary.slice(0, 4000));
      updateReportPush(report.id, "dingtalk", r.ok);
      log(`dingtalk push: ${r.ok ? "ok" : r.error}`);
    }

    log(`report done: ${report.id}`);
  } catch (e) {
    log("report error:", e);
  }
}

async function generateReportWithLLM(
  alerts: Array<{ title: string; snippet: string; source: string; signal: string; industry: string; importance?: number; tags?: string[]; insight?: string; analysis?: string }>,
  industries: Array<{ slug: string; name: string; icon: string }>,
  config: ReturnType<typeof loadConfig>,
): Promise<{ summary: string; sections: InsightSection[] }> {
  const model = buildModel();
  const industryMap = new Map(industries.map((i) => [i.slug, i]));

  // Build alerts text grouped by industry
  const grouped = new Map<string, typeof alerts>();
  for (const a of alerts) {
    if (!grouped.has(a.industry)) grouped.set(a.industry, []);
    grouped.get(a.industry)!.push(a);
  }

  const alertsText = [...grouped.entries()].map(([slug, items]) => {
    const ind = industryMap.get(slug);
    const header = ind ? `${ind.icon} ${ind.name}` : slug;
    const lines = items
      .sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0))
      .slice(0, 20)
      .map((a) => {
        const parts = [`- [${a.signal}] ${a.title}`];
        if (a.importance) parts.push(`  重要度: ${a.importance}/5`);
        if (a.insight) parts.push(`  洞察: ${a.insight}`);
        if (a.snippet) parts.push(`  摘要: ${a.snippet.slice(0, 100)}`);
        return parts.join("\n");
      });
    return `### ${header}\n${lines.join("\n")}`;
  }).join("\n\n");

  const systemPrompt = `你是资深科技情报分析师。根据今日采集的情报数据，撰写一份精炼的情报分析报告。

报告必须包含以下 4 个板块，每个板块 3-5 条要点：

1. **今日要点** — 最重要的 3-5 件事，一句话说清楚发生了什么、意味着什么
2. **趋势信号** — 热度变化、新出现的话题、值得关注的方向
3. **行业盲点** — 外部变化可能打破现有规则或带来意外机会的信号
4. **行动建议** — 具体该做什么，每条都要可执行

要求：
- 要点要精炼、有洞察力，不要简单罗列标题
- 综合多条情报形成判断，而非逐条复述
- 优先关注重要度 4-5 的情报
- 用中文输出`;

  const userMessage = `今日情报数据（共 ${alerts.length} 条）：

${alertsText}

请输出 JSON 格式：
{
  "summary": "一段话总结今日情报要点（用于飞书/钉钉推送，200字以内）",
  "sections": [
    { "title": "今日要点", "items": ["要点1", "要点2", ...] },
    { "title": "趋势信号", "items": [...] },
    { "title": "行业盲点", "items": [...] },
    { "title": "行动建议", "items": [...] }
  ]
}`;

  const agent = new Agent({
    initialState: {
      systemPrompt,
      model,
      tools: [],
      messages: [],
    },
    getApiKey: async () => config.model.apiKey,
  });

  await agent.prompt(userMessage);
  await agent.waitForIdle();

  const lastAsst = [...agent.state.messages].reverse().find((m) => m.role === "assistant");
  const text = lastAsst && "content" in lastAsst
    ? (lastAsst as any).content
        .filter((c: any) => c.type === "text")
        .map((c: any) => c.text)
        .join("\n")
    : "";

  // Parse JSON
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    const parsed = JSON.parse(jsonMatch[0]) as {
      summary: string;
      sections: Array<{ title: string; items: string[] }>;
    };
    return {
      summary: parsed.summary ?? "",
      sections: Array.isArray(parsed.sections) ? parsed.sections : [],
    };
  }

  throw new Error("LLM response did not contain valid JSON");
}

let _started = false;

export function startScheduler() {
  if (_started) return;
  _started = true;

  try {
    const config = loadConfig();
    log("starting scheduler...");

    new Cron(config.schedule.crawl, { timezone: "Asia/Shanghai" }, () => runCrawl());
    new Cron(config.schedule.analyze, { timezone: "Asia/Shanghai" }, () => runAnalyze());
    new Cron(config.schedule.report, { timezone: "Asia/Shanghai" }, () => runReport());

    log(`scheduled: crawl=${config.schedule.crawl}, analyze=${config.schedule.analyze}, report=${config.schedule.report}`);
  } catch (e) {
    log("failed to start scheduler:", e);
  }
}
