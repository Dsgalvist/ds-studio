import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { logout } from "@/backend/auth/actions";
import { isLocale } from "@/shared/i18n/config";
import ThemeToggle from "@/frontend/components/portal/ThemeToggle";

type Props = {
  params: Promise<{ lang: string }>;
};

export default async function PendingPage({ params }: Props) {
  await connection();
  const { lang } = await params;

  if (!isLocale(lang)) redirect("/en/portal/login");

  const es = lang === "es";
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) redirect(`/${lang}/portal/login`);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .single();

  if (!profileError && profile?.role === "admin") {
    redirect(`/${lang}/portal/dashboard`);
  }

  let accessCheckFailed = Boolean(profileError || !profile);

  if (!accessCheckFailed && profile?.role === "client" && user.email_confirmed_at) {
    const { error: claimError } = await supabase.rpc("claim_my_project_invitations");
    if (claimError) {
      console.error("Invitation claim failed:", claimError.message);
      accessCheckFailed = true;
    } else {
      const { data: access, error: accessError } = await supabase
        .from("client_project_access")
        .select("project_id")
        .eq("user_id", user.id)
        .limit(1);

      if (accessError) {
        console.error("Project access check failed:", accessError.message);
        accessCheckFailed = true;
      } else if (access?.length) {
        redirect(`/${lang}/portal/dashboard`);
      }
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F3F5F7] p-6 text-[#171B24] dark:bg-[#0B1018] dark:text-[#F4F7FB]">
      <section className="w-full max-w-lg rounded-[22px] border border-[#E4E7EB] bg-white p-7 text-center shadow-sm dark:border-white/10 dark:bg-[#151E2B] sm:p-10">
        <div className="mb-6 flex justify-end"><ThemeToggle lang={lang} /></div>
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2563EB] text-lg font-bold text-white">D/S</div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#2563EB]">D/S Studio · Portal</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          {accessCheckFailed
            ? (es ? "No pudimos verificar tu acceso" : "We couldn't verify your access")
            : (es ? "Tu espacio está en preparación" : "Your workspace is being prepared")}
        </h1>
        <p className="mt-4 text-sm leading-7 text-[#64748B] dark:text-[#A9B8CC]">
          {accessCheckFailed
            ? (es ? "Intenta nuevamente más tarde o contacta a D/S Studio." : "Please try again later or contact D/S Studio.")
            : !user.email_confirmed_at
              ? (es ? "Verifica tu correo electrónico para continuar." : "Verify your email address to continue.")
              : (es ? "Todavía no tienes proyectos asignados. Cuando D/S Studio autorice tu acceso, aparecerán en tu portal." : "You don't have assigned projects yet. Once D/S Studio authorizes access, they'll appear in your portal.")}
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href={`/${lang}/portal/pending`} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8]">
            {es ? "Comprobar acceso" : "Check access"}
          </Link>
          <form action={logout}>
            <input type="hidden" name="locale" value={lang} />
            <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#E4E7EB] px-6 py-3 text-sm font-semibold dark:border-white/20">
              {es ? "Cerrar sesión" : "Sign out"}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
