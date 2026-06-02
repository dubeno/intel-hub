import { NextResponse } from "next/server";
import { listAlerts, updateAlertAnalysis } from "@/lib/store/alerts";
import { analyzeAlerts } from "@/lib/analyzer/agent";

export async function POST() {
  try {
    const unanalyzed = listAlerts({ analyzed: false, limit: 50 });
    if (unanalyzed.length === 0) {
      return NextResponse.json({ ok: true, message: "没有未分析的情报", analyzed: 0 });
    }

    const results = await analyzeAlerts(unanalyzed);
    let count = 0;
    for (const r of results) {
      if (r.alertId) {
        updateAlertAnalysis(
          r.alertId,
          `${r.summary}\n关键点: ${r.keyPoints.join("; ")}\n风险: ${r.risk}`,
          r.signal,
          { importance: r.importance, tags: r.tags, insight: r.insight },
        );
        count++;
      }
    }

    return NextResponse.json({ ok: true, analyzed: count });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
