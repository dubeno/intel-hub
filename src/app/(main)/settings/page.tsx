"use client";

import { useState, useEffect, useCallback } from "react";
import { Pencil, Trash2, Plus } from "lucide-react";
import { IndustryForm } from "@/components/IndustryForm";
import type { IndustryConfig } from "@/lib/store/industry";

type Tab = "global" | "industries";

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>("global");
  const [yaml, setYaml] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  // Industries state
  const [industries, setIndustries] = useState<IndustryConfig[]>([]);
  const [editingIndustry, setEditingIndustry] = useState<IndustryConfig | null>(null);
  const [creatingIndustry, setCreatingIndustry] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json() as Promise<{ yaml: string }>)
      .then((d) => setYaml(d.yaml));
  }, []);

  const fetchIndustries = useCallback(async () => {
    const res = await fetch("/api/industries");
    const data = (await res.json()) as { ok: boolean; industries: IndustryConfig[] };
    if (data.ok) setIndustries(data.industries);
  }, []);

  useEffect(() => { fetchIndustries(); }, [fetchIndustries]);

  const handleSave = async () => {
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ yaml }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      setMessage(data.ok ? "保存成功" : `保存失败: ${data.error}`);
    } catch {
      setMessage("保存失败");
    }
    setSaving(false);
  };

  const handleSaveIndustry = async (config: IndustryConfig) => {
    const method = editingIndustry ? "PUT" : "POST";
    const url = editingIndustry ? `/api/industries/${config.slug}` : "/api/industries";
    await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });
    setEditingIndustry(null);
    setCreatingIndustry(false);
    fetchIndustries();
  };

  const handleDeleteIndustry = async (slug: string) => {
    if (!confirm(`确定删除行业 "${slug}"？`)) return;
    await fetch(`/api/industries/${slug}`, { method: "DELETE" });
    fetchIndustries();
  };

  const tabs = [
    { key: "global" as const, label: "全局配置" },
    { key: "industries" as const, label: "行业管理" },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">设置</h1>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-zinc-800 pb-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.key ? "bg-amber-500/10 text-amber-400" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Global Config Tab */}
      {tab === "global" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-zinc-400">config/intel.yaml（信号、推送、调度、模型）</p>
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {saving ? "保存中..." : "保存"}
            </button>
          </div>
          {message && (
            <div className={`rounded-lg p-3 text-sm ${message.includes("成功") ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
              {message}
            </div>
          )}
          <div className="rounded-lg border border-zinc-800 bg-zinc-900">
            <div className="border-b border-zinc-800 px-4 py-2 text-xs text-zinc-500">config/intel.yaml</div>
            <textarea
              value={yaml}
              onChange={(e) => setYaml(e.target.value)}
              className="h-[600px] w-full resize-none bg-transparent p-4 font-mono text-sm text-zinc-100 outline-none"
              spellCheck={false}
            />
          </div>
        </div>
      )}

      {/* Industries Tab */}
      {tab === "industries" && (
        <div className="space-y-4">
          {editingIndustry || creatingIndustry ? (
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
              <h2 className="mb-4 text-lg font-semibold">{editingIndustry ? "编辑行业" : "新建行业"}</h2>
              <IndustryForm
                initial={editingIndustry ?? undefined}
                onSave={handleSaveIndustry}
                onCancel={() => { setEditingIndustry(null); setCreatingIndustry(false); }}
              />
            </div>
          ) : (
            <>
              <div className="flex justify-end">
                <button
                  onClick={() => setCreatingIndustry(true)}
                  className="flex items-center gap-1 rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-amber-400"
                >
                  <Plus className="h-4 w-4" /> 添加行业
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {industries.map((ind) => (
                  <div key={ind.slug} className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{ind.icon || "📊"}</span>
                        <div>
                          <div className="font-medium">{ind.name}</div>
                          <div className="text-xs text-zinc-500">{ind.slug}</div>
                        </div>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${ind.enabled ? "bg-green-500/10 text-green-400" : "bg-zinc-800 text-zinc-500"}`}>
                        {ind.enabled ? "启用" : "禁用"}
                      </span>
                    </div>
                    <div className="mt-3 flex gap-4 text-xs text-zinc-400">
                      <span>查询: {ind.queries.length}</span>
                      <span>数据源: {ind.sources.length}</span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={() => setEditingIndustry(ind)}
                        className="flex items-center gap-1 rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
                      >
                        <Pencil className="h-3 w-3" /> 编辑
                      </button>
                      <button
                        onClick={() => handleDeleteIndustry(ind.slug)}
                        className="flex items-center gap-1 rounded border border-red-500/20 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3 w-3" /> 删除
                      </button>
                    </div>
                  </div>
                ))}
                {industries.length === 0 && (
                  <div className="col-span-full rounded-lg border border-dashed border-zinc-700 p-12 text-center text-zinc-500">
                    还没有行业配置，点击"添加行业"开始
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
