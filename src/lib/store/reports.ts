import "server-only";

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { randomUUID } from "crypto";

export interface ReportAlert {
  title: string;
  url: string;
  snippet: string;
  source: string;
  signal: string;
  importance?: number;
  tags?: string[];
  insight?: string;
  analysis?: string;
}

/** LLM-generated insight section */
export interface InsightSection {
  title: string;   // e.g. "今日要点", "趋势信号", "行业盲点", "行动建议"
  items: string[];  // synthesized insight points
}

export interface Report {
  id: string;
  title: string;
  /** LLM-generated narrative summary (plain text, for push) */
  summary: string;
  /** Structured insight sections from LLM */
  sections: InsightSection[];
  /** Raw alert data for drill-down */
  alerts: ReportAlert[];
  alertCount: number;
  signalBreakdown: Record<string, number>;
  createdAt: string;
  pushed: { feishu: boolean; dingtalk: boolean };
}

const DATA_DIR = join(process.cwd(), "data");
const REPORTS_FILE = join(DATA_DIR, "reports.json");

function ensureDir() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function load(): Report[] {
  ensureDir();
  if (!existsSync(REPORTS_FILE)) return [];
  try {
    return JSON.parse(readFileSync(REPORTS_FILE, "utf-8")) as Report[];
  } catch {
    return [];
  }
}

function save(reports: Report[]) {
  ensureDir();
  writeFileSync(REPORTS_FILE, JSON.stringify(reports, null, 2), "utf-8");
}

export function listReports(limit?: number): Report[] {
  const reports = load();
  reports.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return limit ? reports.slice(0, limit) : reports;
}

export function getReport(id: string): Report | null {
  return load().find((r) => r.id === id) ?? null;
}

export function saveReport(report: Omit<Report, "id" | "createdAt">): Report {
  const full: Report = {
    ...report,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
  };
  const reports = load();
  reports.unshift(full);
  save(reports);
  return full;
}

export function updateReportPush(id: string, channel: "feishu" | "dingtalk", ok: boolean): void {
  const reports = load();
  const r = reports.find((x) => x.id === id);
  if (r) {
    r.pushed[channel] = ok;
    save(reports);
  }
}
