"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Save, Search } from "lucide-react";

interface SourceMeta {
  name: string;
  subtitle?: string;
}

interface HotBoardSource {
  id: string;
  provider: "newsnow" | "self";
  name?: string;
  subtitle?: string;
}

interface CatalogEntry extends SourceMeta {
  id: string;
}

interface CatalogResponse {
  ok: boolean;
  enabled: HotBoardSource[];
  catalog: CatalogEntry[];
  newsnowBaseUrl: string;
}

const COLUMN_LABELS: Record<string, string> = {
  china: "国内综合",
  finance: "财经金融",
  tech: "科技",
  sports: "体育",
  world: "国际",
};

function inferColumn(id: string, name: string): string {
  const lower = `${id} ${name}`.toLowerCase();
  if (/财联社|财经|雪球|格隆汇|金十|华尔街|fastbull|mktnews|gelonghui|cls|jin10|wallstreetcn|xueqiu/.test(lower)) return "finance";
  if (/v2ex|github|黑客|hacker|掘金|juejin|solidot|sspai|ithome|aihot|techxplore|freebuf|kaopu|coolapk|pengyou|pcbeta|hupu/.test(lower)) return "tech";
  if (/hupu|虎扑|dongqiudi|懂球|nba|soccer|football/.test(lower)) return "sports";
  if (/zaobao|联合|sputnik|reuters|bbc|当哈|world|cnn|纸牌|印尼|arxiv/.test(lower)) return "world";
  return "china";
}

export default function HotBoardSettingsPage() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [enabled, setEnabled] = useState<HotBoardSource[]>([]);
  const [enabledSet, setEnabledSet] = useState<Set<string>>(new Set());
  const [baseUrl, setBaseUrl] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hotboards?catalog=1");
      const data = (await res.json()) as CatalogResponse;
      if (!data.ok) return;
      setCatalog(data.catalog);
      setEnabled(data.enabled);
      setEnabledSet(new Set(data.enabled.map((s) => s.id)));
      setBaseUrl(data.newsnowBaseUrl);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (c) => c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q),
    );
  }, [catalog, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, CatalogEntry[]>();
    for (const c of filteredCatalog) {
      const col = inferColumn(c.id, c.name);
      if (!map.has(col)) map.set(col, []);
      map.get(col)!.push(c);
    }
    return map;
  }, [filteredCatalog]);

  const toggle = (id: string) => {
    setEnabledSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/hotboards/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newsnowBaseUrl: baseUrl, enabledIds: [...enabledSet] }),
      });
      const data = (await res.json()) as { ok: boolean; sources?: HotBoardSource[]; error?: string };
      if (data.ok) {
        setEnabled(data.sources ?? []);
        setEnabledSet(new Set((data.sources ?? []).map((s) => s.id)));
        setMessage("已保存");
      } else {
        setMessage(`保存失败: ${data.error ?? "未知错误"}`);
      }
    } catch (e) {
      setMessage(`保存失败: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(false);
      setTimeout(() => setMessage(""), 2500);
    }
  };

  const reset = () => {
    setEnabledSet(new Set(enabled.map((s) => s.id)));
  };

  const selectedCount = enabledSet.size;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/dashboard"
            className="mb-2 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-300"
          >
            <ArrowLeft className="h-4 w-4" />
            返回热榜
          </Link>
          <h1 className="text-2xl font-bold">热榜源设置</h1>
          <p className="mt-1 text-sm text-zinc-500">
            勾选要展示的热榜栏目，当前已选 <span className="text-zinc-300">{selectedCount}</span> 个
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={reset}
            disabled={saving}
            className="rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
          >
            重置
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "保存中..." : "保存"}
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="text-xs text-zinc-500">NewsNow 服务地址</span>
          <input
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://newsnow.busiyi.world"
            className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-amber-500/50 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-xs text-zinc-500">搜索</span>
          <div className="mt-1 flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2">
            <Search className="h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="按名称或 ID 过滤"
              className="w-full bg-transparent text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
            />
          </div>
        </label>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2 text-sm text-emerald-400">
          {message}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-zinc-800/40" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {[...grouped.entries()].map(([col, items]) => (
            <section key={col}>
              <h2 className="mb-3 text-sm font-semibold text-zinc-300">
                {COLUMN_LABELS[col] ?? col}
                <span className="ml-2 text-xs text-zinc-600">
                  {items.filter((i) => enabledSet.has(i.id)).length}/{items.length}
                </span>
              </h2>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => {
                  const checked = enabledSet.has(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                        checked
                          ? "border-amber-500/40 bg-amber-500/5"
                          : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(item.id)}
                        className="mt-0.5 h-4 w-4 accent-amber-500"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-zinc-100">{item.name}</span>
                          {item.subtitle && (
                            <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                              {item.subtitle}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
                          {item.id}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}