import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";
import ThemeToggle from "@/frontend/components/portal/ThemeToggle";
import { logout } from "@/backend/auth/actions";

export const instant = false;
type Props = { params: Promise<{ lang: string }> };
type Project = {
  id: string; name: string; description: string | null; status: string;
  starts_on: string | null; due_on: string | null; currency: string | null;
  estimated_budget: number | string | null; client_id: string | null;
};

function dateLabel(value: string | null, lang: string) {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(lang === "es" ? "es-CO" : "en-CA", { day: "numeric", month: "short", year: "numeric" }).format(date);
}
function moneyLabel(value: number | string | null, currency: string | null, lang: string) {
  if (value === null || !currency || !Number.isFinite(Number(value))) return "—";
  try { return new Intl.NumberFormat(lang === "es" ? "es-CO" : "en-CA", { style: "currency", currency }).format(Number(value)); }
  catch { return `${currency} ${value}`; }
}
function statusLabel(status: string, es: boolean) {
  const labels: Record<string, [string, string]> = {
    active: ["Activo", "Active"], pending: ["Pendiente", "Pending"],
    completed: ["Completado", "Completed"], on_hold: ["En pausa", "On hold"],
    cancelled: ["Cancelado", "Cancelled"], lead: ["Prospecto", "Lead"],
  };
  return labels[status]?.[es ? 0 : 1] ?? status;
}

export default async function ClientDashboard({ params }: Props) {
  await connection();
  const { lang } = await params;
  if (!isLocale(lang)) redirect("/en/portal/login");
  const es = lang === "es";
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect(`/${lang}/portal/login`);
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role, full_name").eq("id", user.id).single();
  if (profileError || !profile) redirect(`/${lang}/portal/pending`);
  if (profile.role === "admin") redirect(`/${lang}/portal/admin/dashboard`);
  if (profile.role !== "client") redirect(`/${lang}/portal/pending`);
  if (!user.email_confirmed_at) redirect(`/${lang}/portal/pending`);

  const { error: claimError } = await supabase.rpc("claim_my_project_invitations");
  if (claimError) console.error("Client invitation claim failed:", claimError.message);
  const { data: access, error: accessError } = await supabase.from("client_project_access").select("project_id").eq("user_id", user.id);
  if (accessError) {
    console.error("Client project access failed:", accessError.message);
    redirect(`/${lang}/portal/pending`);
  }
  const ids = [...new Set((access ?? []).map((item) => item.project_id))];
  if (!ids.length) redirect(`/${lang}/portal/pending`);
  const { data, error: projectsError } = await supabase.from("projects")
    .select("id, name, description, status, starts_on, due_on, currency, estimated_budget, client_id")
    .in("id", ids).order("created_at", { ascending: false });
  if (projectsError) {
    console.error("Client projects query failed:", projectsError.message);
    throw new Error("Unable to load authorized client projects");
  }
  const projects = (data ?? []) as Project[];
  if (projects.length === 1) redirect(`/${lang}/portal/projects/${projects[0].id}`);
  if (!projects.length) redirect(`/${lang}/portal/pending`);
  const firstName = profile.full_name?.trim().split(/\s+/)[0] || "";

  return (
    <main className="min-h-dvh bg-[#F3F5F7] text-[#171B24] dark:bg-[#0B1018] dark:text-[#F4F7FB]">
      <header className="border-b border-slate-200 bg-white dark:border-white/10 dark:bg-[#151E2B]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-blue-600 px-4 py-3 font-bold tracking-wider text-white">D/S STUDIO</span>
            <span className="text-sm text-slate-500 dark:text-slate-400">{es ? "Portal del cliente" : "Client portal"}</span>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle lang={lang} />
            <form action={logout}><input type="hidden" name="locale" value={lang} />
              <button type="submit" className="rounded-xl border border-slate-200 px-4 py-2 text-sm dark:border-white/15">{es ? "Cerrar sesión" : "Sign out"}</button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600">D/S Studio · {es ? "Tus proyectos" : "Your projects"}</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {es ? `¡Qué gusto verte de nuevo${firstName ? `, ${firstName}` : ""}!` : `Great to see you again${firstName ? `, ${firstName}` : ""}!`}
        </h1>
        <p className="mt-3 text-slate-500 dark:text-slate-400">{es ? "¿Qué proyecto te gustaría ver?" : "Which project would you like to view?"}</p>
        <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">{projects.length} {es ? "proyectos disponibles" : "available projects"}</p>
        <section className="mt-8 grid gap-6 lg:grid-cols-2" aria-label={es ? "Seleccionar proyecto" : "Select project"}>
          {projects.map((project) => (
            <Link key={project.id} href={`/${lang}/portal/projects/${project.id}`}
              className="group flex min-h-[360px] flex-col rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:border-blue-400 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-white/10 dark:bg-[#151E2B]">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-2xl font-bold text-blue-600 dark:bg-blue-500/15" aria-hidden="true">{project.name.slice(0, 2).toUpperCase()}</div>
                <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{statusLabel(project.status, es)}</span>
              </div>
              <h2 className="mt-6 text-2xl font-bold tracking-tight group-hover:text-blue-600">{project.name}</h2>
              <p className="mt-3 line-clamp-3 min-h-12 text-sm leading-6 text-slate-500 dark:text-slate-400">{project.description || (es ? "Proyecto gestionado por D/S Studio" : "Project managed by D/S Studio")}</p>
              <div className="mt-auto grid grid-cols-2 gap-4 border-t border-slate-100 pt-6 dark:border-white/10">
                <div><p className="text-xs text-slate-500">{es ? "Inicio" : "Start"}</p><p className="mt-1 text-sm font-semibold">{dateLabel(project.starts_on, lang)}</p></div>
                <div><p className="text-xs text-slate-500">{es ? "Entrega" : "Due"}</p><p className="mt-1 text-sm font-semibold">{dateLabel(project.due_on, lang)}</p></div>
                <div><p className="text-xs text-slate-500">{es ? "Presupuesto estimado" : "Estimated budget"}</p><p className="mt-1 text-lg font-bold">{moneyLabel(project.estimated_budget, project.currency, lang)}</p></div>
                <div className="flex items-end justify-end text-sm font-semibold text-blue-600">{es ? "Abrir proyecto →" : "Open project →"}</div>
              </div>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}