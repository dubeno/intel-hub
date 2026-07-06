"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink, Star } from "lucide-react";
import type { SignalType } from "@/lib/store/config";
import { stripHtml } from "@/lib/text";
import { COLUMN_THEME, formatTime, sortAlerts, type IntelAlert } from "./types";

function IntelListRow({ alert, rank }: { alert: IntelAlert; rank: number }) {
  const [open, setOpen] = useState(false);
  const theme = COLUMN_THEME[alert.signal];
  const hot = rank <= 3 || (alert.importance ?? 0) >= 4;
  const hasDetail = !!(alert.snippet || alert.analysis || alert.insight || (alert.tags?.length ?? 0));

  return (
    <article className="rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3.5">
      <div className="flex gap-3">
        <span
          className={`w-7 shrink-0 pt-0.5 text-center text-sm font-semibold tabular-nums ${
            hot ? theme.rankHot : "text-zinc-600"
          }`}
        >
          {rank}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <a
              href={alert.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 text-[15px] font-medium leading-snug text-zinc-100 hover:text-violet-300"
            >
              {alert.title}
            </a>
            {alert.premium && <Star className="mt-1 h-4 w-4 shrink-0 text-amber-400" />}
            <a
              href={alert.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 shrink-0 text-zinc-600 hover:text-zinc-300"
              aria-label="打开原文"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>

          {alert.insight && (
            <p className="mt-2 text-sm leading-relaxed text-violet-300/90">{stripHtml(alert.insight)}</p>
          )}

          {alert.snippet && !open && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-zinc-400">{stripHtml(alert.snippet)}</p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
            <span className={`rounded-full px-2 py-0.5 ${theme.chip}`}>{theme.label}</span>
            <span>{alert.source}</span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5">{alert.industry}</span>
            <span>{formatTime(alert.collectedAt)}</span>
            {alert.importance != null && alert.importance > 0 && (
              <span className="text-amber-400/90">重要 {alert.importance}</span>
            )}
            {hasDetail && (
              <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="ml-auto inline-flex items-center gap-0.5 text-zinc-500 hover:text-zinc-300"
              >
                {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {open ? "收起" : "展开"}
              </button>
            )}
          </div>

          {open && (
            <div className="mt-3 space-y-2 border-t border-zinc-800 pt-3 text-sm text-zinc-400">
              {alert.snippet && <p className="leading-relaxed">{stripHtml(alert.snippet)}</p>}
              {alert.analysis && (
                <p>
                  <span className="font-medium text-violet-300">AI 分析：</span>
                  {stripHtml(alert.analysis)}
                </p>
              )}
              {alert.tags && alert.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {alert.tags.map((tag) => (
                    <span key={tag} className="rounded bg-zinc-800 px-2 py-0.5 text-xs">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

interface IntelligenceListViewProps {
  alerts: IntelAlert[];
  signal: SignalType;
}

export function IntelligenceListView({ alerts, signal: _signal }: IntelligenceListViewProps) {
  const sorted = useMemo(() => sortAlerts(alerts), [alerts]);

  if (sorted.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 py-20 text-center text-sm text-zinc-500">
        该分类下暂无情报
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sorted.map((alert, i) => (
        <IntelListRow key={alert.id} alert={alert} rank={i + 1} />
      ))}
    </div>
  );
}
