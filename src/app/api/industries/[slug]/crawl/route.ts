import { NextResponse } from "next/server";
import { getIndustry } from "@/lib/store/industries";
import { crawlIndustrySources } from "@/lib/crawlers";
import { filterCrawlItems } from "@/lib/crawlers/filter-items";
import { ingestAlerts } from "@/lib/store/alerts";
import { classifySignal } from "@/lib/analyzer/signals";
import { loadConfig } from "@/lib/store/config";
import { loadContentFilters } from "@/lib/store/content-filters";

export async function POST(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const industry = getIndustry(slug);
    if (!industry) {
      return NextResponse.json({ ok: false, error: "行业不存在" }, { status: 404 });
    }

    const config = loadConfig();
    const result = await crawlIndustrySources(industry, {
      serpApiKey: config.serpApiKey,
      limitPerSource: 10,
    });

    const filters = loadContentFilters();
    const { items: filteredItems, removed } = filterCrawlItems(result.items, filters);

    const classified = filteredItems.map((item) => ({
      title: item.title,
      url: item.url,
      snippet: item.text,
      source: item.source,
      signal: classifySignal(item.title, item.text),
      industry: industry.slug,
      premium: item.premium,
    }));

    const { ingested, skipped } = ingestAlerts(classified);

    return NextResponse.json({
      ok: true,
      ingested,
      skipped,
      filtered: removed,
      total: result.items.length,
      errors: result.errors,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
