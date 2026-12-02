
import {
  initials,
  panel,
  SectionHeading,
  type loadProjectWorkspace,
} from "@/backend/projects/workspace";

type Workspace = Awaited<ReturnType<typeof loadProjectWorkspace>>;

type MembersViewProps = {
  data: Workspace;
};

export default function MembersView({
  data,
}: MembersViewProps) {
  const {
    es,
    isAdmin,
    membersResult,
    members,
    memberProfiles,
  } = data;

  return (
    <div className="min-w-0 space-y-6">
      <section className={panel}>
        <SectionHeading
          icon="♙"
          title={es ? "Equipo del proyecto" : "Project team"}
          subtitle={
            es
              ? "Personas involucradas en la entrega"
              : "People working on this project"
          }
          accent="violet"
        />

        {isAdmin ? (
          membersResult?.error ? (
            <p className="text-sm text-rose-700 dark:text-rose-300">
              {es
                ? "No se pudo cargar el equipo."
                : "Unable to load the team."}
            </p>
          ) : memberProfiles.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {memberProfiles.map((member, index) => {
                const membership = members.find(
                  (item) => item.user_id === member.id
                );

                return (
                  <div
                    key={member.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-blue-400/30 dark:border-white/10 dark:bg-[#141c26]"
                  >
                    <div className="mb-5 flex items-start justify-between">
                      <div
                        className={`flex h-13 w-13 items-center justify-center rounded-2xl border text-sm font-bold ${
                          index % 2 === 0
                            ? "border-blue-500/20 bg-blue-500/15 text-blue-600 dark:text-blue-300"
                            : "border-violet-500/20 bg-violet-500/15 text-violet-600 dark:text-violet-300"
                        }`}
                      >
                        {initials(member.full_name)}
                      </div>

                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    </div>

                    <p className="truncate text-base font-semibold">
                      {member.full_name}
                    </p>

                    <p className="mt-1 text-xs text-slate-500 dark:text-white/50">
                      {membership?.can_manage
                        ? es
                          ? "Administrador del proyecto"
                          : "Project manager"
                        : es
                          ? "Miembro del equipo"
                          : "Team member"}
                    </p>

                    <div className="mt-4 border-t border-slate-200 pt-3 dark:border-white/10">
                      <span className="inline-flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />

                        {es
                          ? "Asignado al proyecto"
                          : "Assigned to project"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-white/10">
              {es
                ? "No hay miembros visibles."
                : "No visible team members."}
            </p>
          )
        ) : (
          <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-white/10 dark:bg-[#141c26]">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/15 font-bold text-violet-600 dark:text-violet-300">
              DS
            </div>

            <div>
              <p className="font-semibold">D/S Studio</p>

              <p className="mt-1 text-xs text-slate-500 dark:text-white/50">
                {es
                  ? "Equipo responsable"
                  : "Responsible team"}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
