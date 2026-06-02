"use client";

import { useState, useEffect } from "react";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";

interface ReportAlert {
  title: string;
  url: string;
  snippet: string;
  source: string;
  signal: string;
  importance?: number;
  tags?: string[];
  insight?: string;
  analysis?: string;
}

interface InsightSection {
  title: string;
  items: string[];
}

interface Report {
  id: string;
  title: string;
  summary: string;
  sections: InsightSection[];
  alerts: ReportAlert[];
  alertCount: number;
  signalBreakdown: Record<string, number>;
  createdAt: string;
  pushed: { feishu: boolean; dingtalk: boolean };
}

const SIGNAL_COLORS: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  red: { bg: "bg-red-500/10", text: "text-red-400", dot: "bg-red-400", label: "竞对" },
  green: { bg: "bg-emerald-500/10", text: "text-emerald-400", dot: "bg-emerald-400", label: "机会" },
  blue: { bg: "bg-blue-500/10", text: "text-blue-400", dot: "bg-blue-400", label: "政策" },
  yellow: { bg: "bg-amber-500/10", text: "text-amber-400", dot: "bg-amber-400", label: "趋势" },
};

const SECTION_STYLES: Record<string, { icon: string; border: string; accent: string }> = {
  "今日要点": { icon: "📌", border: "border-l-amber-500", accent: "text-amber-400" },
  "趋势信号": { icon: "📡", border: "border-l-blue-500", accent: "text-blue-400" },
  "行业盲点": { icon: "⚠️", border: "border-l-orange-500", accent: "text-orange-400" },
  "行动建议": { icon: "🎯", border: "border-l-green-500", accent: "text-green-400" },
};

function SignalBadge({ signal }: { signal: string }) {
  const s = SIGNAL_COLORS[signal] ?? SIGNAL_COLORS.yellow;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${s.bg} ${s.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

function ReportContent({ report }: { report: Report }) {
  const [showAlerts, setShowAlerts] = useState(false);
  const { sections, alerts, summary, signalBreakdown, alertCount } = report;

  // Group alerts by industry for raw view
  const alertsByIndustry = new Map<string, ReportAlert[]>();
  for (const a of alerts) {
    if (!alertsByIndustry.has(a.source)) alertsByIndustry.set(a.source, []);
    alertsByIndustry.get(a.source)!.push(a);
  }

  return (
    <div className="space-y-6">
      {/* Stats bar */}
      <div className="flex items-center gap-4 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-3">
        <div className="text-sm">
          <span className="text-zinc-400">共</span>
          <span className="mx-1 text-lg font-bold text-zinc-100">{alertCount}</span>
          <span className="text-zinc-400">条情报</span>
        </div>
        <div className="h-4 w-px bg-zinc-800" />
        {Object.entries(signalBreakdown).map(([signal, count]) => {
          if (count === 0) return null;
          const s = SIGNAL_COLORS[signal] ?? SIGNAL_COLORS.yellow;
          return (
            <div key={signal} className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${s.dot}`} />
              <span className={`text-sm font-medium ${s.text}`}>{count}</span>
            </div>
          );
        })}
      </div>

      {/* Summary */}
      {summary && (
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
          <div className="text-xs text-zinc-500 mb-2">报告摘要</div>
          <p className="text-sm text-zinc-200 leading-relaxed">{summary}</p>
        </div>
      )}

      {/* Insight sections */}
      {sections && sections.length > 0 && (
        <div className="space-y-4">
          {sections.map((section, i) => {
            const style = SECTION_STYLES[section.title] ?? { icon: "📋", border: "border-l-zinc-500", accent: "text-zinc-400" };
            return (
              <div key={i} className={`rounded-lg border border-zinc-800 border-l-2 ${style.border} bg-zinc-900 p-4`}>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-200">
                  <span>{style.icon}</span>
                  <span>{section.title}</span>
                </h3>
                <ul className="space-y-2">
                  {section.items.map((item, j) => (
                    <li key={j} className="flex gap-2 text-sm text-zinc-300">
                      <span className={`mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full ${style.accent.replace("text-", "bg-")}`} />
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* Raw alerts collapsible */}
      {alerts.length > 0 && (
        <div className="rounded-lg border border-zinc-800 bg-zinc-900">
          <button
            onClick={() => setShowAlerts(!showAlerts)}
            className="flex w-full items-center gap-2 px-4 py-3 text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            {showAlerts ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            原始情报数据 ({alerts.length} 条)
          </button>
          {showAlerts && (
            <div className="border-t border-zinc-800 p-4 space-y-2 max-h-[600px] overflow-y-auto">
              {alerts.map((a, i) => (
                <div key={i} className="rounded border border-zinc-800 bg-zinc-900/50 p-3 hover:bg-zinc-800/50 transition-colors">
                  <div className="flex items-center gap-2 flex-wrap">
                    <SignalBadge signal={a.signal} />
                    {a.importance && a.importance >= 4 && (
                      <span className="inline-flex items-center rounded-full bg-orange-500/10 px-2 py-0.5 text-xs font-medium text-orange-400">
                        {a.importance}/5
                      </span>
                    )}
                    <span className="text-xs text-zinc-600">{a.source}</span>
                  </div>
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 flex items-center gap-1 text-sm font-medium text-zinc-100 hover:text-amber-400 transition-colors"
                  >
                    {a.title}
                    <ExternalLink className="h-3 w-3 flex-shrink-0 text-zinc-600" />
                  </a>
                  {a.snippet && <p className="mt-1 text-xs text-zinc-500 line-clamp-2">{a.snippet}</p>}
                  {a.insight && (
                    <div className="mt-2 rounded bg-zinc-800/60 border-l-2 border-amber-500/50 p-2 text-xs text-zinc-300">
                      <span className="text-amber-400 font-medium">洞察：</span> {a.insight}
                    </div>
                  )}
                  {a.tags && a.tags.length > 0 && (
                    <div className="mt-1.5 flex gap-1 flex-wrap">
                      {a.tags.map((tag) => (
                        <span key={tag} className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-400">{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [selected, setSelected] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/reports")
      .then((r) => r.json() as Promise<{ reports: Report[] }>)
      .then((d) => { setReports(d.reports); setLoading(false); });
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">历史报告</h1>

      {loading ? (
        <div className="text-center text-zinc-500 py-8">加载中...</div>
      ) : reports.length === 0 ? (
        <div className="text-center text-zinc-500 py-8">暂无报告</div>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-1 space-y-2">
            {reports.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelected(r)}
                className={`w-full rounded-lg border p-3 text-left text-sm transition-colors ${
                  selected?.id === r.id
                    ? "border-amber-500 bg-zinc-800"
                    : "border-zinc-800 bg-zinc-900 hover:bg-zinc-800"
                }`}
              >
                <div className="font-medium text-zinc-100">{r.title}</div>
                <div className="mt-1 text-xs text-zinc-500">
                  {r.alertCount} 条情报 | {r.createdAt.slice(0, 16)}
                </div>
                <div className="mt-1 flex gap-1.5">
                  {Object.entries(r.signalBreakdown).map(([signal, count]) => {
                    if (count === 0) return null;
                    const s = SIGNAL_COLORS[signal] ?? SIGNAL_COLORS.yellow;
                    return (
                      <span key={signal} className={`inline-flex items-center gap-0.5 text-xs ${s.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                        {count}
                      </span>
                    );
                  })}
                </div>
                <div className="mt-1 flex gap-2 text-xs text-zinc-500">
                  {r.pushed.feishu && <span className="text-green-400">飞书已推</span>}
                  {r.pushed.dingtalk && <span className="text-green-400">钉钉已推</span>}
                </div>
              </button>
            ))}
          </div>
          <div className="col-span-2">
            {selected ? (
              <ReportContent report={selected} />
            ) : (
              <div className="rounded-lg border border-zinc-800 bg-zinc-900 text-center text-zinc-500 py-8">
                选择一份报告查看详情
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
