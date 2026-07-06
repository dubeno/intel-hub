"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { SignalType } from "@/lib/store/config";
import { IntelligenceListView } from "@/components/intelligence/IntelligenceListView";
import { COLUMN_THEME, SIGNAL_ORDER, type IntelAlert } from "@/components/intelligence/types";

interface IndustryOption {
  slug: string;
  name: string;
  icon: string;
}

function ListContent() {
  const searchParams = useSearchParams();
  const signalParam = searchParams.get("signal") as SignalType | null;
  const signal: SignalType = SIGNAL_ORDER.includes(signalParam as SignalType)
    ? (signalParam as SignalType)
    : "red";

  const [industryFilter, setIndustryFilter] = useState(searchParams.get("industry") ?? "");
  const [alerts, setAlerts] = useState<IntelAlert[]>([]);
  const [industries, setIndustries] = useState<IndustryOption[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAlerts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ signal, limit: "200" });
    if (industryFilter) params.set("industry", industryFilter);
    const res = await fetch(`/api/alerts?${params}`);
    const data = (await res.json()) as { alerts: IntelAlert[] };
    setAlerts(data.alerts);
    setLoading(false);
  }, [signal, industryFilter]);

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

  const theme = COLUMN_THEME[signal];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={industryFilter ? `/intelligence?industry=${encodeURIComponent(industryFilter)}` : "/intelligence"}
            className="mb-3 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-300"
            >
              <ArrowLeft className="h-4 w-4" />
              返回情报中心
            </Link>
          <h1 className="text-2xl font-bold">
            {theme.emoji} {theme.label}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {SIGNAL_ORDER.map((s) => {
          const params = new URLSearchParams({ signal: s });
          if (industryFilter) params.set("industry", industryFilter);
          const active = s === signal;
          return (
            <Link
              key={s}
              href={`/intelligence/list?${params.toString()}`}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active ? "bg-zinc-100 text-zinc-900" : "bg-zinc-800/60 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {COLUMN_THEME[s].label}
            </Link>
          );
        })}
      </div>

      {industries.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-zinc-500">行业</span>
          {["", ...industries.map((i) => i.slug)].map((slug) => {
            const params = new URLSearchParams({ signal });
            if (slug) params.set("industry", slug);
            const active = industryFilter === slug;
            const label = slug ? industries.find((i) => i.slug === slug)?.name ?? slug : "全部";
            const icon = slug ? industries.find((i) => i.slug === slug)?.icon : "";
            return (
              <Link
                key={slug || "all"}
                href={`/intelligence/list?${params.toString()}`}
                className={`rounded-full px-3 py-1 text-xs transition-colors ${
                  active
                    ? "bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30"
                    : "bg-zinc-800/80 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {icon} {label}
              </Link>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-zinc-800/40" />
          ))}
        </div>
      ) : (
        <IntelligenceListView alerts={alerts} signal={signal} />
      )}
    </div>
  );
}

export default function IntelligenceListPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-zinc-500">加载中...</div>}>
      <ListContent />
    </Suspense>
  );
}
