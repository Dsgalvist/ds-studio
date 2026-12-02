import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { defaultLocale, isLocale, type Locale } from "./src/shared/i18n/config";

const COOKIE_NAME = "ds-locale";

function detectLocale(request: NextRequest): Locale {
  const saved = request.cookies.get(COOKIE_NAME)?.value;

  if (saved && isLocale(saved)) return saved;

  const languages = request.headers.get("accept-language") ?? "";

  const preferences = languages
    .split(",")
    .map((entry) => {
      const [language, quality] = entry.trim().split(";q=");

      return {
        language: language.toLowerCase(),
        quality: quality ? Number(quality) : 1,
      };
    })
    .filter(
      ({ quality }) => Number.isFinite(quality) && quality > 0 && quality <= 1,
    )
    .sort((a, b) => b.quality - a.quality);

  for (const preference of preferences) {
    const base = preference.language.split("-")[0];
    if (isLocale(base)) return base;
  }

  return defaultLocale;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const segments = pathname.split("/").filter(Boolean);
  const firstSegment = segments[0];

  if (!firstSegment || !isLocale(firstSegment)) {
    const locale = detectLocale(request);
    const url = request.nextUrl.clone();

    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;

    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({ request });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  // Actualiza y valida la sesión de Supabase.
  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: ["/((?!api|_next|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)"],
};
