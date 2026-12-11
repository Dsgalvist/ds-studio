import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";
import {
  grantCookie,
  grantLifetime,
  issuePasswordGrant,
} from "@/backend/auth/password-grant";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ lang: string }> },
) {
  const { lang: requested } = await params;
  const lang = isLocale(requested) ? requested : "en";
  const base = process.env.NEXT_PUBLIC_SITE_URL;
  if (!base) return new Response("Missing site configuration", { status: 500 });
  const destination = (path: string) => new URL(`/${lang}/${path}`, base);
  const failure = () =>
    NextResponse.redirect(destination("auth/setup-password?error=link"));
  const token_hash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  if (
    !token_hash ||
    (type !== "invite" && type !== "email" && type !== "recovery")
  )
    return failure();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash, type });
  if (error || !data.user || !data.session) return failure();
  if (type === "email")
    return NextResponse.redirect(destination("portal/dashboard"));
  const claims = await supabase.auth.getClaims();
  const sessionId = claims.data?.claims.session_id;
  if (claims.error || typeof sessionId !== "string") return failure();
  const response = NextResponse.redirect(destination("auth/setup-password"));
  response.cookies.set(
    grantCookie,
    issuePasswordGrant(data.user.id, sessionId),
    {
      httpOnly: true,
      secure: new URL(base).protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: grantLifetime,
    },
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
