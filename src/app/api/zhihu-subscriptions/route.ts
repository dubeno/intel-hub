import { NextResponse } from "next/server";
import { listSubscriptions, addSubscription, removeSubscription, saveSubscriptions } from "@/lib/store/zhihu-subscriptions";

export async function GET() {
  return NextResponse.json({ ok: true, subscriptions: listSubscriptions() });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { slug?: string; name?: string };
    if (!body.slug?.trim()) {
      return NextResponse.json({ ok: false, error: "slug 必填" }, { status: 400 });
    }
    const sub = addSubscription(body.slug.trim(), body.name?.trim());
    return NextResponse.json({ ok: true, subscription: sub });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as { subscriptions: Array<{ slug: string; name: string; enabled: boolean }> };
    saveSubscriptions(body.subscriptions);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
