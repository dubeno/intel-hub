"use client";

import { useState, useEffect } from "react";
import type { IndustryConfig, SourceEntry } from "@/lib/store/industry";

interface ToolType {
  type: string;
  label: string;
  description: string;
  configurable: boolean;
}

interface Props {
  initial?: IndustryConfig;
  onSave: (config: IndustryConfig) => void;
  onCancel: () => void;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[\s]+/g, "-")
    .replace(/[^\w\-一-鿿]/g, "")
    .slice(0, 30);
}

export function IndustryForm({ initial, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "");
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [queries, setQueries] = useState(initial?.queries ?? [{ name: "", keywords: [""] }]);
  const [sources, setSources] = useState<SourceEntry[]>(initial?.sources ?? []);
  const [toolTypes, setToolTypes] = useState<ToolType[]>([]);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json() as Promise<{ toolTypes?: ToolType[] }>)
      .then((d) => { if (d.toolTypes) setToolTypes(d.toolTypes); });
  }, []);

  const builtinTypes = toolTypes.filter((t) => !t.configurable);
  const configurableTypes = toolTypes.filter((t) => t.configurable);

  const handleSave = () => {
    if (!name.trim() || !slug.trim()) return;
    onSave({
      slug: slug.trim(),
      name: name.trim(),
      enabled,
      icon,
      queries: queries.filter((q) => q.name.trim()),
      sources,
    });
  };

  const toggleBuiltin = (type: string, checked: boolean) => {
    if (checked) {
      setSources([...sources, { type, premium: false }]);
    } else {
      setSources(sources.filter((s) => s.type !== type));
    }
  };

  const setSourcePremium = (type: string, premium: boolean) => {
    setSources(sources.map((s) => s.type === type ? { ...s, premium } : s));
  };

  const addConfigurableSource = (type: string) => {
    setSources([...sources, { type, name: "", url: "", premium: false }]);
  };

  const removeSource = (index: number) => {
    setSources(sources.filter((_, i) => i !== index));
  };

  const updateSource = (index: number, patch: Partial<SourceEntry>) => {
    const next = [...sources];
    next[index] = { ...next[index], ...patch };
    setSources(next);
  };

  return (
    <div className="space-y-6 max-h-[70vh] overflow-y-auto pr-2">
      {/* Basic Info */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-zinc-300">基本信息</h3>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">行业名称</label>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!initial) setSlug(slugify(e.target.value));
              }}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-amber-500"
              placeholder="人工智能"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Slug</label>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-amber-500"
              placeholder="ai"
              disabled={!!initial}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-400">图标</label>
            <input
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-amber-500"
              placeholder="🤖"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-zinc-300">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="rounded" />
          启用
        </label>
      </div>

      {/* Queries */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-zinc-300">搜索查询</h3>
        {queries.map((q, qi) => (
          <div key={qi} className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3">
            <div className="flex gap-2">
              <input
                value={q.name}
                onChange={(e) => {
                  const next = [...queries];
                  next[qi] = { ...next[qi], name: e.target.value };
                  setQueries(next);
                }}
                className="flex-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-amber-500"
                placeholder="查询名称"
              />
              <button onClick={() => setQueries(queries.filter((_, i) => i !== qi))} className="text-xs text-red-400 hover:text-red-300">删除</button>
            </div>
            <div className="flex flex-wrap gap-1">
              {q.keywords.map((kw, ki) => (
                <input
                  key={ki}
                  value={kw}
                  onChange={(e) => {
                    const next = [...queries];
                    const kws = [...next[qi].keywords];
                    kws[ki] = e.target.value;
                    next[qi] = { ...next[qi], keywords: kws };
                    setQueries(next);
                  }}
                  className="w-28 rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-100 outline-none focus:border-amber-500"
                  placeholder="关键词"
                />
              ))}
              <button
                onClick={() => {
                  const next = [...queries];
                  next[qi] = { ...next[qi], keywords: [...next[qi].keywords, ""] };
                  setQueries(next);
                }}
                className="rounded border border-dashed border-zinc-600 px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
              >+</button>
            </div>
          </div>
        ))}
        <button onClick={() => setQueries([...queries, { name: "", keywords: [""] }])} className="text-xs text-amber-400 hover:text-amber-300">+ 添加查询</button>
      </div>

      {/* Built-in Sources */}
      {builtinTypes.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-zinc-300">内置数据源</h3>
          <div className="space-y-2">
            {builtinTypes.map((tt) => {
              const src = sources.find((s) => s.type === tt.type);
              const checked = !!src;
              return (
                <div key={tt.type} className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900 p-2.5">
                  <label className="flex items-center gap-2 text-sm text-zinc-200">
                    <input type="checkbox" checked={checked} onChange={(e) => toggleBuiltin(tt.type, e.target.checked)} className="rounded" />
                    {tt.label}
                  </label>
                  <span className="text-xs text-zinc-500">{tt.description}</span>
                  {checked && (
                    <label className="ml-auto flex items-center gap-1 text-xs text-amber-400">
                      <input type="checkbox" checked={src.premium} onChange={(e) => setSourcePremium(tt.type, e.target.checked)} className="rounded" />
                      重磅
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Configurable Sources */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-zinc-300">自定义数据源</h3>
        {sources.filter((s) => configurableTypes.some((t) => t.type === s.type)).map((src) => {
          const globalIdx = sources.indexOf(src);
          const tt = configurableTypes.find((t) => t.type === src.type);
          return (
            <div key={globalIdx} className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3">
              <div className="flex items-center gap-2">
                <span className="rounded bg-zinc-800 px-2 py-1 text-xs text-zinc-400">{tt?.label ?? src.type}</span>
                <input
                  value={src.name ?? ""}
                  onChange={(e) => updateSource(globalIdx, { name: e.target.value })}
                  className="flex-1 rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-amber-500"
                  placeholder="显示名称"
                />
                <label className="flex items-center gap-1 text-xs text-amber-400">
                  <input type="checkbox" checked={src.premium} onChange={(e) => updateSource(globalIdx, { premium: e.target.checked })} className="rounded" />
                  重磅
                </label>
                <button onClick={() => removeSource(globalIdx)} className="text-xs text-red-400 hover:text-red-300">删除</button>
              </div>
              <input
                value={src.url ?? ""}
                onChange={(e) => updateSource(globalIdx, { url: e.target.value })}
                className="w-full rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-amber-500"
                placeholder="URL"
              />
              {src.type === "scrape" && (
                <div className="grid grid-cols-2 gap-2">
                  {(["item", "title", "link", "snippet"] as const).map((field) => (
                    <input
                      key={field}
                      value={src.selectors?.[field] ?? ""}
                      onChange={(e) => {
                        const selectors = { ...(src.selectors ?? { item: "", title: "", link: "", snippet: "" }), [field]: e.target.value };
                        updateSource(globalIdx, { selectors });
                      }}
                      className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-100 outline-none focus:border-amber-500"
                      placeholder={`${field} 选择器`}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Add configurable source buttons */}
        <div className="flex gap-2">
          {configurableTypes.map((tt) => (
            <button
              key={tt.type}
              onClick={() => addConfigurableSource(tt.type)}
              className="rounded border border-dashed border-zinc-600 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 hover:border-zinc-400"
            >
              + {tt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
        <button onClick={onCancel} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800">取消</button>
        <button
          onClick={handleSave}
          disabled={!name.trim() || !slug.trim()}
          className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {initial ? "保存" : "创建"}
        </button>
      </div>
    </div>
  );
}
