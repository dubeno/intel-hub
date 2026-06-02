import { NextResponse } from "next/server";
import { listAlerts } from "@/lib/store/alerts";
import { listIndustries } from "@/lib/store/industries";
import type { IntelAlert } from "@/lib/store/alerts";

export interface IndustryStats {
  slug: string;
  name: string;
  icon: string;
  enabled: boolean;
  total: number;
  premium: number;
  breakdown: Record<string, number>;
  latest: IntelAlert[];
}

export interface DashboardData {
  global: {
    total: number;
    premium: number;
    breakdown: Record<string, number>;
    industries: number;
  };
  industries: IndustryStats[];
  premiumAlerts: IntelAlert[];
}

export async function GET() {
  try {
    const industries = listIndustries();
    const allAlerts = listAlerts({ limit: 500 });

    // Global stats
    const breakdown: Record<string, number> = { red: 0, green: 0, blue: 0, yellow: 0 };
    let premiumCount = 0;
    for (const a of allAlerts) {
      breakdown[a.signal] = (breakdown[a.signal] ?? 0) + 1;
      if (a.premium) premiumCount++;
    }

    // Per-industry stats
    const industryStats: IndustryStats[] = industries.map((ind) => {
      const indAlerts = allAlerts.filter((a) => a.industry === ind.slug);
      const indBreakdown: Record<string, number> = { red: 0, green: 0, blue: 0, yellow: 0 };
      let indPremium = 0;
      for (const a of indAlerts) {
        indBreakdown[a.signal] = (indBreakdown[a.signal] ?? 0) + 1;
        if (a.premium) indPremium++;
      }
      return {
        slug: ind.slug,
        name: ind.name,
        icon: ind.icon,
        enabled: ind.enabled,
        total: indAlerts.length,
        premium: indPremium,
        breakdown: indBreakdown,
        latest: indAlerts.slice(0, 5),
      };
    });

    // Premium alerts (top 20)
    const premiumAlerts = allAlerts.filter((a) => a.premium).slice(0, 20);

    const data: DashboardData = {
      global: {
        total: allAlerts.length,
        premium: premiumCount,
        breakdown,
        industries: industries.length,
      },
      industries: industryStats,
      premiumAlerts,
    };

    return NextResponse.json({ ok: true, ...data });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
