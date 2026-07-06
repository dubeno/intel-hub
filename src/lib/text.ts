/** 把含原始 HTML 的内容清洗成可阅读的纯文本 */
export function stripHtml(input: string | undefined | null, maxLen = 600): string {
  if (!input) return "";
  const text = String(input)
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : " ";
    });
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLen) return collapsed;
  return collapsed.slice(0, maxLen).replace(/[\s,.;:!?，。；：！？、]+$/u, "") + "…";
}

/** 从字符串中提取第一条 a 标签的 href（用于正文里夹带的链接） */
export function firstHref(input: string | undefined | null): string | undefined {
  if (!input) return undefined;
  const m = String(input).match(/<a\b[^>]*href=["']([^"']+)["']/i);
  return m ? m[1] : undefined;
}
