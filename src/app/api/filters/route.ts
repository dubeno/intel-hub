import { NextResponse } from "next/server";
import { loadContentFilters, saveContentFilters } from "@/lib/store/content-filters";
import type { ContentFilterPools } from "@/lib/filters";

export async function GET() {
  try {
    const filters = loadContentFilters();
    return NextResponse.json({ ok: true, filters });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as Partial<ContentFilterPools>;
    const filters: ContentFilterPools = {
      include: Array.isArray(body.include) ? body.include.filter(Boolean) : [],
      exclude: Array.isArray(body.exclude) ? body.exclude.filter(Boolean) : [],
    };
    saveContentFilters(filters);
    return NextResponse.json({ ok: true, filters });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
