import "server-only";

import type { SignalType, SignalRule } from "../store/config";
import { loadConfig } from "../store/config";

export function classifySignal(title: string, snippet: string): SignalType {
  const config = loadConfig();
  const text = `${title} ${snippet}`.toLowerCase();

  // Check in priority order: red > blue > green > yellow (default)
  const order: SignalType[] = ["red", "blue", "green"];
  for (const type of order) {
    const rule: SignalRule = config.signals[type];
    if (rule.keywords.some((kw) => text.includes(kw.toLowerCase()))) {
      return type;
    }
  }
  return "yellow";
}

export function getSignalLabel(signal: SignalType): string {
  const config = loadConfig();
  const rule = config.signals[signal];
  return `${rule.emoji} ${rule.label}`;
}
