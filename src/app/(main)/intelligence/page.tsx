"use client";

import Link from "next/link";
import { useState, useEffect, useCallback, useMemo, Suspense } from "react";
// breakdown/todayCount helpers removed for minimal UI
import { useSearchParams } from "next/navigation";
import { List } from "lucide-react";
import type { SignalType } from "@/lib/store/config";
import { IntelligenceBoardGrid } from "@/components/intelligence/IntelligenceBoardGrid";
import { buildListHref, type IntelAlert } from "@/components/intelligence/types";

interface IndustryOption {
  slug: string;
  name: string;
  icon: string;
}

const SIGNAL_TABS: Array<{ key: SignalType | ""; label: string }> = [
  { key: "", label: "全部分栏" },
  { key: "red", label: "竞对" },
  { key: "green", label: "机会" },
  { key: "blue", label: "政策" },
  { key: "yellow", label: "趋势" },
];

function IntelligenceContent() {
  const searchParams = useSearchParams();
  const [alerts, setAlerts] = useState<IntelAlert[]>([]);
  const [industries, setIndustries] = useState<IndustryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [signalTab, setSignalTab] = useState<SignalType | "">("");
  const [industryFilter, setIndustryFilter] = useState(searchParams.get("industry") ?? "");
  const [action, setAction] = useState("");

  const fetchAlerts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (industryFilter) params.set("industry", industryFilter);
    params.set("limit", "100");
    const res = await fetch(`/api/alerts?${params}`);
    const data = (await res.json()) as { alerts: IntelAlert[] };
    setAlerts(data.alerts);
    setLoading(false);
  }, [industryFilter]);

  const fetchIndustries = useCallback(async () => {
    const res = await fetch("/api/industries");
    const data = (await res.json()) as { ok: boolean; industries: IndustryOption[] };
    if (data.ok) setIndustries(data.industries);
  }, []);

  useEffect(() => {
    fetchAlerts();
    fetchIndustries();
  }, [fetchAlerts, fetchIndustries]);

  useEffect(() => {
    const ind = searchParams.get("industry");
    if (ind) setIndustryFilter(ind);
  }, [searchParams]);

  const handleCrawl = async () => {
    setAction("crawl");
    await fetch("/api/crawl", {
      method: "POST",
      body: JSON.stringify(industryFilter ? { industry: industryFilter } : {}),
    });
    setAction("");
    fetchAlerts();
  };

  const handleAnalyze = async () => {
    setAction("analyze");
    await fetch("/api/analyze", { method: "POST" });
    setAction("");
    fetchAlerts();
  };

  const breakdown = useMemo(() => {
    const b = { red: 0, green: 0, blue: 0, yellow: 0 } as Record<SignalType, number>;
    alerts.forEach((a) => b[a.signal]++);
    return b;
  }, [alerts]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">情报中心</h1>
        </div>
        <div className="flex gap-2">
          <Link
            href={
              signalTab
                ? buildListHref(signalTab, industryFilter || undefined)
                : `/intelligence/list?signal=red${industryFilter ? `&industry=${encodeURIComponent(industryFilter)}` : ""}`
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            <List className="h-4 w-4" />
            完整列表
          </Link>
          <button
            type="button"
            onClick={handleCrawl}
            disabled={!!action}
            className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {action === "crawl" ? "采集中..." : "采集"}
          </button>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!!action}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
          >
            {action === "analyze" ? "分析中..." : "AI 分析"}
          </button>
        </div>
      </div>

      {industries.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-500">行业</span>
          <button
            type="button"
            onClick={() => setIndustryFilter("")}
            className={`rounded-full px-3 py-1 text-xs transition-colors ${
              !industryFilter
                ? "bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30"
                : "bg-zinc-800/80 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            全部
          </button>
          {industries.map((ind) => (
            <button
              key={ind.slug}
              type="button"
              onClick={() => setIndustryFilter(ind.slug)}
              className={`rounded-full px-3 py-1 text-xs transition-colors ${
                industryFilter === ind.slug
                  ? "bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30"
                  : "bg-zinc-800/80 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {ind.icon} {ind.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {SIGNAL_TABS.map((tab) => (
          <button
            key={tab.key || "all"}
            type="button"
            onClick={() => setSignalTab(tab.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              signalTab === tab.key
                ? "bg-zinc-100 text-zinc-900"
                : "bg-zinc-800/60 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
          {Array.from({ length: signalTab ? 1 : 4 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-zinc-800/40" />
          ))}
        </div>
      ) : alerts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 py-20 text-center text-sm text-zinc-500">
          暂无情报，点击「采集」开始
        </div>
      ) : (
        <IntelligenceBoardGrid
          alerts={alerts}
          activeSignal={signalTab}
          industry={industryFilter || undefined}
        />
      )}
    </div>
  );
}

export default function IntelligencePage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-zinc-500">加载中...</div>}>
      <IntelligenceContent />
    </Suspense>
  );
}
