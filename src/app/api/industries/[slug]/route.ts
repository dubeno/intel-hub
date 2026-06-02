import { NextResponse } from "next/server";
import { getIndustry, saveIndustry, deleteIndustry } from "@/lib/store/industries";
import type { IndustryConfig } from "@/lib/store/industry";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const industry = getIndustry(slug);
    if (!industry) {
      return NextResponse.json({ ok: false, error: "行业不存在" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, industry });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const body = (await req.json()) as Partial<IndustryConfig>;

    const config: IndustryConfig = {
      slug,
      name: body.name ?? slug,
      enabled: body.enabled ?? true,
      icon: body.icon ?? "",
      queries: body.queries ?? [],
      sources: body.sources ?? [],
    };

    saveIndustry(config);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const ok = deleteIndustry(slug);
    if (!ok) {
      return NextResponse.json({ ok: false, error: "行业不存在" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
