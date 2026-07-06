"use client";

import { useEffect, useState } from "react";
import { Filter, ChevronDown, ChevronUp } from "lucide-react";
import {
  loadFilterPools,
  parseFilterPool,
  poolsToText,
  saveFilterPools,
  type HotBoardFilterPools,
} from "@/lib/hotboards/filters";

interface HotBoardFiltersProps {
  onChange: (pools: HotBoardFilterPools) => void;
}

export function HotBoardFilters({ onChange }: HotBoardFiltersProps) {
  const [open, setOpen] = useState(false);
  const [includeText, setIncludeText] = useState("");
  const [excludeText, setExcludeText] = useState("");

  useEffect(() => {
    const pools = loadFilterPools();
    setIncludeText(poolsToText(pools.include));
    setExcludeText(poolsToText(pools.exclude));
    onChange(pools);
  }, [onChange]);

  const commit = (include: string, exclude: string) => {
    const pools = {
      include: parseFilterPool(include),
      exclude: parseFilterPool(exclude),
    };
    saveFilterPools(pools);
    onChange(pools);
  };

  const includeCount = parseFilterPool(includeText).length;
  const excludeCount = parseFilterPool(excludeText).length;
  const active = includeCount > 0 || excludeCount > 0;

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left"
      >
        <span className="inline-flex items-center gap-2 text-sm text-zinc-300">
          <Filter className="h-4 w-4" />
          过滤池
          {active && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-400">
              正向 {includeCount} · 反向 {excludeCount}
            </span>
          )}
        </span>
        {open ? <ChevronUp className="h-4 w-4 text-zinc-500" /> : <ChevronDown className="h-4 w-4 text-zinc-500" />}
      </button>

      {open && (
        <div className="space-y-3 border-t border-zinc-800 px-4 pb-4 pt-3">
          <label className="block">
            <span className="text-xs font-medium text-emerald-400">正向过滤池</span>
            <span className="ml-2 text-[11px] text-zinc-500">留空=不过滤；有词时标题须匹配任一关键词</span>
            <textarea
              value={includeText}
              onChange={(e) => {
                setIncludeText(e.target.value);
                commit(e.target.value, excludeText);
              }}
              rows={3}
              placeholder="AI&#10;芯片&#10;政策"
              className="mt-1.5 w-full resize-y rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500/50 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-rose-400">反向过滤池</span>
            <span className="ml-2 text-[11px] text-zinc-500">标题匹配任一关键词则隐藏</span>
            <textarea
              value={excludeText}
              onChange={(e) => {
                setExcludeText(e.target.value);
                commit(includeText, e.target.value);
              }}
              rows={3}
              placeholder="明星&#10;八卦&#10;广告"
              className="mt-1.5 w-full resize-y rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-rose-500/50 focus:outline-none"
            />
          </label>
          <p className="text-[11px] text-zinc-600">关键词用换行、逗号或分号分隔；过滤后无内容的栏目会自动隐藏。</p>
        </div>
      )}
    </div>
  );
}
