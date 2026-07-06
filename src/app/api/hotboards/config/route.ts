import { NextResponse } from "next/server";
import { existsSync, writeFileSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import {
  listCatalogIds,
  loadHotBoardsConfig,
  resolveSourceMeta,
  type HotBoardProvider,
  type HotBoardSourceConfig,
} from "@/lib/hotboards/config";
import { getConfigDir } from "@/lib/paths";

const CONFIG_PATH = join(getConfigDir(), "hotboards.yaml");

interface RequestBody {
  newsnowBaseUrl?: string;
  enabledIds?: string[];
  sources?: HotBoardSourceConfig[];
}

function isValidProvider(p: unknown): p is HotBoardProvider {
  return p === "newsnow" || p === "self";
}

function normalizeSources(body: RequestBody): HotBoardSourceConfig[] {
  if (Array.isArray(body.sources) && body.sources.length > 0) {
    return body.sources
      .filter((s) => s && typeof s.id === "string" && s.id.trim())
      .map((s) => {
        const provider: HotBoardProvider = isValidProvider(s.provider) ? s.provider : "newsnow";
        return {
          id: String(s.id).trim(),
          provider,
          name: s.name?.trim() || undefined,
          subtitle: s.subtitle?.trim() || undefined,
        };
      });
  }

  if (Array.isArray(body.enabledIds)) {
    const allowed = new Set(listCatalogIds().concat(["baidu", "bilibili", "chongbuluo", "cls"]));
    return body.enabledIds
      .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      .filter((id) => allowed.has(id))
      .map((id) => ({
        id,
        provider: (id === "baidu" || id === "bilibili" || id === "chongbuluo" || id === "cls"
          ? "self"
          : "newsnow") as HotBoardProvider,
      }));
  }

  return loadHotBoardsConfig().sources;
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as RequestBody;
    const sources = normalizeSources(body);
    const newsnowBaseUrl =
      typeof body.newsnowBaseUrl === "string" && body.newsnowBaseUrl.trim()
        ? body.newsnowBaseUrl.trim().replace(/\/$/, "")
        : loadHotBoardsConfig().newsnowBaseUrl;

    const yaml = YAML.stringify({
      newsnowBaseUrl,
      sources: sources.map((s) => ({
        id: s.id,
        provider: s.provider,
        ...(s.name ? { name: s.name } : {}),
        ...(s.subtitle ? { subtitle: s.subtitle } : {}),
      })),
    });

    writeFileSync(CONFIG_PATH, yaml, "utf-8");

    // bust cache
    const mod = await import("@/lib/hotboards/config");
    Object.assign(mod, {});

    return NextResponse.json({
      ok: true,
      sources: sources.map((s) => ({ ...s, ...resolveSourceMeta(s) })),
      newsnowBaseUrl,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}