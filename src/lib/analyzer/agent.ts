import "server-only";

import { Agent } from "@mariozechner/pi-agent-core";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import { Type } from "@sinclair/typebox";
import { listAlerts } from "../store/alerts";
import type { IntelAlert } from "../store/alerts";
import { loadConfig } from "../store/config";
import type { SignalType } from "../store/config";
import { buildModel } from "../model";

const searchAlertsSchema = Type.Object({
  signal: Type.Optional(Type.String({ description: "按信号类型过滤: red, green, blue, yellow" })),
  limit: Type.Optional(Type.Number({ description: "最多返回条数，默认 20" })),
});

function createSearchAlertsTool(): AgentTool<typeof searchAlertsSchema> {
  return {
    name: "search_alerts",
    label: "搜索情报",
    description: "搜索已入库的情报预警，可按信号类型过滤。",
    parameters: searchAlertsSchema,
    execute: async (_id, params) => {
      const { signal, limit } = params as { signal?: string; limit?: number };
      const opts: { signal?: SignalType; limit?: number } = {
        limit: limit ?? 20,
      };
      if (signal && ["red", "green", "blue", "yellow"].includes(signal)) {
        opts.signal = signal as SignalType;
      }
      const alerts = listAlerts(opts);
      if (alerts.length === 0) {
        return { content: [{ type: "text", text: "暂无情报。" }], details: { count: 0 } };
      }
      const lines = alerts.map((a, i) => `${i + 1}. [${a.signal}] ${a.title}\n   ${a.url}\n   ${a.snippet.slice(0, 100)}`);
      return {
        content: [{ type: "text", text: lines.join("\n\n") }],
        details: { count: alerts.length },
      };
    },
  };
}

export interface AnalysisResult {
  alertId: string;
  signal: SignalType;
  summary: string;
  keyPoints: string[];
  risk: string;
  importance?: number;
  tags?: string[];
  insight?: string;
}

export async function analyzeAlerts(alerts: IntelAlert[]): Promise<AnalysisResult[]> {
  const config = loadConfig();
  if (!config.model.apiKey?.trim()) {
    // Demo mode: classify by keyword only
    return alerts.map((a) => ({
      alertId: a.id,
      signal: a.signal,
      summary: `[演示模式] ${a.title}`,
      keyPoints: ["请配置 API Key 启用 AI 分析"],
      risk: "低",
      importance: 3,
      tags: [],
      insight: "",
    }));
  }

  const model = buildModel();
  const searchTool = createSearchAlertsTool();

  const signalDescriptions = Object.entries(config.signals)
    .map(([k, v]) => `${v.emoji} ${v.label} (${k}): ${v.keywords.join(", ")}`)
    .join("\n");

  const alertsText = alerts.map((a, i) => `${i + 1}. [${a.source}] ${a.title}\n${a.snippet}\nURL: ${a.url}`).join("\n\n");

  const systemPrompt = `你是科技情报分析师。根据以下信号分类规则，对每条情报进行分类和分析。

信号分类规则：
${signalDescriptions}

规则：
1. 每条情报必须归类为一个信号类型
2. 提炼 1-3 个关键点
3. 评估风险等级（高/中/低）
4. 给出重要性评分（1-5）：5=直接影响业务决策，4=行业趋势/竞品动态，3=需持续跟踪，2=仅供参考，1=噪音
5. 标注战略维度标签（可选数组）：从"行业盲点"、"战略价值"、"竞争强度"中选择适用的
6. 提炼一条结构化洞察（insight）：这条情报意味着什么？我们应如何响应？
7. 输出严格 JSON 数组格式`;

  const userMessage = `请分析以下情报，返回 JSON 数组，每项格式：
{"index": number, "signal": "red|green|blue|yellow", "summary": "一句话摘要", "keyPoints": ["关键点1", "关键点2"], "risk": "高/中/低", "importance": 1-5, "tags": ["行业盲点"], "insight": "结构化洞察"}

情报列表：
${alertsText}`;

  const agent = new Agent({
    initialState: {
      systemPrompt,
      model,
      tools: [searchTool],
      messages: [],
    },
    getApiKey: async () => config.model.apiKey,
  });

  const toolTrace: Array<{ tool: string; result?: string }> = [];
  agent.subscribe((ev) => {
    if (ev.type === "tool_execution_end") {
      toolTrace.push({
        tool: ev.toolName,
        result: JSON.stringify(ev.result).slice(0, 500),
      });
    }
  });

  await agent.prompt(userMessage);
  await agent.waitForIdle();

  // Extract text from last assistant message
  const lastAsst = [...agent.state.messages].reverse().find((m) => m.role === "assistant");
  const text = lastAsst && "content" in lastAsst
    ? (lastAsst as any).content
        .filter((c: any) => c.type === "text")
        .map((c: any) => c.text)
        .join("\n")
    : "";

  // Parse JSON from response
  try {
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as Array<{
        index: number;
        signal: string;
        summary: string;
        keyPoints: string[];
        risk: string;
        importance?: number;
        tags?: string[];
        insight?: string;
      }>;

      return parsed.map((item) => ({
        alertId: alerts[item.index - 1]?.id ?? "",
        signal: (["red", "green", "blue", "yellow"].includes(item.signal) ? item.signal : "yellow") as SignalType,
        summary: item.summary,
        keyPoints: item.keyPoints ?? [],
        risk: item.risk ?? "低",
        importance: item.importance ?? 3,
        tags: Array.isArray(item.tags) ? item.tags : [],
        insight: item.insight ?? "",
      }));
    }
  } catch {
    // Fall through to keyword-based classification
  }

  // Fallback: keyword-based classification
  return alerts.map((a) => ({
    alertId: a.id,
    signal: a.signal,
    summary: a.title,
    keyPoints: [],
    risk: "低",
    importance: 3,
    tags: [],
    insight: "",
  }));
}
