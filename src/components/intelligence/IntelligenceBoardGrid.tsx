"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, ExternalLink, Star } from "lucide-react";
import type { SignalType } from "@/lib/store/config";
import {
  buildListHref,
  COLUMN_THEME,
  formatTime,
  PREVIEW_LIMIT,
  SIGNAL_ORDER,
  sortAlerts,
  type IntelAlert,
} from "./types";

function IntelPreviewRow({ alert, rank }: { alert: IntelAlert; rank: number }) {
  const theme = COLUMN_THEME[alert.signal];
  const hot = rank <= 3 || (alert.importance ?? 0) >= 4;

  return (
    <li className="border-b border-white/[0.06] py-2 last:border-0">
      <div className="flex gap-2">
        <span
          className={`w-5 shrink-0 pt-0.5 text-center text-xs font-semibold tabular-nums ${
            hot ? theme.rankHot : theme.rank
          }`}
        >
          {rank}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-1">
            <a
              href={alert.url}
              target="_blank"
              rel="noopener noreferrer"
              className="line-clamp-2 flex-1 text-[13px] leading-snug text-white/90 hover:text-white hover:underline"
            >
              {alert.title}
            </a>
            {alert.premium && <Star className="mt-0.5 h-3 w-3 shrink-0 text-amber-300" />}
          </div>
          <div className="mt-1 flex items-center gap-2 text-[10px] text-white/40">
            <span className="truncate max-w-[6rem]">{alert.source}</span>
            <span>{formatTime(alert.collectedAt)}</span>
          </div>
        </div>
      </div>
    </li>
  );
}

function SignalColumn({
  signal,
  alerts,
  industry,
  previewLimit,
}: {
  signal: SignalType;
  alerts: IntelAlert[];
  industry?: string;
  previewLimit: number;
}) {
  const theme = COLUMN_THEME[signal];
  const sorted = useMemo(() => sortAlerts(alerts), [alerts]);
  const preview = sorted.slice(0, previewLimit);

  return (
    <div className={`flex flex-col rounded-2xl border border-white/10 ${theme.shell}`}>
      <div className={`border-b px-3.5 py-3 ${theme.header}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-sm text-white/70">{theme.emoji}</span>
            <h3 className="truncate text-sm font-semibold tracking-wide text-white/90">{theme.label}</h3>
          </div>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${theme.chip}`}>
            {sorted.length}
          </span>
        </div>
      </div>

      <ol className="px-2 py-1">
        {preview.length === 0 ? (
          <li className="py-8 text-center text-xs text-white/35">暂无</li>
        ) : (
          preview.map((alert, i) => <IntelPreviewRow key={alert.id} alert={alert} rank={i + 1} />)
        )}
      </ol>

      {sorted.length > 0 && (
        <Link
          href={buildListHref(signal, industry)}
          className={`flex items-center justify-center gap-1 border-t px-3 py-2.5 text-xs font-medium text-white/55 transition-colors hover:bg-white/5 hover:text-white/90 ${theme.header}`}
        >
          查看全部
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

interface IntelligenceBoardGridProps {
  alerts: IntelAlert[];
  activeSignal?: SignalType | "";
  industry?: string;
  previewLimit?: number;
}

export function IntelligenceBoardGrid({
  alerts,
  activeSignal = "",
  industry,
  previewLimit = PREVIEW_LIMIT,
}: IntelligenceBoardGridProps) {
  const grouped = useMemo(() => {
    const map: Record<SignalType, IntelAlert[]> = {
      red: [],
      green: [],
      blue: [],
      yellow: [],
    };
    for (const a of alerts) map[a.signal].push(a);
    return map;
  }, [alerts]);

  const visibleSignals = activeSignal ? [activeSignal] : SIGNAL_ORDER;
  const limit = activeSignal ? Math.max(previewLimit, 8) : previewLimit;

  if (activeSignal) {
    return (
      <div className="mx-auto grid max-w-xl grid-cols-1 gap-4">
        <SignalColumn
          signal={activeSignal}
          alerts={grouped[activeSignal]}
          industry={industry}
          previewLimit={limit}
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
      {visibleSignals.map((signal) => (
        <SignalColumn
          key={signal}
          signal={signal}
          alerts={grouped[signal]}
          industry={industry}
          previewLimit={limit}
        />
      ))}
    </div>
  );
}

export type { IntelAlert };
