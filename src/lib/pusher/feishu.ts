import "server-only";

interface FeishuCard {
  msg_type: "interactive";
  card: {
    header: { title: { tag: "plain_text"; content: string }; template: string };
    elements: Array<{ tag: string; text?: { tag: "plain_text"; content: string }; content?: string }>;
  };
}

export async function pushToFeishu(webhook: string, title: string, content: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const card: FeishuCard = {
      msg_type: "interactive",
      card: {
        header: { title: { tag: "plain_text", content: title }, template: "blue" },
        elements: [
          { tag: "markdown", content },
        ],
      },
    };

    const res = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(card),
    });

    const data = await res.json() as { code?: number; msg?: string };
    if (data.code !== 0) {
      return { ok: false, error: data.msg ?? "飞书推送失败" };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
