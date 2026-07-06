import type { SignalType } from "@/lib/store/config";

export interface IntelAlert {
  id: string;
  title: string;
  url: string;
  snippet: string;
  source: string;
  signal: SignalType;
  industry: string;
  premium: boolean;
  collectedAt: string;
  analyzed: boolean;
  analysis?: string;
  importance?: number;
  tags?: string[];
  insight?: string;
}

export const SIGNAL_ORDER: SignalType[] = ["red", "green", "blue", "yellow"];

export const PREVIEW_LIMIT = 5;

export const COLUMN_THEME: Record<
  SignalType,
  { label: string; emoji: string; shell: string; header: string; rank: string; rankHot: string; chip: string }
> = {
  red: {
    label: "竞对动态",
    emoji: "◎",
    shell: "bg-gradient-to-b from-violet-950/80 to-[#1a1025]",
    header: "border-violet-400/25",
    rank: "text-violet-300/40",
    rankHot: "text-fuchsia-300",
    chip: "bg-violet-500/20 text-violet-200",
  },
  green: {
    label: "机会",
    emoji: "◆",
    shell: "bg-gradient-to-b from-teal-950/80 to-[#0f1f1c]",
    header: "border-teal-400/25",
    rank: "text-teal-300/40",
    rankHot: "text-emerald-300",
    chip: "bg-teal-500/20 text-teal-100",
  },
  blue: {
    label: "政策",
    emoji: "◈",
    shell: "bg-gradient-to-b from-indigo-950/85 to-[#121528]",
    header: "border-indigo-400/25",
    rank: "text-indigo-300/40",
    rankHot: "text-sky-300",
    chip: "bg-indigo-500/20 text-indigo-100",
  },
  yellow: {
    label: "趋势",
    emoji: "◇",
    shell: "bg-gradient-to-b from-stone-900/90 to-[#1c1912]",
    header: "border-amber-400/20",
    rank: "text-amber-200/35",
    rankHot: "text-amber-300",
    chip: "bg-amber-500/15 text-amber-100",
  },
};

export function sortAlerts(alerts: IntelAlert[]): IntelAlert[] {
  return [...alerts].sort((a, b) => {
    const imp = (b.importance ?? 0) - (a.importance ?? 0);
    if (imp !== 0) return imp;
    return b.collectedAt.localeCompare(a.collectedAt);
  });
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

export function buildListHref(signal: SignalType, industry?: string): string {
  const params = new URLSearchParams({ signal });
  if (industry) params.set("industry", industry);
  return `/intelligence/list?${params.toString()}`;
}
