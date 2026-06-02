import { NextResponse } from "next/server";
import { listReports, getReport } from "@/lib/store/reports";
import { runReport } from "@/lib/scheduler";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id");

    if (id) {
      const report = getReport(id);
      if (!report) return NextResponse.json({ ok: false, error: "报告不存在" }, { status: 404 });
      return NextResponse.json({ ok: true, report });
    }

    const reports = listReports(50);
    return NextResponse.json({ ok: true, reports });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function POST() {
  try {
    await runReport();
    const reports = listReports(1);
    return NextResponse.json({ ok: true, report: reports[0] ?? null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
