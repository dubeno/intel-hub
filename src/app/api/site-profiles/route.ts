import { NextResponse } from "next/server";
import { deleteSiteProfile, listSiteProfiles } from "@/lib/store/site-profiles";

export async function GET() {
  try {
    const profiles = listSiteProfiles();
    return NextResponse.json({ ok: true, profiles });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const domain = searchParams.get("domain");
    if (!domain) {
      return NextResponse.json({ ok: false, error: "需要 domain 参数" }, { status: 400 });
    }
    const removed = deleteSiteProfile(domain);
    return NextResponse.json({ ok: removed });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
