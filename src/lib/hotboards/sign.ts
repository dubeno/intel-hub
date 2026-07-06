import "server-only";

import crypto from "crypto";

export function clsSign(params: string): string {
  const sha1 = crypto.createHash("sha1").update(params).digest("hex");
  return crypto.createHash("md5").update(sha1).digest("hex");
}
