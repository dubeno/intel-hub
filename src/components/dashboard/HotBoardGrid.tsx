"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Settings as SettingsIcon } from "lucide-react";
import type { HotBoard } from "@/lib/hotboards/types";
import {
  applyItemFilters,
  boardHasContent,
  type HotBoardFilterPools,
} from "@/lib/hotboards/filters";
import { stripHtml } from "@/lib/text";
import { HotBoardFilters } from "./HotBoardFilters";

const PREVIEW_LIMIT = 5;

const BOARD_THEME: Record<
  string,
  { bg: string; header: string; accent: string; badge: string; logo: string }
> = {
  baidu: {
    bg: "bg-gradient-to-b from-[#1e3a8a]/90 to-[#172554]/95",
    header: "border-blue-400/20",
    accent: "text-blue-100",
    badge: "bg-blue-400/20 text-blue-200",
    logo: "🔵",
  },
  weibo: {
    bg: "bg-gradient-to-b from-[#7f1d1d]/90 to-[#450a0a]/95",
    header: "border-red-400/20",
    accent: "text-red-100",
    badge: "bg-red-400/20 text-red-200",
    logo: "🔴",
  },
  zhihu: {
    bg: "bg-gradient-to-b from-[#1e3a8a]/85 to-[#172554]/95",
    header: "border-sky-400/20",
    accent: "text-sky-100",
    badge: "bg-sky-400/20 text-sky-200",
    logo: "💬",
  },
  bilibili: {
    bg: "bg-gradient-to-b from-[#334155]/95 to-[#1e293b]/95",
    header: "border-slate-400/20",
    accent: "text-pink-200",
    badge: "bg-pink-400/15 text-pink-200",
    logo: "📺",
  },
  "bilibili-hot-search": {
    bg: "bg-gradient-to-b from-[#334155]/95 to-[#1e293b]/95",
    header: "border-pink-400/20",
    accent: "text-pink-200",
    badge: "bg-pink-400/15 text-pink-200",
    logo: "📺",
  },
  chongbuluo: {
    bg: "bg-gradient-to-b from-[#166534]/90 to-[#14532d]/95",
    header: "border-green-400/20",
    accent: "text-green-100",
    badge: "bg-green-400/20 text-green-200",
    logo: "🐛",
  },
  "chongbuluo-hot": {
    bg: "bg-gradient-to-b from-[#166534]/90 to-[#14532d]/95",
    header: "border-green-400/20",
    accent: "text-green-100",
    badge: "bg-green-400/20 text-green-200",
    logo: "🐛",
  },
  cls: {
    bg: "bg-gradient-to-b from-[#7f1d1d]/95 to-[#450a0a]/95",
    header: "border-red-400/20",
    accent: "text-red-100",
    badge: "bg-red-400/20 text-red-200",
    logo: "📈",
  },
  "cls-telegraph": {
    bg: "bg-gradient-to-b from-[#7f1d1d]/95 to-[#450a0a]/95",
    header: "border-red-400/20",
    accent: "text-red-100",
    badge: "bg-red-400/20 text-red-200",
    logo: "📈",
  },
  jin10: {
    bg: "bg-gradient-to-b from-[#1e3a8a]/90 to-[#0f172a]/95",
    header: "border-blue-400/20",
    accent: "text-blue-100",
    badge: "bg-blue-400/20 text-blue-200",
    logo: "📊",
  },
  "wallstreetcn-quick": {
    bg: "bg-gradient-to-b from-[#334155]/95 to-[#1e293b]/95",
    header: "border-slate-400/20",
    accent: "text-slate-100",
    badge: "bg-slate-400/20 text-slate-200",
    logo: "📰",
  },
  hackernews: {
    bg: "bg-gradient-to-b from-[#9a3412]/90 to-[#431407]/95",
    header: "border-orange-400/20",
    accent: "text-orange-100",
    badge: "bg-orange-400/20 text-orange-200",
    logo: "🟠",
  },
};

const DEFAULT_THEME = {
  bg: "bg-gradient-to-b from-zinc-800/95 to-zinc-900/95",
  header: "border-zinc-500/20",
  accent: "text-zinc-100",
  badge: "bg-zinc-500/20 text-zinc-200",
  logo: "📌",
};

function themeForBoard(id: string) {
  return BOARD_THEME[id] ?? DEFAULT_THEME;
}

const TAG_STYLE: Record<string, string> = {
  热: "bg-orange-500/80 text-white",
  沸: "bg-red-500/80 text-white",
  新: "bg-green-500/80 text-white",
  爆: "bg-orange-600/80 text-white",
  梗: "bg-purple-500/70 text-white",
  独家: "bg-blue-500/70 text-white",
  直播: "bg-pink-500/70 text-white",
  辟谣: "bg-zinc-500/70 text-white",
};

function HotBoardColumn({
  board,
  loading,
  onRefresh,
}: {
  board: HotBoard;
  loading: boolean;
  onRefresh: () => void;
}) {
  const theme = themeForBoard(board.id);
  const preview = board.items.slice(0, PREVIEW_LIMIT);

  return (
    <div className={`flex flex-col rounded-xl border border-white/10 ${theme.bg}`}>
      <div className={`flex items-center justify-between border-b px-3 py-2.5 ${theme.header}`}>
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-base">{theme.logo}</span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className={`truncate text-sm font-semibold ${theme.accent}`}>{board.name}</h3>
              <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${theme.badge}`}>
                {board.subtitle}
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="shrink-0 rounded p-1 text-white/50 hover:bg-white/10 hover:text-white disabled:opacity-50"
          title="刷新"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <ol className="px-2.5 py-1">
        {preview.map((item, i) => (
          <li key={`${item.url}-${i}`} className="flex gap-2 border-b border-white/5 py-2 last:border-0">
            <span
              className={`w-5 shrink-0 pt-0.5 text-center text-xs font-medium tabular-nums ${
                i < 3 ? "text-amber-300" : "text-white/35"
              }`}
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="line-clamp-2 text-[13px] leading-[1.35] text-white/90 hover:text-white hover:underline"
              >
                {stripHtml(item.title, 200)}
              </a>
            </div>
            {item.tag && (
              <span
                className={`shrink-0 self-start rounded px-1 py-0.5 text-[10px] leading-none ${
                  TAG_STYLE[item.tag] ?? "bg-white/15 text-white/80"
                }`}
              >
                {item.tag}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function applyFiltersToBoard(board: HotBoard, pools: HotBoardFilterPools): HotBoard {
  return {
    ...board,
    items: applyItemFilters(board.items, pools),
  };
}

export function HotBoardGrid() {
  const [boards, setBoards] = useState<HotBoard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [filterPools, setFilterPools] = useState<HotBoardFilterPools>({ include: [], exclude: [] });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hotboards");
      const data = (await res.json()) as { ok: boolean; boards?: HotBoard[] };
      if (data.ok && data.boards) setBoards(data.boards);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshOne = useCallback(async (id: string) => {
    setRefreshing(id);
    try {
      const res = await fetch(`/api/hotboards?id=${id}`);
      const data = (await res.json()) as { ok: boolean; board?: HotBoard };
      if (data.ok && data.board) {
        setBoards((prev) => prev.map((b) => (b.id === id ? data.board! : b)));
      }
    } finally {
      setRefreshing(null);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const visibleBoards = useMemo(() => {
    return boards
      .map((b) => applyFiltersToBoard(b, filterPools))
      .filter(boardHasContent);
  }, [boards, filterPools]);

  const filterActive = filterPools.include.length > 0 || filterPools.exclude.length > 0;

  return (
    <div className="space-y-4">
      <HotBoardFilters onChange={setFilterPools} />

      {loading && boards.length === 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl bg-zinc-800/50" />
          ))}
        </div>
      ) : visibleBoards.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 py-16 text-center text-sm text-zinc-500">
          {filterActive ? "过滤后无匹配内容，请调整正向/反向过滤池" : "暂无热榜数据"}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
            visibleBoards.length >= 3 ? "xl:grid-cols-3" : ""
          } ${visibleBoards.length >= 4 ? "2xl:grid-cols-4" : ""}`}
        >
          {visibleBoards.map((board) => (
            <HotBoardColumn
              key={board.id}
              board={board}
              loading={refreshing === board.id}
              onRefresh={() => refreshOne(board.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
