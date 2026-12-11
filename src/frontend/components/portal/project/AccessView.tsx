import Link from "next/link";

import {
  ShieldCheck,
  Users,
  UserCheck,
  UserX,
  ArrowUpRight,
  AlertCircle,
  LockKeyhole,
} from "lucide-react";

import {
  panel,
  type ProjectWorkspace,
} from "@/backend/projects/workspace";

type AccessViewProps = {
  data: ProjectWorkspace;
};

export default function AccessView({
  data,
}: AccessViewProps) {
  const {
    lang,
    es,
    project,
    members,
    canManage,
    errors,
  } = data;

  const t = (
    spanish: string,
    english: string,
  ) => (es ? spanish : english);

  if (!canManage) {
    return (
      <section className={panel}>
        <p role="alert" className="text-sm text-rose-600">
          {t(
            "No tienes permisos para gestionar los accesos.",
            "You do not have permission to manage access.",
          )}
        </p>
      </section>
    );
  }

  if (errors.members) {
    return (
      <section className={panel}>
        <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
          <AlertCircle size={20} />

          <p role="alert" className="text-sm">
            {t(
              "No fue posible cargar los accesos del proyecto.",
              "Unable to load project access.",
            )}
          </p>
        </div>
      </section>
    );
  }

  const activeMembers = members.filter(
    (member) => member.is_active,
  );

  const inactiveMembers = members.filter(
    (member) => !member.is_active,
  );

  const activeAdmins = activeMembers.filter(
    (member) => member.role === "admin",
  );

  const activeClients = activeMembers.filter(
    (member) => member.role === "client",
  );

  const metrics = [
    {
      label: t(
        "Accesos activos",
        "Active access",
      ),
      value: activeMembers.length,
      icon: UserCheck,
      color:
        "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    },
    {
      label: t(
        "Administradores",
        "Administrators",
      ),
      value: activeAdmins.length,
      icon: ShieldCheck,
      color:
        "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    },
    {
      label: t(
        "Clientes",
        "Clients",
      ),
      value: activeClients.length,
      icon: Users,
      color:
        "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    },
    {
      label: t(
        "Accesos revocados",
        "Revoked access",
      ),
      value: inactiveMembers.length,
      icon: UserX,
      color:
        "bg-rose-500/10 text-rose-600 dark:text-rose-400",
    },
  ];

  const membersPath =
    `/${lang}/portal/projects/${project.id}/members`;

  return (
    <div className="min-w-0 space-y-6">
      {/* HEADER */}

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">
            {t(
              "Control de accesos",
              "Access control",
            )}
          </h2>

          <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            {t(
              "Consulta quién tiene acceso al proyecto y administra los permisos de sus miembros.",
              "Review who has access to the project and manage member permissions.",
            )}
          </p>
        </div>

        <Link
          href={membersPath}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          <Users size={17} />

          {t(
            "Gestionar miembros",
            "Manage members",
          )}

          <ArrowUpRight size={16} />
        </Link>
      </header>

      {/* METRICS */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <section
              key={metric.label}
              className={panel}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {metric.label}
                </p>

                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${metric.color}`}
                >
                  <Icon size={19} />
                </div>
              </div>

              <p className="mt-3 text-3xl font-bold tabular-nums">
                {metric.value}
              </p>
            </section>
          );
        })}
      </div>

      {/* ACCESS DIRECTORY */}

      <section className={panel}>
        <header className="mb-5">
          <h3 className="text-lg font-semibold">
            {t(
              "Registro de accesos",
              "Access directory",
            )}
          </h3>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t(
              "Miembros activos e inactivos del proyecto.",
              "Active and inactive project members.",
            )}
          </p>
        </header>

        {members.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center dark:border-white/10">
            <Users
              size={28}
              className="mx-auto text-slate-400"
            />

            <p className="mt-3 text-sm text-slate-500">
              {t(
                "No hay miembros registrados.",
                "No registered members.",
              )}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/10">
            {members.map((member) => {
              const name =
                member.full_name ||
                t("Usuario", "User");

              const initials = name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) =>
                  part.charAt(0),
                )
                .join("")
                .toUpperCase();

              return (
                <div
                  key={member.membership_id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-sm font-bold text-blue-600 dark:text-blue-400">
                      {initials || "U"}
                    </div>

                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">
                        {name}
                      </p>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {member.role === "admin"
                          ? t(
                              "Administrador",
                              "Administrator",
                            )
                          : t(
                              "Cliente",
                              "Client",
                            )}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                      member.is_active
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {member.is_active
                      ? t(
                          "Activo",
                          "Active",
                        )
                      : t(
                          "Revocado",
                          "Revoked",
                        )}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECURITY INFORMATION */}

      <section className={panel}>
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <LockKeyhole size={21} />
          </div>

          <div>
            <h3 className="font-semibold">
              {t(
                "Seguridad del proyecto",
                "Project security",
              )}
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              {t(
                "El acceso al proyecto requiere una cuenta verificada y una membresía activa. Los permisos se validan en el servidor y mediante las políticas de seguridad de la base de datos.",
                "Project access requires a verified account and an active membership. Permissions are validated on the server and through database security policies.",
              )}
            </p>

            <Link
              href={membersPath}
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              {t(
                "Administrar permisos",
                "Manage permissions",
              )}

              <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}