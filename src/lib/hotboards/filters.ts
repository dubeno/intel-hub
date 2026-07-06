export interface HotBoardFilterPools {
  include: string[];
  exclude: string[];
}

const STORAGE_KEY = "intel-hub:hotboard-filters";

export function parseFilterPool(text: string): string[] {
  return [...new Set(text.split(/[\n,，;；|]/).map((s) => s.trim()).filter(Boolean))];
}

export function poolsToText(pool: string[]): string {
  return pool.join("\n");
}

export function loadFilterPools(): HotBoardFilterPools {
  if (typeof window === "undefined") return { include: [], exclude: [] };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { include: [], exclude: [] };
    const parsed = JSON.parse(raw) as Partial<HotBoardFilterPools>;
    return {
      include: Array.isArray(parsed.include) ? parsed.include.filter(Boolean) : [],
      exclude: Array.isArray(parsed.exclude) ? parsed.exclude.filter(Boolean) : [],
    };
  } catch {
    return { include: [], exclude: [] };
  }
}

export function saveFilterPools(pools: HotBoardFilterPools): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pools));
}

export function applyItemFilters<T extends { title: string }>(
  items: T[],
  pools: HotBoardFilterPools,
): T[] {
  let result = items;
  if (pools.include.length > 0) {
    result = result.filter((item) => pools.include.some((kw) => item.title.includes(kw)));
  }
  if (pools.exclude.length > 0) {
    result = result.filter((item) => !pools.exclude.some((kw) => item.title.includes(kw)));
  }
  return result;
}

export function boardHasContent(board: { items: unknown[]; error?: string }): boolean {
  return board.items.length > 0 && !board.error;
}
