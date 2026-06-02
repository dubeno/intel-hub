"use client";

import { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Star, Flame, Clock, ChevronDown, ChevronUp, ArrowUpRight } from "lucide-react";
import type { SignalType } from "@/lib/store/config";

interface Alert {
  id: string;
  title: string;
  url: string;
  snippet: string;
  source: string;
  signal: SignalType;
  industry: string;
  premium: boolean;
  collectedAt: string;
  analyzed: boolean;
  analysis?: string;
  importance?: number;
  tags?: string[];
  insight?: string;
}

interface IndustryOption {
  slug: string;
  name: string;
  icon: string;
}

const SIGNAL_CONFIG: Record<SignalType, { emoji: string; label: string; color: string; ring: string; bg: string }> = {
  red:   { emoji: "🔴", label: "竞对动态", color: "text-red-400",     ring: "ring-red-500/30",     bg: "bg-red-500/10" },
  green: { emoji: "🟢", label: "机会",     color: "text-green-400",   ring: "ring-green-500/30",   bg: "bg-green-500/10" },
  blue:  { emoji: "🔵", label: "政策",     color: "text-blue-400",    ring: "ring-blue-500/30",    bg: "bg-blue-500/10" },
  yellow:{ emoji: "🟡", label: "趋势",     color: "text-amber-400",   ring: "ring-amber-500/30",   bg: "bg-amber-500/10" },
};

const SIGNAL_TABS: Array<{ key: SignalType | ""; label: string }> = [
  { key: "", label: "全部" },
  { key: "red", label: "🔴 竞对" },
  { key: "green", label: "🟢 机会" },
  { key: "blue", label: "🔵 政策" },
  { key: "yellow", label: "🟡 趋势" },
];

function ImportanceDots({ value }: { value: number }) {
  return (
    <span className="inline-flex gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full ${i < value ? "bg-orange-400" : "bg-zinc-700"}`}
        />
      ))}
    </span>
  );
}

// ─── High priority card (importance >= 4) ───

function HeroCard({ alert }: { alert: Alert }) {
  const cfg = SIGNAL_CONFIG[alert.signal];
  return (
    <div className={`rounded-xl border border-zinc-700 ${cfg.bg} p-5 ring-1 ${cfg.ring}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${cfg.color} ${cfg.ring} ${cfg.bg}`}>
              {cfg.emoji} {cfg.label}
            </span>
            {alert.premium && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-xs font-semibold text-amber-400 ring-1 ring-amber-500/20">
                <Star className="h-3 w-3" /> 重磅
              </span>
            )}
            {alert.importance && (
              <span className="inline-flex items-center gap-1.5 text-xs text-orange-400">
                <Flame className="h-3 w-3" />
                <ImportanceDots value={alert.importance} />
              </span>
            )}
          </div>
          <a
            href={alert.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group block"
          >
            <h3 className="text-base font-semibold text-zinc-100 group-hover:text-amber-400 transition-colors leading-snug">
              {alert.title}
              <ArrowUpRight className="inline ml-1 h-3.5 w-3.5 text-zinc-600 group-hover:text-amber-400 transition-colors" />
            </h3>
          </a>
          {alert.snippet && (
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed line-clamp-3">{alert.snippet}</p>
          )}
          {alert.insight && (
            <div className="mt-3 rounded-lg bg-zinc-900/60 border-l-2 border-amber-500 px-3 py-2.5">
              <span className="text-xs font-semibold text-amber-400">洞察</span>
              <p className="mt-0.5 text-sm text-zinc-300 leading-relaxed">{alert.insight}</p>
            </div>
          )}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3 text-xs text-zinc-500">
        <span>{alert.source}</span>
        <span className="rounded bg-zinc-800 px-1.5 py-0.5">{alert.industry}</span>
        <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{alert.collectedAt.slice(0, 16)}</span>
        {alert.tags && alert.tags.length > 0 && (
          <span className="flex gap-1 ml-auto">
            {alert.tags.map((tag) => (
              <span key={tag} className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-400">{tag}</span>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Normal card ───

function AlertCard({ alert }: { alert: Alert }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = SIGNAL_CONFIG[alert.signal];
  const hasInsight = !!alert.insight;
  const hasAnalysis = alert.analyzed && !!alert.analysis;

  return (
    <div className="group rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 hover:bg-zinc-800/40 transition-colors">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 h-2 w-2 flex-shrink-0 rounded-full ${cfg.color.replace("text-", "bg-")}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <a
              href={alert.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-zinc-100 hover:text-amber-400 transition-colors line-clamp-1"
            >
              {alert.title}
            </a>
            {alert.premium && <Star className="h-3 w-3 flex-shrink-0 text-amber-400" />}
          </div>

          {/* Inline insight — always visible if available */}
          {hasInsight && (
            <p className="mt-1.5 text-xs text-amber-400/90 leading-relaxed">
              {alert.insight}
            </p>
          )}

          {/* Meta row */}
          <div className="mt-1.5 flex items-center gap-2 text-xs text-zinc-500">
            <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 ${cfg.bg} ${cfg.color}`}>
              {cfg.label}
            </span>
            <span>{alert.source}</span>
            {alert.importance && <ImportanceDots value={alert.importance} />}
            <span className="text-zinc-600">{alert.collectedAt.slice(0, 16)}</span>
            {(hasInsight || hasAnalysis) && (
              <button
                onClick={() => setExpanded(!expanded)}
                className="ml-auto flex items-center gap-0.5 text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                详情
              </button>
            )}
          </div>

          {/* Expanded detail */}
          {expanded && (
            <div className="mt-3 space-y-2 border-t border-zinc-800 pt-3">
              {alert.snippet && (
                <p className="text-xs text-zinc-400 leading-relaxed">{alert.snippet}</p>
              )}
              {hasAnalysis && (
                <div className="rounded bg-zinc-800/50 px-3 py-2 text-xs text-zinc-300">
                  <span className="font-semibold text-amber-400">AI 分析：</span> {alert.analysis}
                </div>
              )}
              {alert.tags && alert.tags.length > 0 && (
                <div className="flex gap-1 flex-wrap">
                  {alert.tags.map((tag) => (
                    <span key={tag} className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-400">{tag}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Source group ───

function SourceGroup({ source, alerts }: { source: string; alerts: Alert[] }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div>
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="flex items-center gap-2 mb-2 text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
      >
        {collapsed ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
        {source}
        <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-zinc-500">{alerts.length}</span>
      </button>
      {!collapsed && (
        <div className="space-y-1.5 ml-5">
          {alerts.map((a) => <AlertCard key={a.id} alert={a} />)}
        </div>
      )}
    </div>
  );
}

// ─── Main page ───

function IntelligenceContent() {
  const searchParams = useSearchParams();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [industries, setIndustries] = useState<IndustryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [signalTab, setSignalTab] = useState<SignalType | "">("");
  const [industryFilter, setIndustryFilter] = useState(searchParams.get("industry") ?? "");
  const [action, setAction] = useState("");

  const fetchAlerts = useCallback(async () => {
    const params = new URLSearchParams();
    if (signalTab) params.set("signal", signalTab);
    if (industryFilter) params.set("industry", industryFilter);
    params.set("limit", "100");
    const res = await fetch(`/api/alerts?${params}`);
    const data = (await res.json()) as { alerts: Alert[] };
    setAlerts(data.alerts);
    setLoading(false);
  }, [signalTab, industryFilter]);

  const fetchIndustries = useCallback(async () => {
    const res = await fetch("/api/industries");
    const data = (await res.json()) as { ok: boolean; industries: IndustryOption[] };
    if (data.ok) setIndustries(data.industries);
  }, []);

  useEffect(() => { fetchAlerts(); fetchIndustries(); }, [fetchAlerts, fetchIndustries]);

  useEffect(() => {
    const ind = searchParams.get("industry");
    if (ind) setIndustryFilter(ind);
  }, [searchParams]);

  const handleCrawl = async () => {
    setAction("crawl");
    await fetch("/api/crawl", { method: "POST", body: JSON.stringify(industryFilter ? { industry: industryFilter } : {}) });
    setAction("");
    fetchAlerts();
  };

  const handleAnalyze = async () => {
    setAction("analyze");
    await fetch("/api/analyze", { method: "POST" });
    setAction("");
    fetchAlerts();
  };

  // ─── Derived data ───

  const { highPriority, rest } = useMemo(() => {
    const sorted = [...alerts].sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0));
    return {
      highPriority: sorted.filter((a) => (a.importance ?? 0) >= 4),
      rest: sorted.filter((a) => (a.importance ?? 0) < 4),
    };
  }, [alerts]);

  // Group remaining alerts by source
  const groupedBySource = useMemo(() => {
    const groups = new Map<string, Alert[]>();
    for (const a of rest) {
      const key = a.source || "其他";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(a);
    }
    // Sort groups by alert count descending
    return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [rest]);

  // Breakdown for stats
  const breakdown = useMemo(() => {
    const b = { red: 0, green: 0, blue: 0, yellow: 0 } as Record<SignalType, number>;
    alerts.forEach((a) => b[a.signal]++);
    return b;
  }, [alerts]);

  // Today's count
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayCount = alerts.filter((a) => a.collectedAt.startsWith(todayStr)).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">情报中心</h1>
          <p className="mt-0.5 text-sm text-zinc-500">
            {todayCount > 0 ? `今日新增 ${todayCount} 条` : `共 ${alerts.length} 条情报`}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleCrawl}
            disabled={!!action}
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {action === "crawl" ? "采集中..." : "采集"}
          </button>
          <button
            onClick={handleAnalyze}
            disabled={!!action}
            className="rounded-lg bg-zinc-700 px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-600 disabled:opacity-50"
          >
            {action === "analyze" ? "分析中..." : "AI 分析"}
          </button>
        </div>
      </div>

      {/* Industry filter */}
      {industries.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">行业：</span>
          <button
            onClick={() => setIndustryFilter("")}
            className={`rounded-full px-3 py-1 text-xs transition-colors ${
              !industryFilter ? "bg-amber-500/20 text-amber-400 ring-1 ring-amber-500/30" : "bg-zinc-800 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            全部
          </button>
          {industries.map((ind) => (
            <button
              key={ind.slug}
              onClick={() => setIndustryFilter(ind.slug)}
              className={`rounded-full px-3 py-1 text-xs transition-colors ${
                industryFilter === ind.slug ? "bg-amber-500/20 text-amber-400 ring-1 ring-amber-500/30" : "bg-zinc-800 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {ind.icon} {ind.name}
            </button>
          ))}
        </div>
      )}

      {/* Signal type tabs with counts */}
      <div className="flex gap-1 border-b border-zinc-800 pb-2">
        {SIGNAL_TABS.map((tab) => {
          const count = tab.key ? breakdown[tab.key] : alerts.length;
          return (
            <button
              key={tab.key}
              onClick={() => setSignalTab(signalTab === tab.key ? "" : tab.key)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                signalTab === tab.key
                  ? "bg-amber-500/10 text-amber-400"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {tab.label} <span className="ml-1 text-xs opacity-60">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center text-zinc-500 py-16">加载中...</div>
      ) : alerts.length === 0 ? (
        <div className="text-center text-zinc-500 py-16">暂无情报，点击"采集"开始</div>
      ) : (
        <div className="space-y-8">
          {/* Section 1: High priority alerts */}
          {highPriority.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Flame className="h-4 w-4 text-orange-400" />
                <h2 className="text-sm font-semibold text-zinc-200">高优先级</h2>
                <span className="rounded-full bg-orange-500/10 px-2 py-0.5 text-xs text-orange-400">{highPriority.length}</span>
              </div>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {highPriority.map((a) => <HeroCard key={a.id} alert={a} />)}
              </div>
            </div>
          )}

          {/* Section 2: Rest grouped by source */}
          {groupedBySource.length > 0 && (
            <div className="space-y-5">
              {highPriority.length > 0 && (
                <div className="flex items-center gap-2">
                  <div className="h-px flex-1 bg-zinc-800" />
                  <span className="text-xs text-zinc-600">其他情报</span>
                  <div className="h-px flex-1 bg-zinc-800" />
                </div>
              )}
              {groupedBySource.map(([source, sourceAlerts]) => (
                <SourceGroup key={source} source={source} alerts={sourceAlerts} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function IntelligencePage() {
  return (
    <Suspense fallback={<div className="text-center text-zinc-500 py-16">加载中...</div>}>
      <IntelligenceContent />
    </Suspense>
  );
}
