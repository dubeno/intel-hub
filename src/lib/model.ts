import "server-only";

import { getModel } from "@mariozechner/pi-ai";
import type { Model } from "@mariozechner/pi-ai";
import { loadConfig } from "./store/config";

export function buildModel(): Model<any> {
  const config = loadConfig();
  const { provider, baseUrl, modelId } = config.model;

  if (provider === "openai-compatible" && baseUrl) {
    return {
      id: modelId,
      name: modelId,
      api: "openai-completions",
      provider: "custom-openai-compatible",
      baseUrl: baseUrl.replace(/\/$/, ""),
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 200_000,
      maxTokens: 8192,
    };
  }

  if (provider === "openai") return getModel("openai", modelId as never);
  if (provider === "anthropic") return getModel("anthropic", modelId as never);
  throw new Error(`不支持的 provider: ${provider}`);
}
