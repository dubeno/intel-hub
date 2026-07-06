import "server-only";

import { Cron } from "croner";
import { loadConfig } from "./store/config";
import { crawlIndustrySources } from "./crawlers";
import { filterCrawlItems } from "./crawlers/filter-items";
import { ingestAlerts, listAlerts } from "./store/alerts";
import { loadContentFilters } from "./store/content-filters";
import { classifySignal } from "./analyzer/signals";
import { analyzeAlerts } from "./analyzer/agent";
import { listIndustries } from "./store/industries";

function log(msg: string, ...args: unknown[]) {
  console.error(`[scheduler] ${msg}`, ...args);
}

async function runCrawl() {
  log("starting crawl...");
  try {
    const industries = listIndustries().filter((i) => i.enabled);
    if (industries.length === 0) {
      log("no enabled industries, skipping crawl");
      return;
    }

    const filters = loadContentFilters();

    for (const industry of industries) {
      log(`crawling industry: ${industry.name} (${industry.slug})`);
      try {
        const cfg = loadConfig();
        const result = await crawlIndustrySources(industry, {
          serpApiKey: cfg.serpApiKey,
          limitPerSource: 10,
        });

        const { items: filteredItems, removed } = filterCrawlItems(result.items, filters);
        if (removed > 0) log(`  ${industry.slug}: filtered out ${removed} items`);

        // Classify signals and prepare for ingestion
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
        log(`  ${industry.slug}: ${ingested} new, ${skipped} duplicates`);
        if (result.errors.length > 0) {
          log(`  ${industry.slug} errors:`, result.errors);
        }
      } catch (e) {
        log(`  ${industry.slug} crawl error:`, e);
      }
    }

    log("crawl done for all industries");
  } catch (e) {
    log("crawl error:", e);
  }
}

async function runAnalyze() {
  log("starting analysis...");
  try {
    const unanalyzed = listAlerts({ analyzed: false, limit: 50 });
    if (unanalyzed.length === 0) {
      log("no unanalyzed alerts");
      return;
    }

    const results = await analyzeAlerts(unanalyzed);
    for (const r of results) {
      if (r.alertId) {
        const { updateAlertAnalysis } = await import("./store/alerts");
        updateAlertAnalysis(r.alertId, `${r.summary}\n关键点: ${r.keyPoints.join("; ")}\n风险: ${r.risk}`, r.signal, { importance: r.importance, tags: r.tags, insight: r.insight });
      }
    }
    log(`analysis done: ${results.length} alerts analyzed`);
  } catch (e) {
    log("analysis error:", e);
  }
}

let _started = false;

export function startScheduler() {
  if (_started) return;
  _started = true;

  try {
    const config = loadConfig();
    log("starting scheduler...");

    new Cron(config.schedule.crawl, { timezone: "Asia/Shanghai" }, () => runCrawl());
    new Cron(config.schedule.analyze, { timezone: "Asia/Shanghai" }, () => runAnalyze());

    log(`scheduled: crawl=${config.schedule.crawl}, analyze=${config.schedule.analyze}`);
  } catch (e) {
    log("failed to start scheduler:", e);
  }
}
