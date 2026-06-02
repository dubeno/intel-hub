import { NextResponse } from "next/server";
import { removeSubscription } from "@/lib/store/zhihu-subscriptions";

export async function DELETE(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ok = removeSubscription(slug);
  return NextResponse.json({ ok });
}
