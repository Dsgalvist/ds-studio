
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";

import ProjectShell from "@/frontend/components/portal/project/ProjectShell";
import ClientProjectHome from "@/frontend/components/portal/client/ClientProjectHome";
import { loadClientWorkspace } from "@/backend/projects/client-workspace";
import MeetingsWorkspace from "./meetings/MeetingsWorkspace";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

export const instant = false;

type LayoutProps = Props & {
  children: ReactNode;
};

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

async function ProjectLayoutContent({
  children,
  params,
}: LayoutProps) {
  await connection();

  const data = await loadProjectWorkspace({ params });

  if (!data.isAdmin) {
    const client = await loadClientWorkspace(
      data.id,
      data.user.id,
    );

    return (
      <ClientProjectHome
        lang={data.lang}
        projectId={data.id}
        projectName={data.project.name}
        name={data.profile.full_name || ""}
        currentUserId={data.user.id}
        project={data.project}
        businessName={client.businessName}
        logoUrl={client.logoUrl}
        members={client.members}
        tasks={client.tasks}
        tasksError={client.tasksError}
        notifications={data.shellNotifications}
        notificationsAvailable={
          !Boolean(data.notificationsResult?.error)
        }
        progress={
          client.tasks
            ? client.tasks.length
              ? Math.round(
                  (client.tasks.filter(
                    (task) => task.status === "done",
                  ).length /
                    client.tasks.length) *
                    100,
                )
              : 0
            : null
        }
        agreedPrice={data.contractTotal}
        receivedAmount={
          data.hasFinancialError ? null : data.totalPaid
        }
        reportedHours={client.reportedHours}
        charges={client.charges}
        meetingsContent={
          client.meetings ? (
            <MeetingsWorkspace
              projectId={data.id}
              lang={data.lang as "es" | "en"}
              data={client.meetings}
            />
          ) : null
        }
        meetingsError={client.meetingError}
      />
    );
  }

  return (
    <ProjectShell
      lang={data.lang}
      projectId={data.id}
      projectName={data.project.name}
      name={data.profile.full_name || "D/S Studio"}
      isAdmin={data.isAdmin}
      canManage={data.canManage}
      notifications={data.shellNotifications}
      showNotifications={
        !Boolean(data.notificationsResult?.error)
      }
    >
      {children}
    </ProjectShell>
  );
}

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
