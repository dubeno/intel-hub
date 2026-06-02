import { NextResponse } from "next/server";
import { crawlIndustrySources } from "@/lib/crawlers";
import { ingestAlerts } from "@/lib/store/alerts";
import { classifySignal } from "@/lib/analyzer/signals";
import { listIndustries } from "@/lib/store/industries";
import { loadConfig } from "@/lib/store/config";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({})) as { industry?: string; limitPerSource?: number };
    const limit = body.limitPerSource ?? 10;

    // If industry specified, crawl only that one; otherwise all enabled
    let industries = listIndustries().filter((i) => i.enabled);
    if (body.industry) {
      industries = industries.filter((i) => i.slug === body.industry);
    }

    let totalIngested = 0;
    let totalSkipped = 0;
    const industryCounts: Record<string, number> = {};

    for (const industry of industries) {
      const config = loadConfig();
      const result = await crawlIndustrySources(industry, {
        serpApiKey: config.serpApiKey,
        limitPerSource: limit,
      });

      const classified = result.items.map((item) => ({
        title: item.title,
        url: item.url,
        snippet: item.text,
        source: item.source,
        signal: classifySignal(item.title, item.text),
        industry: industry.slug,
        premium: item.premium,
      }));

      const { ingested, skipped } = ingestAlerts(classified);
      totalIngested += ingested;
      totalSkipped += skipped;
      industryCounts[industry.slug] = ingested;
    }

    return NextResponse.json({ ok: true, ingested: totalIngested, skipped: totalSkipped, industries: industryCounts });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
