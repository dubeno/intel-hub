import "server-only";

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { randomUUID } from "crypto";
import type { SignalType } from "./config";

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
  importance?: number;   // 1-5
  tags?: string[];       // "行业盲点" | "战略价值" | "竞争强度"
  insight?: string;      // 结构化洞察
}

const DATA_DIR = join(process.cwd(), "data");
const ALERTS_FILE = join(DATA_DIR, "alerts.json");

function ensureDir() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function load(): IntelAlert[] {
  ensureDir();
  if (!existsSync(ALERTS_FILE)) return [];
  try {
    const raw = JSON.parse(readFileSync(ALERTS_FILE, "utf-8")) as IntelAlert[];
    // Backward compat: add missing fields
    return raw.map((a) => ({
      ...a,
      industry: a.industry ?? "general",
      premium: a.premium ?? false,
    }));
  } catch {
    return [];
  }
}

function save(alerts: IntelAlert[]) {
  ensureDir();
  writeFileSync(ALERTS_FILE, JSON.stringify(alerts, null, 2), "utf-8");
}

export function listAlerts(opts?: {
  signal?: SignalType;
  analyzed?: boolean;
  industry?: string;
  premium?: boolean;
  minImportance?: number;
  tag?: string;
  limit?: number;
}): IntelAlert[] {
  let alerts = load();
  if (opts?.signal) alerts = alerts.filter((a) => a.signal === opts.signal);
  if (opts?.analyzed !== undefined) alerts = alerts.filter((a) => a.analyzed === opts.analyzed);
  if (opts?.industry) alerts = alerts.filter((a) => a.industry === opts.industry);
  if (opts?.premium !== undefined) alerts = alerts.filter((a) => a.premium === opts.premium);
  if (opts?.minImportance) alerts = alerts.filter((a) => (a.importance ?? 0) >= opts.minImportance!);
  if (opts?.tag) alerts = alerts.filter((a) => a.tags?.includes(opts.tag!));
  alerts.sort((a, b) => b.collectedAt.localeCompare(a.collectedAt));
  if (opts?.limit) alerts = alerts.slice(0, opts.limit);
  return alerts;
}

export function ingestAlerts(
  items: Array<{
    title: string;
    url: string;
    snippet: string;
    source: string;
    signal?: SignalType;
    industry: string;
    premium: boolean;
  }>,
): { ingested: number; skipped: number } {
  const existing = load();
  const existingUrls = new Set(existing.map((a) => a.url));
  let ingested = 0;
  let skipped = 0;

  for (const item of items) {
    if (existingUrls.has(item.url)) {
      skipped++;
      continue;
    }
    existing.push({
      id: randomUUID(),
      title: item.title,
      url: item.url,
      snippet: item.snippet.slice(0, 500),
      source: item.source,
      signal: item.signal ?? "yellow",
      industry: item.industry,
      premium: item.premium,
      collectedAt: new Date().toISOString(),
      analyzed: false,
    });
    ingested++;
  }

  save(existing);
  return { ingested, skipped };
}

export function updateAlertAnalysis(
  id: string,
  analysis: string,
  signal: SignalType,
  extras?: { importance?: number; tags?: string[]; insight?: string },
): boolean {
  const alerts = load();
  const alert = alerts.find((a) => a.id === id);
  if (!alert) return false;
  alert.analysis = analysis;
  alert.signal = signal;
  alert.analyzed = true;
  if (extras?.importance !== undefined) alert.importance = extras.importance;
  if (extras?.tags) alert.tags = extras.tags;
  if (extras?.insight) alert.insight = extras.insight;
  save(alerts);
  return true;
}

export function deleteAlert(id: string): boolean {
  const alerts = load();
  const idx = alerts.findIndex((a) => a.id === id);
  if (idx === -1) return false;
  alerts.splice(idx, 1);
  save(alerts);
  return true;
}

export function deleteAlertsBefore(date: string): number {
  const alerts = load();
  const before = alerts.length;
  const filtered = alerts.filter((a) => a.collectedAt >= date);
  save(filtered);
  return before - filtered.length;
}

export function trimAlerts(maxCount = 500): number {
  const alerts = load();
  if (alerts.length <= maxCount) return 0;
  alerts.sort((a, b) => b.collectedAt.localeCompare(a.collectedAt));
  const removed = alerts.length - maxCount;
  save(alerts.slice(0, maxCount));
  return removed;
}
