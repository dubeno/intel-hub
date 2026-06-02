import { NextResponse } from "next/server";
import { listAlerts, deleteAlert, deleteAlertsBefore, trimAlerts } from "@/lib/store/alerts";
import type { SignalType } from "@/lib/store/config";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const signal = url.searchParams.get("signal") as SignalType | null;
    const analyzed = url.searchParams.get("analyzed");
    const industry = url.searchParams.get("industry");
    const premium = url.searchParams.get("premium");
    const minImportance = url.searchParams.get("minImportance");
    const tag = url.searchParams.get("tag");
    const limit = url.searchParams.get("limit");

    const alerts = listAlerts({
      signal: signal || undefined,
      analyzed: analyzed === "true" ? true : analyzed === "false" ? false : undefined,
      industry: industry || undefined,
      premium: premium === "true" ? true : premium === "false" ? false : undefined,
      minImportance: minImportance ? parseInt(minImportance) : undefined,
      tag: tag || undefined,
      limit: limit ? parseInt(limit) : undefined,
    });

    return NextResponse.json({ ok: true, alerts });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const body = await req.json().catch(() => ({})) as { id?: string; before?: string; trim?: number };

    if (body.id) {
      const ok = deleteAlert(body.id);
      return NextResponse.json({ ok, removed: ok ? 1 : 0 });
    }
    if (body.before) {
      const removed = deleteAlertsBefore(body.before);
      return NextResponse.json({ ok: true, removed });
    }
    if (typeof body.trim === "number") {
      const removed = trimAlerts(body.trim);
      return NextResponse.json({ ok: true, removed });
    }

    return NextResponse.json({ ok: false, error: "需要 id/before/trim 参数" }, { status: 400 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
