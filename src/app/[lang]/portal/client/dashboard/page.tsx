import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ArrowRight, FolderKanban } from "lucide-react";
import PortalShell from "@/frontend/components/portal/PortalShell";
import SignOutButton from "@/frontend/components/portal/SignOutButton";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

type CompanyLogoRow = { id: string; logo_url: string | null };

async function getCompanyLogoUrls(
  supabase: Awaited<ReturnType<typeof createClient>>,
  companies: readonly CompanyLogoRow[],
): Promise<Map<string, string | null>> {
  const entries = await Promise.all(companies.map(async (company) => {
    const path = company.logo_url;
    if (!path) return [company.id, null] as const;
    const parts = path.split("/");
    if (parts.length !== 2 || parts[0] !== company.id ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/.test(parts[1])) {
      return [company.id, null] as const;
    }
    try {
      const result = await supabase.storage.from("ds-company-logos").createSignedUrl(path, 300);
      return [company.id, result.error ? null : result.data?.signedUrl ?? null] as const;
    } catch {
      return [company.id, null] as const;
    }
  }));
  return new Map(entries);
}

export const instant = false;
type Props = { params: Promise<{lang:string}>; searchParams: Promise<{select?:string|string[]}> };
const labels: Record<string,[string,string]> = {lead:["Prospecto","Lead"],pending:["Pendiente","Pending"],active:["Activo","Active"],on_hold:["En pausa","On hold"],completed:["Completado","Completed"],cancelled:["Cancelado","Cancelled"]};
export default function ClientDashboard(props:Props) {
  return <Suspense fallback={<div className="min-h-dvh bg-[#F3F5F7] dark:bg-[#0B1018]"/>}><Dashboard {...props}/></Suspense>;
}
async function Dashboard({params,searchParams}:Props) {
  await connection();
  const {lang} = await params;
  if (!isLocale(lang)) redirect("/en/portal/login");
  const es = lang === "es";
  const supabase = await createClient();
  const {data:{user},error} = await supabase.auth.getUser();
  if (error || !user) redirect(`/${lang}/portal/login`);
  const [verified,role] = await Promise.all([supabase.rpc("ds_is_verified_user"),supabase.rpc("ds_current_role")]);
  if (!verified.error && verified.data === true && !role.error && role.data === "admin") redirect(`/${lang}/portal/admin/dashboard`);
  if (verified.error || verified.data !== true || role.error || role.data !== "client") return <main className="flex min-h-dvh items-center justify-center p-6"><div className="w-full max-w-sm rounded-2xl border p-6"><h1 className="text-xl font-bold">{es ? "Acceso no disponible" : "Access unavailable"}</h1><SignOutButton lang={lang}/></div></main>;
  const [profile,projectsResult] = await Promise.all([
    supabase.from("profiles").select("id, full_name").eq("id",user.id).single(),
    supabase.from("projects").select("id, name, description, status, service_type, currency, company_id, created_at").order("created_at",{ascending:false}),
  ]);
  const projects = projectsResult.data ?? [];
  const query = await searchParams;
  if (!projectsResult.error && !profile.error && projects.length === 1 && query.select !== "1") redirect(`/${lang}/portal/projects/${projects[0].id}`);
  const companyIds = [...new Set(projects.map(project => project.company_id))];
  const companiesResult = !projectsResult.error && !profile.error && companyIds.length > 0
    ? await supabase.from("companies").select("id, name, logo_url").in("id", companyIds)
    : null;
  const companies = companiesResult?.data ?? [];
  const companyNames = new Map(companies.map(company => [company.id, company.name]));
  const companyLogoUrls = await getCompanyLogoUrls(supabase, companies);
  const name = profile.data?.full_name || user.email || "Client";
  const firstName = name.trim().split(/\s+/)[0];
  return <PortalShell lang={lang} name={name} role="client" showNotifications={true}>
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:px-8 sm:py-10">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600">D/S Studio · {es ? "Tus proyectos" : "Your projects"}</p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{es ? `¡Qué gusto verte de nuevo, ${firstName}!` : `Great to see you again, ${firstName}!`}</h1>
      <p className="mt-3 text-slate-500 dark:text-slate-400">{es ? "Consulta tus proyectos desde un solo lugar." : "View your projects from one place."}</p>
      <section id="projects" className="mt-8 scroll-mt-20">
        {projectsResult.error || profile.error ? <p role="alert" className="rounded-xl border border-red-200 p-5 text-red-600">{es ? "No pudimos cargar tus datos. Intenta nuevamente." : "Unable to load your data. Please try again."}</p> : projects.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-white/10 dark:bg-[#151E2B]"><FolderKanban className="mx-auto mb-4 text-blue-600" size={32}/><h2 className="font-semibold">{es ? "Aún no tienes proyectos asignados" : "No projects assigned yet"}</h2></div> : <>
          <p className="mb-4 text-sm text-slate-500">{projects.length} {es ? (projects.length === 1 ? "proyecto disponible" : "proyectos disponibles") : (projects.length === 1 ? "available project" : "available projects")}</p>
          <div className="grid gap-5 xl:grid-cols-2">{projects.map(project => {
            const companyName = companyNames.get(project.company_id) ?? (es ? "Empresa" : "Company");
            return <Link key={project.id} href={`/${lang}/portal/projects/${project.id}`} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-400 sm:p-7 dark:border-white/10 dark:bg-[#151E2B]">
              <div className="flex items-start justify-between gap-3"><span className="flex h-14 w-14 text-xl shrink-0 items-center justify-center overflow-hidden rounded-xl bg-blue-50 font-semibold text-blue-600 dark:bg-blue-500/15">
                                {companyLogoUrls.get(project.company_id) ? (
                                  <img src={companyLogoUrls.get(project.company_id)!} alt={companyName} className="block h-full w-full object-contain bg-white p-1" />
                                ) : (
                                  companyName.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join("").toUpperCase()
                                )}
                              </span><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{labels[project.status]?.[es?0:1] ?? project.status}</span></div>
              <h2 className="mt-5 flex min-w-0 items-baseline gap-2 text-xl font-bold" title={`${companyName} · ${project.currency}`}><span className="min-w-0 truncate">{companyName}</span><span className="shrink-0">· {project.currency}</span></h2><p className="mt-2 break-words text-sm text-blue-600">{project.service_type}</p><p className="mt-3 break-words text-sm font-semibold">{project.name}</p><p className="mt-2 break-words text-sm text-slate-500 dark:text-slate-400">{project.description}</p>
              <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm dark:border-white/10"><div><p className="text-slate-500">{es?"Creado el":"Created on"}</p><p className="font-semibold">{new Intl.DateTimeFormat(es?"es-CO":"en-CA",{dateStyle:"medium",timeZone:"America/Edmonton"}).format(new Date(project.created_at))}</p></div><div><p className="text-slate-500">{es?"Moneda":"Currency"}</p><p className="font-semibold">{project.currency}</p></div></div>
              <span className="mt-5 flex items-center justify-end gap-2 text-sm font-semibold text-blue-600">{es?"Abrir proyecto":"Open project"}<ArrowRight size={16}/></span>
            </Link>;
          })}</div></>}
      </section>
    </div>
  </PortalShell>;
}
