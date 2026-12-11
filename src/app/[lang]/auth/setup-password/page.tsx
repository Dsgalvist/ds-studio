import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/backend/supabase/server";
import { grantCookie, validPasswordGrant } from "@/backend/auth/password-grant";
import PasswordForm from "./PasswordForm";
export const instant = false;
type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ error?: string }> };
async function Content({ params, searchParams }: Props) {
  await connection();
  const { lang: requested } = await params;
  const lang = requested === "es" ? "es" : "en";
  const es = lang === "es";
  const query = await searchParams;
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  const claims = await supabase.auth.getClaims();
  const sessionId = claims.data?.claims.session_id;
  const jar = await cookies();
  const allowed = !query.error && !error && user && !claims.error && typeof sessionId === "string" && validPasswordGrant(jar.get(grantCookie)?.value, user.id, sessionId);
  return <main className="flex min-h-dvh items-center justify-center bg-[#0b1018] p-5 text-white"><section className="w-full max-w-md rounded-3xl border border-white/10 bg-[#141c26] p-7 shadow-xl"><p className="mb-6 text-sm font-bold tracking-[.25em] text-blue-300">D/S STUDIO</p><h1 className="mb-3 text-2xl font-semibold">{es ? "Establece tu contraseña" : "Set your password"}</h1>{allowed ? <><p className="mb-6 text-sm text-slate-400">{es ? "Configura tu contraseña para acceder al portal." : "Set your password to access the portal."}</p><PasswordForm lang={lang} /></> : <p role="alert" className="text-sm text-rose-300">{es ? "El enlace no es válido o ha expirado. Solicita un nuevo enlace de acceso." : "The link is invalid or expired. Request a new access link."}</p>}{!allowed && <Link href={`/${lang}/auth/forgot-password`} className="mt-5 block text-sm text-blue-300 hover:text-blue-100">{es ? "Solicitar un nuevo enlace" : "Request a new link"}</Link>}</section></main>;
}
export default function Page(props: Props) { return <Suspense fallback={<main className="min-h-dvh bg-[#0b1018]" />}><Content {...props} /></Suspense>; }
