import {
  initials,
  panel,
  SectionHeading,
  type loadProjectWorkspace,
} from "@/backend/projects/workspace";

import {
  Users,
  ShieldCheck,
  UserRound,
  UserPlus,
  UserMinus,
  Clock,
} from "lucide-react";

import MemberAccessForm from "./MemberAccessForm";

type Workspace = Awaited<
  ReturnType<typeof loadProjectWorkspace>
>;

type Member = Workspace["members"][number];

type MembersViewProps = {
  data: Workspace;
  lastSignIns?: Record<string, string | null>;
};

function MemberCard({
  member,
  avatarUrl,
  lastSignIn,
  index,
  lang,
  projectId,
  canManage,
  currentUserId,
}: {
  member: Member;
  avatarUrl?: string | null;
  lastSignIn?: string | null;
  index: number;
  lang: string;
  projectId: string;
  canManage: boolean;
  currentUserId: string;
}) {
  const es = lang === "es";

  const isCurrentUser =
    member.user_id === currentUserId;

  const roleLabel =
    member.role === "admin"
      ? es
        ? "Administrador del proyecto"
        : "Project administrator"
      : es
        ? "Representante del cliente"
        : "Client representative";

  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4 transition hover:border-blue-400/30 dark:border-white/10 dark:bg-[#141c26]">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div
          className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border text-sm font-bold ${
            index % 2 === 0
              ? "border-blue-500/20 bg-blue-500/15 text-blue-600 dark:text-blue-300"
              : "border-violet-500/20 bg-violet-500/15 text-violet-600 dark:text-violet-300"
          }`}
        >
          {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full rounded-2xl object-cover" /> : initials(member.full_name)}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium ${
            member.is_active
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-400"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              member.is_active
                ? "bg-emerald-400"
                : "bg-slate-400"
            }`}
          />

          {member.is_active
            ? es
              ? "Activo"
              : "Active"
            : es
              ? "Inactivo"
              : "Inactive"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 break-words text-base font-semibold">
          {member.full_name}
        </p>

        {isCurrentUser && (
          <span className="rounded-md bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-300">
            {es ? "Tú" : "You"}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-white/50">
        {member.role === "admin" ? (
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <UserRound className="h-3.5 w-3.5 shrink-0" />
        )}

        {roleLabel}
      </div>

      <div className="mt-4 border-t border-slate-200 pt-3 dark:border-white/10">
        {canManage && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5 shrink-0" />{es ? "Último inicio de sesión" : "Last sign-in"}</p>
            <p className="mt-1 font-medium">{lastSignIn === null
              ? (es ? "Nunca ha iniciado sesión" : "Never signed in")
              : lastSignIn && Number.isFinite(Date.parse(lastSignIn))
                ? new Intl.DateTimeFormat(es ? "es-CO" : "en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Edmonton" }).format(new Date(lastSignIn))
                : (es ? "No disponible" : "Unavailable")}</p>
          </div>
        )}

        {member.assigned_at && (
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {es ? "Asignado:" : "Assigned:"}{" "}
            {new Intl.DateTimeFormat(
              es ? "es-CO" : "en-CA",
              {
                dateStyle: "medium",
                timeZone: "America/Edmonton",
              },
            ).format(
              new Date(member.assigned_at),
            )}
          </p>
        )}
      </div>

      {canManage && !isCurrentUser && (
        <div className="mt-4 border-t border-slate-200 pt-4 dark:border-white/10">
          <MemberAccessForm
            lang={lang}
            projectId={projectId}
            userId={member.user_id}
            operation={
              member.is_active
                ? "revoke"
                : "reactivate"
            }
          />
        </div>
      )}
    </div>
  );
}

function EmptyMembers({
  es,
  message,
}: {
  es: boolean;
  message?: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-white/10">
      <Users className="mx-auto mb-3 h-7 w-7 text-slate-400" />

      <p className="text-sm text-slate-500 dark:text-slate-400">
        {message ??
          (es
            ? "No hay miembros disponibles."
            : "No members available.")}
      </p>
    </div>
  );
}

export default function MembersView({
  data,
  lastSignIns = {},
}: MembersViewProps) {
  const {
    es,
    lang,
    id,
    user,
    canManage,
    members,
    errors,
  } = data;

  const activeMembers = members.filter(
    (member) => member.is_active,
  );

  const administrators = activeMembers.filter(
    (member) => member.role === "admin",
  );

  const clients = activeMembers.filter(
    (member) => member.role === "client",
  );

  const inactiveMembers = members.filter(
    (member) => !member.is_active,
  );

  const memberCard = (
    member: Member,
    index: number,
  ) => (
    <MemberCard
      key={member.membership_id}
      member={member}
      avatarUrl={data.memberAvatars[member.user_id]}
      lastSignIn={lastSignIns[member.user_id]}
      index={index}
      lang={lang}
      projectId={id}
      canManage={canManage}
      currentUserId={user.id}
    />
  );

  if (errors.members) {
    return (
      <section className={panel}>
        <SectionHeading
          icon={<Users className="h-5 w-5" />}
          title={
            es
              ? "Equipo del proyecto"
              : "Project team"
          }
          subtitle={
            es
              ? "Miembros y permisos de acceso"
              : "Members and access permissions"
          }
          accent="violet"
        />

        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {es
            ? "No se pudo cargar el equipo del proyecto."
            : "Unable to load the project team."}
        </div>
      </section>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      {/* MEMBER SUMMARY */}

      <section className={panel}>
        <SectionHeading
          icon={<Users className="h-5 w-5" />}
          title={
            es
              ? "Equipo del proyecto"
              : "Project team"
          }
          subtitle={
            es
              ? "Personas involucradas en la gestión y entrega del proyecto."
              : "People involved in project management and delivery."
          }
          accent="violet"
        />

        <div className={`grid gap-3 ${canManage ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-3"}`}>
          {[
            {
              label: es
                ? "Miembros activos"
                : "Active members",
              value: activeMembers.length,
              icon: Users,
              color:
                "bg-blue-500/10 text-blue-600 dark:text-blue-300",
            },
            {
              label: es
                ? "Administradores"
                : "Administrators",
              value: administrators.length,
              icon: ShieldCheck,
              color:
                "bg-violet-500/10 text-violet-600 dark:text-violet-300",
            },
            {
              label: es
                ? "Representantes"
                : "Representatives",
              value: clients.length,
              icon: UserRound,
              color:
                "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
            },
            ...(canManage ? [{
              label: es ? "Accesos revocados" : "Revoked access",
              value: inactiveMembers.length,
              icon: UserMinus,
              color: "bg-rose-500/10 text-rose-600 dark:text-rose-300",
            }] : []),
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-[#141c26]"
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.color}`}
              >
                <item.icon className="h-5 w-5" />
              </div>

              <p className="mt-4 text-2xl font-semibold">
                {item.value}
              </p>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {item.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ADMINISTRATORS */}

      <section className={panel}>
        <SectionHeading
          icon={<Users className="h-5 w-5" />}
          title="D/S Studio"
          subtitle={
            es
              ? "Administradores responsables del proyecto"
              : "Administrators responsible for the project"
          }
          accent="violet"
        />

        {administrators.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {administrators.map(memberCard)}
          </div>
        ) : (
          <EmptyMembers es={es} />
        )}
      </section>

      {/* CLIENT REPRESENTATIVES */}

      <section className={panel}>
        <SectionHeading
          icon={<Users className="h-5 w-5" />}
          title={
            es
              ? "Representantes del cliente"
              : "Client representatives"
          }
          subtitle={
            es
              ? "Usuarios autorizados para acceder al proyecto."
              : "Users authorized to access the project."
          }
          accent="violet"
        />

        {clients.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {clients.map(memberCard)}
          </div>
        ) : (
          <EmptyMembers
            es={es}
            message={
              es
                ? "Todavía no hay representantes asignados."
                : "No representatives assigned yet."
            }
          />
        )}
      </section>

      {canManage && <section className={panel}>
        <SectionHeading icon={<ShieldCheck className="h-5 w-5" />} title={es ? "Agregar administrador" : "Add administrator"} subtitle={es ? "Administradores disponibles de D/S Studio" : "Available D/S Studio administrators"} />
        {data.availableAdminsError ? <p role="alert">{es ? "No se pudieron cargar los administradores." : "Unable to load administrators."}</p> : data.availableAdmins.length === 0 ? <p className="text-sm text-slate-500">{es ? "No hay administradores disponibles." : "No available administrators."}</p> : data.availableAdmins.map(admin => <div key={admin.id} className="flex flex-wrap items-center gap-3 border-t border-slate-200 py-3 dark:border-white/10"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-700">{admin.avatarUrl ? <img src={admin.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : initials(admin.full_name)}</span><span className="flex-1 font-medium">{admin.full_name}</span><MemberAccessForm lang={lang} projectId={id} userId={admin.id} operation="assignAdmin" /></div>)}
      </section>}
      {/* ASSIGN EXISTING MEMBER */}

      {canManage && (
        <section className={panel}>
          <div className="mb-5 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-300">
              <UserPlus className="h-5 w-5" />
            </div>

            <div>
              <h2 className="text-lg font-semibold">
                {es
                  ? "Agregar representante del cliente"
                  : "Add client representative"}
              </h2>

              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {es
                  ? "Invita a un nuevo usuario o asigna una cuenta existente mediante su correo electrónico."
                  : "Invite a new user or assign an existing account by email."}
              </p>
            </div>
          </div>

          <MemberAccessForm
            lang={lang}
            projectId={id}
            operation="assign"
          />

          <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {es
              ? "El usuario conservará su rol global. La asignación únicamente concede acceso a este proyecto."
              : "The user retains their global role. Assignment only grants access to this project."}
          </p>
        </section>
      )}

      {/* INACTIVE MEMBERS */}

      {canManage && (
        <section className={panel}>
          <SectionHeading
            icon={<Users className="h-5 w-5" />}
            title={
              es
                ? "Accesos revocados"
                : "Revoked access"
            }
            subtitle={
              es
                ? "Miembros anteriores que pueden ser reactivados."
                : "Previous members who can be reactivated."
            }
            accent="violet"
          />

          {inactiveMembers.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {inactiveMembers.map(memberCard)}
            </div>
          ) : (
            <EmptyMembers
              es={es}
              message={
                es
                  ? "No hay accesos revocados."
                  : "No revoked access."
              }
            />
          )}
        </section>
      )}
    </div>
  );
}
