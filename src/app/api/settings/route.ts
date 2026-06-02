import { NextResponse } from "next/server";
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import { invalidateConfigCache } from "@/lib/store/config";
import { listToolMetas } from "@/lib/crawlers/registry";
import { getConfigDir } from "@/lib/paths";

const CONFIG_PATH = join(getConfigDir(), "intel.yaml");

export async function GET() {
  try {
    if (!existsSync(CONFIG_PATH)) {
      return NextResponse.json({ ok: false, error: "配置文件不存在" }, { status: 404 });
    }
    const raw = readFileSync(CONFIG_PATH, "utf-8");
    const toolTypes = listToolMetas();
    return NextResponse.json({ ok: true, yaml: raw, toolTypes });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json() as { yaml: string };
    // Validate YAML
    YAML.parse(body.yaml);
    writeFileSync(CONFIG_PATH, body.yaml, "utf-8");
    invalidateConfigCache();
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
