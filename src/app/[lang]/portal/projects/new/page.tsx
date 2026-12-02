
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import PortalShell from "@/frontend/components/portal/PortalShell";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";
import NewProjectForm from "./NewProjectForm";

export const instant = false;

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ error?: string }>;
};

export default async function NewProjectPage({
  params,
  searchParams,
}: Props) {
  await connection();

  const { lang } = await params;
  const { error } = await searchParams;

  if (!isLocale(lang)) {
    redirect("/en/portal/login");
  }

  const es = lang === "es";
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect(`/${lang}/portal/login`);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    redirect(`/${lang}/portal/dashboard`);
  }

  const [adminsResult, notificationsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "admin")
      .order("full_name"),

    supabase
      .from("notifications")
      .select(
        "id, project_id, meeting_id, event_type, payload, created_at, read_at",
      )
      .eq("recipient_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const notifications = (notificationsResult.data ?? []).map((item) => ({
    ...item,
    payload: (
      item.payload &&
      typeof item.payload === "object" &&
      !Array.isArray(item.payload)
        ? item.payload
        : null
    ) as {
      project_name?: string;
      actor_name?: string;
      task_title?: string;
      assignee_name?: string | null;
      due_on?: string | null;
      status?: string;
      meeting_title?: string;
      meeting_status?: string;
      confirmed_start_at?: string | null;
      confirmed_end_at?: string | null;
      proposal_id?: string;
      action_details?: {
        proposal_type?: string;
        result?: string;
      };
    } | null,
  }));

  return (
    <PortalShell
      lang={lang}
      name={profile.full_name || user.email || "D/S Studio"}
      role="admin"
      notifications={notifications}
      showNotifications={!notificationsResult.error}
    >
      <main className="min-w-0 overflow-x-clip">
        <header className="border-b border-slate-200 bg-white px-5 py-6 dark:border-white/10 dark:bg-[#151E2B] sm:px-8">
          <Link
            href={`/${lang}/portal/dashboard#projects`}
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            ← {es ? "Volver a proyectos" : "Back to projects"}
          </Link>

          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-blue-600">
            D/S Studio ·{" "}
            {es ? "Gestión de proyectos" : "Project management"}
          </p>

          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            {es ? "Nuevo proyecto" : "New project"}
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "Configura el cliente, el presupuesto inicial, la planificación y el equipo."
              : "Set up the client, initial budget, schedule and project team."}
          </p>
        </header>

        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
          {adminsResult.error || !adminsResult.data?.length ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              {es
                ? "No se pudieron cargar los administradores."
                : "Unable to load administrators."}
            </div>
          ) : (
            <NewProjectForm
              lang={lang}
              admins={adminsResult.data}
              error={error}
            />
          )}
        </div>
      </main>
    </PortalShell>
  );
}
