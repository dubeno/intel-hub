import { NextResponse } from "next/server";
import { listIndustries, saveIndustry } from "@/lib/store/industries";
import type { IndustryConfig } from "@/lib/store/industry";

export async function GET() {
  try {
    const industries = listIndustries();
    return NextResponse.json({ ok: true, industries });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<IndustryConfig>;
    if (!body.slug || !body.name) {
      return NextResponse.json({ ok: false, error: "slug 和 name 必填" }, { status: 400 });
    }

    const config: IndustryConfig = {
      slug: body.slug,
      name: body.name,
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
