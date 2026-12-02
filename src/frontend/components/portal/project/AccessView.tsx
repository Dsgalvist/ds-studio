
import ClientInvitations from "@/frontend/components/portal/ClientInvitations";

import {
  panel,
  type loadProjectWorkspace,
} from "@/backend/projects/workspace";

type Workspace = Awaited<ReturnType<typeof loadProjectWorkspace>>;

type AccessViewProps = {
  data: Workspace;
};

export default function AccessView({
  data,
}: AccessViewProps) {
  const {
    lang,
    es,
    project,
    invitationsResult,
  } = data;

  return (
    <div className="min-w-0 space-y-6">
      {/* HEADER */}
      <header>
        <h2 className="text-xl font-semibold">
          {es ? "Acceso al proyecto" : "Project access"}
        </h2>

        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {es
            ? "Gestiona las invitaciones y el acceso de clientes al proyecto."
            : "Manage client invitations and project access."}
        </p>
      </header>

      {/* INVITATIONS */}
      {invitationsResult?.error ? (
        <section className={panel}>
          <p className="text-sm text-rose-700 dark:text-rose-300">
            {es
              ? "No fue posible cargar las invitaciones."
              : "Unable to load invitations."}
          </p>
        </section>
      ) : (
        <ClientInvitations
          lang={lang}
          projectId={project.id}
          invitations={invitationsResult?.data ?? []}
        />
      )}
    </div>
  );
}
