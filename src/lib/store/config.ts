import "server-only";

import { readFileSync, existsSync } from "fs";
import { join } from "path";
import YAML from "yaml";

export type SignalType = "red" | "green" | "blue" | "yellow";

export interface SignalRule {
  label: string;
  emoji: string;
  keywords: string[];
}

export interface QueryConfig {
  name: string;
  keywords: string[];
}

export interface PushConfig {
  feishu: { enabled: boolean; webhook: string };
  dingtalk: { enabled: boolean; webhook: string };
}

export interface ScheduleConfig {
  crawl: string;
  analyze: string;
  report: string;
}

export interface ModelConfig {
  provider: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
}

export interface IntelConfig {
  queries?: QueryConfig[];
  signals: Record<SignalType, SignalRule>;
  push: PushConfig;
  schedule: ScheduleConfig;
  model: ModelConfig;
  serpApiKey?: string;
}

const CONFIG_PATH = join(process.cwd(), "config", "intel.yaml");

let _cache: IntelConfig | null = null;
let _cacheTime = 0;
const CACHE_TTL = 5000;

export function loadConfig(): IntelConfig {
  const now = Date.now();
  if (_cache && now - _cacheTime < CACHE_TTL) return _cache;

  if (!existsSync(CONFIG_PATH)) {
    throw new Error("config/intel.yaml not found");
  }

  const raw = readFileSync(CONFIG_PATH, "utf-8");
  const parsed = YAML.parse(raw);

  const config: IntelConfig = {
    queries: parsed.queries ?? [],
    signals: {
      red: { label: "竞对动态", emoji: "🔴", keywords: [], ...parsed.signals?.red },
      green: { label: "机会", emoji: "🟢", keywords: [], ...parsed.signals?.green },
      blue: { label: "政策", emoji: "🔵", keywords: [], ...parsed.signals?.blue },
      yellow: { label: "趋势", emoji: "🟡", keywords: [], ...parsed.signals?.yellow },
    },
    push: {
      feishu: { enabled: false, webhook: "", ...parsed.push?.feishu },
      dingtalk: { enabled: false, webhook: "", ...parsed.push?.dingtalk },
    },
    schedule: {
      crawl: "0 8 * * 1-5",
      analyze: "30 8 * * 1-5",
      report: "0 9 * * 1-5",
      ...parsed.schedule,
    },
    model: {
      provider: "openai-compatible",
      baseUrl: "",
      apiKey: "",
      modelId: "gpt-4o-mini",
      ...parsed.model,
      apiKey:
        parsed.model?.apiKey ||
        process.env.MODEL_API_KEY ||
        process.env.OPENAI_API_KEY ||
        "",
    },
    serpApiKey: parsed.serpApiKey || process.env.SERPAPI_KEY || "",
  };

  _cache = config;
  _cacheTime = now;
  return config;
}

export function invalidateConfigCache() {
  _cache = null;
}
