"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, TrendingUp, AlertTriangle, Leaf, Shield } from "lucide-react";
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
}

interface IndustryStats {
  slug: string;
  name: string;
  icon: string;
  enabled: boolean;
  total: number;
  premium: number;
  breakdown: Record<string, number>;
  latest: Alert[];
}

interface DashboardData {
  global: {
    total: number;
    premium: number;
    breakdown: Record<string, number>;
    industries: number;
  };
  industries: IndustryStats[];
  premiumAlerts: Alert[];
}

const SIGNAL_CONFIG: Record<SignalType, { emoji: string; label: string; color: string; icon: typeof AlertTriangle }> = {
  red: { emoji: "🔴", label: "竞对动态", color: "text-red-400", icon: AlertTriangle },
  green: { emoji: "🟢", label: "机会", color: "text-green-400", icon: Leaf },
  blue: { emoji: "🔵", label: "政策", color: "text-blue-400", icon: Shield },
  yellow: { emoji: "🟡", label: "趋势", color: "text-yellow-400", icon: TrendingUp },
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState("");
  const router = useRouter();

  const fetchData = async () => {
    const res = await fetch("/api/dashboard");
    const json = (await res.json()) as DashboardData & { ok: boolean };
    if (json.ok) {
      setData(json);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleCrawlAll = async () => {
    setAction("crawl");
    await fetch("/api/crawl", { method: "POST", body: JSON.stringify({}) });
    setAction("");
    fetchData();
  };

  const handleAnalyze = async () => {
    setAction("analyze");
    await fetch("/api/analyze", { method: "POST" });
    setAction("");
    fetchData();
  };

  if (loading || !data) {
    return <div className="text-center text-zinc-500 py-8">加载中...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">仪表盘</h1>
        <div className="flex gap-2">
          <button
            onClick={handleCrawlAll}
            disabled={!!action}
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {action === "crawl" ? "采集中..." : "全部采集"}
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

      {/* Global Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-center">
          <div className="text-2xl font-bold">{data.global.total}</div>
          <div className="text-xs text-zinc-400">总情报数</div>
        </div>
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-center">
          <div className="text-2xl font-bold text-amber-400">{data.global.premium}</div>
          <div className="flex items-center justify-center gap-1 text-xs text-amber-400/70">
            <Star className="h-3 w-3" /> 重磅
          </div>
        </div>
        {(Object.entries(SIGNAL_CONFIG) as [SignalType, (typeof SIGNAL_CONFIG)["red"]][]).map(([key, cfg]) => (
          <div key={key} className="rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-center">
            <div className="text-2xl font-bold">{data.global.breakdown[key] ?? 0}</div>
            <div className="text-xs text-zinc-400">{cfg.emoji} {cfg.label}</div>
          </div>
        ))}
      </div>

      {/* Premium Alerts */}
      {data.premiumAlerts.length > 0 && (
        <div>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
            <Star className="h-4 w-4 text-amber-400" /> 重磅情报
          </h2>
          <div className="space-y-2">
            {data.premiumAlerts.slice(0, 10).map((alert) => {
              const cfg = SIGNAL_CONFIG[alert.signal];
              return (
                <div key={alert.id} className="rounded-lg border border-amber-500/20 bg-zinc-900 p-3">
                  <div className="flex items-start gap-2">
                    <span className={`${cfg.color}`}>{cfg.emoji}</span>
                    <a href={alert.url} target="_blank" rel="noopener noreferrer" className="flex-1 text-sm font-medium text-zinc-100 hover:text-amber-400">
                      {alert.title}
                    </a>
                    <span className="shrink-0 rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">{alert.industry}</span>
                    <span className="shrink-0 text-xs text-zinc-600">{alert.collectedAt.slice(0, 10)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Industry Modules */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">行业模块</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.industries.map((ind) => (
            <Link
              key={ind.slug}
              href={`/intelligence?industry=${ind.slug}`}
              className="rounded-lg border border-zinc-800 bg-zinc-900 p-4 transition-colors hover:border-zinc-700"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{ind.icon || "📊"}</span>
                  <span className="font-medium">{ind.name}</span>
                </div>
                {ind.premium > 0 && (
                  <span className="flex items-center gap-1 text-xs text-amber-400">
                    <Star className="h-3 w-3" /> {ind.premium}
                  </span>
                )}
              </div>
              <div className="mt-3 text-sm text-zinc-400">
                总计 <span className="text-zinc-200 font-medium">{ind.total}</span> 条情报
              </div>
              <div className="mt-2 flex gap-3 text-xs">
                <span>🔴{ind.breakdown.red ?? 0}</span>
                <span>🟢{ind.breakdown.green ?? 0}</span>
                <span>🔵{ind.breakdown.blue ?? 0}</span>
                <span>🟡{ind.breakdown.yellow ?? 0}</span>
              </div>
              {ind.latest.length > 0 && (
                <div className="mt-3 space-y-1">
                  {ind.latest.slice(0, 3).map((a) => (
                    <div key={a.id} className="truncate text-xs text-zinc-500">
                      {a.premium && <Star className="mr-1 inline h-3 w-3 text-amber-400" />}
                      {a.title}
                    </div>
                  ))}
                </div>
              )}
            </Link>
          ))}

          {/* Add Industry Card */}
          <Link
            href="/settings"
            className="flex items-center justify-center rounded-lg border border-dashed border-zinc-700 p-8 text-zinc-500 transition-colors hover:border-zinc-500 hover:text-zinc-300"
          >
            <div className="text-center">
              <div className="text-3xl">+</div>
              <div className="mt-1 text-sm">添加行业</div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
