import {
  Suspense,
  type ReactNode,
} from "react";

import { connection } from "next/server";
import { createClient } from "@/backend/supabase/server";

import ProjectShell from "@/frontend/components/portal/project/ProjectShell";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

export const instant = false;

type LayoutProps = Props & {
  children: ReactNode;
};

// ============================================================
// LOADING STATE
// ============================================================

function ProjectLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F3F5F7] dark:bg-[#0B1018]">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />

        <p className="text-sm text-slate-500 dark:text-slate-400">
          Loading project...
        </p>
      </div>
    </div>
  );
}

// ============================================================
// AUTHORIZED PROJECT LAYOUT
// ============================================================

async function ProjectLayoutContent({
  children,
  params,
}: LayoutProps) {
  await connection();

  const data = await loadProjectWorkspace({
    params,
  });

  let showDashboardLink = true;
  if (!data.isAdmin) {
    const supabase = await createClient();
    const { count, error } = await supabase.from("projects").select("id", { count: "exact", head: true });
    showDashboardLink = Boolean(error) || count !== 1;
  }

  return (
    <ProjectShell
      lang={data.lang}
      projectId={data.id}
      currentUserId={data.user.id}
      presenceMemberIds={data.errors.members ? [] : data.members.filter(member => member.is_active).map(member => member.user_id)}
      projectName={`${data.company?.name ?? (data.es ? "Empresa" : "Company")} · ${data.project.currency}`}
      showDashboardLink={showDashboardLink}
      name={data.profile.full_name || "D/S Studio"}
      avatarUrl={data.profileAvatarUrl}
      isAdmin={data.isAdmin}
      canManage={data.canManage}
      notifications={[]}
      showNotifications={true}
    >
      {children}
    </ProjectShell>
  );
}

// ============================================================
// PROJECT LAYOUT
// ============================================================

export default function ProjectLayout({
  children,
  params,
}: LayoutProps) {
  return (
    <Suspense fallback={<ProjectLoading />}>
      <ProjectLayoutContent params={params}>
        {children}
      </ProjectLayoutContent>
    </Suspense>
  );
}
