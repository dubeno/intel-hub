import { NextResponse } from "next/server";
import {
  fetchAllHotBoards,
  fetchHotBoard,
  getHotBoardIds,
} from "@/lib/hotboards/fetchers";
import {
  invalidateHotBoardsCache,
  listCatalogIds,
  loadHotBoardsConfig,
  resolveSourceMeta,
  NEWSNOW_SOURCE_NAMES,
} from "@/lib/hotboards/config";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const catalog = searchParams.get("catalog");
    const limit = Math.min(Number(searchParams.get("limit") ?? 15), 30);

    if (catalog === "1" || catalog === "true") {
      const config = loadHotBoardsConfig();
      const catalogIds = listCatalogIds();
      const catalogEntries = catalogIds.map((id) => ({
        id,
        ...(NEWSNOW_SOURCE_NAMES[id] ?? { name: id, subtitle: "热榜" }),
      }));
      return NextResponse.json({
        ok: true,
        enabled: config.sources.map((s) => ({ ...s, ...resolveSourceMeta(s) })),
        catalog: catalogEntries,
        newsnowBaseUrl: config.newsnowBaseUrl,
      });
    }

    if (id) {
      const board = await fetchHotBoard(id, limit);
      return NextResponse.json({ ok: true, board });
    }

    const boards = await fetchAllHotBoards(limit);
    return NextResponse.json({ ok: true, boards, ids: getHotBoardIds() });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}