import Link from "next/link";
import { Suspense } from "react";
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

async function NewProjectContent({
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

  const [verification, role] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),
    supabase.rpc("ds_current_role"),
  ]);

  if (
    verification.error ||
    verification.data !== true ||
    role.error ||
    role.data !== "admin"
  ) {
    redirect(`/${lang}/portal/dashboard`);
  }

  const [profileResult, companiesResult, adminsResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("id", user.id)
        .single(),

      supabase
        .from("companies")
        .select("id, name, city")
        .order("name"),
      supabase.rpc("ds_list_project_admin_directory"),
    ]);

  if (profileResult.error || !profileResult.data) {
    redirect(`/${lang}/portal/dashboard`);
  }

  const companies = companiesResult.data ?? [];
  const administrators = await Promise.all((adminsResult.data ?? []).map(async a => {
    const path = a.avatar_url;
    const signed = path && path.startsWith(`${a.id}/`) && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(path) ? await supabase.storage.from("ds-profile-avatars").createSignedUrl(path, 300) : null;
    return {id: a.id, full_name: a.full_name, avatarUrl: signed?.data?.signedUrl ?? null};
  }));

  return (
    <PortalShell
      lang={lang}
      name={
        profileResult.data.full_name ||
        user.email ||
        "D/S Studio"
      }
      role="admin"
      notifications={[]}
      showNotifications={false}
    >
      <main className="min-w-0 overflow-x-clip">
        <header className="border-b border-slate-200 bg-white px-5 py-6 dark:border-white/10 dark:bg-[#151E2B] sm:px-8">
          <Link
            href={`/${lang}/portal/admin/dashboard#projects`}
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            Ã¢â€ Â {es ? "Volver a proyectos" : "Back to projects"}
          </Link>

          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-blue-600">
            D/S Studio ·{" "}
            {es
              ? "Gestión de proyectos"
              : "Project management"}
          </p>

          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            {es ? "Nuevo proyecto" : "New project"}
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "Configura la empresa, el servicio, el alcance y el presupuesto inicial."
              : "Set up the company, service, scope and initial budget."}
          </p>
        </header>

        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
          {(companiesResult.error || adminsResult.error) ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              {es
                ? "No se pudieron cargar las empresas. Intenta nuevamente."
                : "Unable to load companies. Please try again."}
            </div>
          ) : (
            <NewProjectForm
              lang={lang}
              companies={companies}
              administrators={administrators.filter(a => a.id !== user.id)}
              administratorAvatarUrl={administrators.find(a => a.id === user.id)?.avatarUrl ?? null}
              administratorName={
                profileResult.data.full_name ||
                "D/S Studio"
              }
              error={error}
            />
          )}
        </div>
      </main>
    </PortalShell>
  );
}

export default function NewProjectPage(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#F3F5F7] dark:bg-[#0B1018]">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />
        </div>
      }
    >
      <NewProjectContent {...props} />
    </Suspense>
  );
}
