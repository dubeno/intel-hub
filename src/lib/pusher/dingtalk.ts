import "server-only";

export async function pushToDingTalk(webhook: string, title: string, text: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const body = {
      msgtype: "markdown",
      markdown: {
        title,
        text: `### ${title}\n\n${text}`,
      },
    };

    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await res.json() as { errcode?: number; errmsg?: string };
    if (data.errcode !== 0) {
      return { ok: false, error: data.errmsg ?? "钉钉推送失败" };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
