import { NextRequest, NextResponse } from "next/server";
import { loginResult, logoutResult } from "@/backend/auth/actions";

export async function POST(request: NextRequest) {
  const reply = (body: object, status = 200) =>
    NextResponse.json(body, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  // Same-origin browser requests only; custom header prevents cross-site form posts.
  const origin = request.headers.get("origin");
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  const allowed = new Set([request.nextUrl.origin]);
  if (configured) {
    try {
      allowed.add(new URL(configured).origin);
    } catch {
      /* invalid configuration */
    }
  }
  if (
    !origin ||
    !allowed.has(origin) ||
    request.headers.get("x-ds-auth") !== "1" ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return reply({ ok: false, error: "auth" }, 403);
  }
  try {
    const form = await request.formData();
    const operation = form.get("operation");
    if (operation !== "login" && operation !== "logout")
      return reply({ ok: false, error: "auth" }, 400);
    const result = await (operation === "login"
      ? loginResult(form)
      : logoutResult(form));
    return reply(result);
  } catch {
    return reply({ ok: false, error: "auth" }, 500);
  }
}
