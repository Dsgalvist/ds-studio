import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const grantCookie = "ds-password-grant";
export const grantLifetime = 600;

function signature(value: string) {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Missing server secret");
  return createHmac("sha256", secret)
    .update(`ds-password-grant:${value}`)
    .digest("hex");
}

export function issuePasswordGrant(userId: string, sessionId: string) {
  const value = `${userId}.${sessionId}.${Math.floor(Date.now() / 1000) + grantLifetime}`;
  return `${value}.${signature(value)}`;
}

export function validPasswordGrant(
  grant: string | undefined,
  userId: string,
  sessionId: string,
) {
  if (!grant) return false;
  const [id, session, expires, mac, ...extra] = grant.split(".");
  if (
    extra.length ||
    id !== userId ||
    session !== sessionId ||
    !/^\d+$/.test(expires ?? "") ||
    Number(expires) <= Date.now() / 1000 ||
    !/^[a-f0-9]{64}$/.test(mac ?? "")
  )
    return false;
  return timingSafeEqual(
    Buffer.from(mac, "hex"),
    Buffer.from(signature(`${id}.${session}.${expires}`), "hex"),
  );
}
