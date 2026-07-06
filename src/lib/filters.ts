export interface ContentFilterPools {
  include: string[];
  exclude: string[];
}

export function parseFilterPool(text: string): string[] {
  return [...new Set(text.split(/[\n,，;；|]/).map((s) => s.trim()).filter(Boolean))];
}

export function poolsToText(pool: string[]): string {
  return pool.join("\n");
}

/** 正向池留空=不过滤；有词时须匹配任一。反向池匹配任一则排除。 */
export function matchesContentFilters(text: string, pools: ContentFilterPools): boolean {
  const haystack = text.toLowerCase();
  if (pools.include.length > 0) {
    const hit = pools.include.some((kw) => haystack.includes(kw.toLowerCase()));
    if (!hit) return false;
  }
  if (pools.exclude.some((kw) => haystack.includes(kw.toLowerCase()))) return false;
  return true;
}

export function filterByPools<T>(
  items: T[],
  pools: ContentFilterPools,
  getText: (item: T) => string,
): { kept: T[]; removed: number } {
  if (pools.include.length === 0 && pools.exclude.length === 0) {
    return { kept: items, removed: 0 };
  }
  const kept = items.filter((item) => matchesContentFilters(getText(item), pools));
  return { kept, removed: items.length - kept.length };
}

export function boardHasContent(board: { items: unknown[]; error?: string }): boolean {
  return board.items.length > 0 && !board.error;
}

/** 标题像 URL 路径而非正文标题 */
export function isPathLikeTitle(title: string): boolean {
  const t = title.trim();
  if (!t) return true;
  if (/^\/[\w./-]+(\.htm[a-z]?|\.shtml)?$/i.test(t)) return true;
  if (/\.(htm|html|shtml)(\?.*)?$/i.test(t) && !/[\u4e00-\u9fff]/.test(t)) return true;
  return false;
}
