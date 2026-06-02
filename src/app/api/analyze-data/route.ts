import { NextResponse } from "next/server";
import { Agent } from "@mariozechner/pi-agent-core";
import { buildModel } from "@/lib/model";
import { loadConfig } from "@/lib/store/config";
import { listRecords } from "@/lib/data/store";
import type { DataRecord } from "@/lib/data/store";

function formatRecordsForAnalysis(records: DataRecord[]): string {
  return records
    .map((r, i) => {
      const parts = [
        `${i + 1}. [${r.source}] ${r.title}`,
        r.excerpt || r.content.slice(0, 200),
        `URL: ${r.url}`,
        r.publishedTime ? `时间: ${r.publishedTime}` : "",
        r.author ? `作者: ${r.author}` : "",
      ].filter(Boolean);
      return parts.join("\n");
    })
    .join("\n\n");
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      question?: string;
      industry?: string;
      date?: string;
      limit?: number;
    };

    const config = loadConfig();
    if (!config.model.apiKey?.trim()) {
      return NextResponse.json({
        ok: true,
        analysis: "请先在设置中配置 API Key 以启用数据分析。",
      });
    }

    // Load structured data
    const records = listRecords({
      industry: body.industry,
      date: body.date,
      limit: body.limit ?? 30,
    });

    if (records.length === 0) {
      return NextResponse.json({
        ok: true,
        analysis: "暂无数据。请先使用正文提取工具采集网页内容。",
      });
    }

    const dataText = formatRecordsForAnalysis(records);

    const systemPrompt = `你是数据分析专家。根据提供的结构化数据，进行深度分析。

分析要求：
1. 识别关键趋势和模式
2. 发现异常信号
3. 提炼可执行的洞察
4. 评估风险和机会
5. 用中文回答，结构化输出`;

    const userMessage = body.question
      ? `请分析以下数据并回答问题：${body.question}\n\n数据（${records.length} 条）：\n${dataText}`
      : `请对以下 ${records.length} 条数据进行全面分析：\n${dataText}`;

    const model = buildModel();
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
      : "分析失败";

    return NextResponse.json({
      ok: true,
      analysis: text,
      dataCount: records.length,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
