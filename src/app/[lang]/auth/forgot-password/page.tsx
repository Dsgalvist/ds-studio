import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { isLocale } from "@/shared/i18n/config";
import RecoveryForm from "./RecoveryForm";

export const instant = false;
type Props = { params: Promise<{ lang: string }> };

async function Content({ params }: Props) {
  await connection();
  const { lang } = await params;
  if (!isLocale(lang)) redirect("/en/auth/forgot-password");
  const es = lang === "es";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0b1018] p-5 text-white">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-[#141c26] p-7 shadow-xl">
        <p className="mb-6 text-sm font-bold tracking-[.25em] text-blue-300">D/S STUDIO</p>
        <h1 className="mb-3 text-2xl font-semibold">{es ? "Recupera tu contraseña" : "Recover your password"}</h1>
        <p className="mb-6 text-sm text-slate-400">{es ? "Introduce el correo asociado a tu cuenta para solicitar un enlace de recuperación." : "Enter the email associated with your account to request a recovery link."}</p>
        <RecoveryForm lang={lang} />
        <Link href={`/${lang}/portal/login`} className="mt-6 block text-center text-sm text-blue-300 hover:text-blue-100">{es ? "Volver al inicio de sesión" : "Back to sign in"}</Link>
      </section>
    </main>
  );
}

export default function Page(props: Props) {
  return <Suspense fallback={<main className="min-h-dvh bg-[#0b1018]" />}><Content {...props} /></Suspense>;
}
