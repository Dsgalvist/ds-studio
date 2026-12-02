
import Link from "next/link";
import type { ReactNode } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import PortalShell from "@/frontend/components/portal/PortalShell";
import ThemeToggle from "@/frontend/components/portal/ThemeToggle";
import { createClient } from "@/backend/supabase/server";
import { logout } from "@/backend/auth/actions";
import { isLocale } from "@/shared/i18n/config";

export const instant = false;

type Props = {
  params: Promise<{ lang: string }>;
};

type Project = {
  id: string;
  name: string;
  status: string;
  country: string | null;
  currency: string | null;
  starts_on: string | null;
  due_on: string | null;
  created_at: string;
};

type Contract = {
  id: string;
  project_id: string;
  status: string;
  total_amount: number | string | null;
  version: number;
  signed_on: string | null;
  created_at: string;
};

type Payment = {
  id: string;
  project_id: string;
  contract_id: string | null;
  amount: number | string;
  paid_on: string;
};

type Meeting = {
  id: string;
  project_id: string;
  title: string;
  meeting_type: string | null;
  status: string;
  confirmed_start_at: string | null;
  confirmed_end_at: string | null;
  created_at: string;
};

type MeetingProposal = {
  id: string;
  meeting_id: string;
  proposal_type: string;
  status: string;
  proposed_by_side: string;
  proposed_start_at: string | null;
  proposed_end_at: string | null;
  studio_approved_at: string | null;
  client_approved_at: string | null;
  created_at: string;
};

type FinancialSummary = {
  currency: string;
  contracted: number;
  received: number;
  outstanding: number;
  collectedAgainstContracts: number;
  unallocated: number;
  percentage: number;
};

type AgendaItem = {
  meeting: Meeting;
  projectName: string;
  date: string;
  confirmed: boolean;
  awaitingSide: "studio" | "client" | null;
};

type StudioTask = {
  id: string;
  project_id: string;
  title: string;
  status: "todo" | "in_progress" | "blocked" | "done";
  assigned_to: string | null;
  due_on: string | null;
  created_at: string;
};

type StudioTimeEntry = {
  id: string;
  project_id: string;
  user_id: string;
  worked_on: string;
  hours: number | string;
};

type StudioTimeSession = {
  id: string;
  project_id: string;
  user_id: string;
  status: string;
};

type StudioMember = {
  id: string;
  full_name: string | null;
};

function taskPriority(task: StudioTask, today: string): number {
  if (task.status === "blocked") return 0;
  if (task.due_on && task.due_on < today && task.status !== "done") return 1;
  if (task.due_on && task.due_on <= today && task.status !== "done") return 2;
  if (task.status === "in_progress") return 3;
  if (task.status === "todo") return 4;
  return 5;
}

function taskLabel(status: StudioTask["status"], es: boolean): string {
  const labels = {
    todo: es ? "Por hacer" : "To do",
    in_progress: es ? "En progreso" : "In progress",
    blocked: es ? "Bloqueada" : "Blocked",
    done: es ? "Completada" : "Completed",
  };
  return labels[status];
}

function formatHours(hours: number): string {
  return hours.toLocaleString("en-CA", { maximumFractionDigits: 2 });
}

const STATUS = {
  lead: {
    en: "Lead",
    es: "Prospecto",
    badge:
      "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  },
  pending: {
    en: "Pending",
    es: "Pendiente",
    badge:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
  active: {
    en: "Active",
    es: "Activo",
    badge:
      "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  },
  on_hold: {
    en: "On hold",
    es: "En pausa",
    badge:
      "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  },
  completed: {
    en: "Completed",
    es: "Completado",
    badge:
      "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300",
  },
  cancelled: {
    en: "Cancelled",
    es: "Cancelado",
    badge:
      "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300",
  },
} as const;

function getStatus(value: string) {
  return STATUS[value as keyof typeof STATUS];
}

function formatMoney(
  amount: number,
  currency: string,
  lang: string,
) {
  try {
    return new Intl.NumberFormat(
      lang === "es" ? "es-CO" : "en-CA",
      {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      },
    ).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

function formatDate(value: string | null, lang: string) {
  if (!value) return "—";

  const date = new Date(`${value.slice(0, 10)}T12:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  ).format(date);
}

function formatMeetingDate(value: string, lang: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(
    lang === "es" ? "es-CA" : "en-CA",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/Edmonton",
      timeZoneName: "short",
    },
  ).format(date);
}

function Icon({
  name,
  size = 20,
}: {
  name: string;
  size?: number;
}) {
  const paths: Record<string, ReactNode> = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    projects: (
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 3v4M17 3v4M3 10h18" />
      </>
    ),
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    check: <path d="m5 12 4 4L19 6" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    layers: (
      <>
        <path d="m12 2 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="6" width="18" height="15" rx="2" />
        <path d="M3 10h18M7 6V4a1 1 0 0 1 1-1h10" />
        <path d="M16 15h2" />
      </>
    ),
    trending: (
      <>
        <path d="m3 17 6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </>
    ),
    receipt: (
      <>
        <path d="M4 3h16v18l-4-2-4 2-4-2-4 2V3Z" />
        <path d="M8 8h8M8 12h8" />
      </>
    ),
    video: (
      <>
        <rect x="3" y="5" width="13" height="14" rx="2" />
        <path d="m16 10 5-3v10l-5-3" />
      </>
    ),
    flag: (
      <>
        <path d="M5 21V4" />
        <path d="M5 4c5-3 9 3 15 0v11c-6 3-10-3-15 0" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] ?? paths.dashboard}
    </svg>
  );
}

function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[22px] border border-[#E4E7EB] bg-white shadow-[0_2px_12px_rgba(15,23,42,0.025)] dark:border-white/10 dark:bg-[#151E2B] ${className}`}
    >
      {children}
    </div>
  );
}

function AccessScreen({
  es,
  denied = false,
  lang,
}: {
  es: boolean;
  denied?: boolean;
  lang: string;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#F3F5F7] p-6 dark:bg-[#0B1018]">
      <Card className="w-full max-w-md p-9 text-center">
        <div className="mb-4 flex justify-end">
          <ThemeToggle lang={lang} />
        </div>

        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2563EB] font-bold text-white">
          D/S
        </div>

        <h1 className="text-2xl font-semibold">
          {denied
            ? es
              ? "Acceso denegado"
              : "Access denied"
            : es
              ? "Acceso pendiente"
              : "Access pending"}
        </h1>

        <p className="mt-3 text-sm leading-6 text-[#64748B] dark:text-[#A9B8CC]">
          {denied
            ? es
              ? "Tu cuenta no tiene permisos para acceder a este portal."
              : "Your account does not have permission to access this portal."
            : es
              ? "No pudimos verificar los permisos de tu perfil. Contacta al administrador."
              : "We couldn't verify your profile permissions. Contact the administrator."}
        </p>

        <form action={logout} className="mt-7">
          <input type="hidden" name="locale" value={lang} />
          <button
            type="submit"
            className="rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
          >
            {es ? "Cerrar sesión" : "Sign out"}
          </button>
        </form>
      </Card>
    </main>
  );
}

function buildFinancialSummaries(
  projects: Project[],
  contracts: Contract[],
  payments: Payment[],
): FinancialSummary[] {
  const projectById = new Map(
    projects.map((project) => [project.id, project]),
  );

  const latestByProject = new Map<string, Contract>();

  const orderedContracts = [...contracts].sort((a, b) => {
    const difference = (b.version ?? 0) - (a.version ?? 0);
    return difference !== 0
      ? difference
      : b.created_at.localeCompare(a.created_at);
  });

  for (const contract of orderedContracts) {
    if (!latestByProject.has(contract.project_id)) {
      latestByProject.set(contract.project_id, contract);
    }
  }

  const validContracts = [...latestByProject.values()].filter(
    (contract) => contract.status === "signed",
  );

  const validContractByProject = new Map(
    validContracts.map((contract) => [
      contract.project_id,
      contract,
    ]),
  );

  const summaries = new Map<
    string,
    {
      contracted: number;
      received: number;
      collectedAgainstContracts: number;
      unallocated: number;
    }
  >();

  function getSummary(currency: string) {
    if (!summaries.has(currency)) {
      summaries.set(currency, {
        contracted: 0,
        received: 0,
        collectedAgainstContracts: 0,
        unallocated: 0,
      });
    }

    return summaries.get(currency)!;
  }

  for (const project of projects) {
    if (project.currency) {
      getSummary(project.currency.toUpperCase());
    }
  }

  for (const contract of validContracts) {
    const project = projectById.get(contract.project_id);
    if (!project?.currency) continue;

    const amount = Number(contract.total_amount);

    if (Number.isFinite(amount)) {
      getSummary(project.currency.toUpperCase()).contracted +=
        amount;
    }
  }

  for (const payment of payments) {
    const project = projectById.get(payment.project_id);
    if (!project?.currency) continue;

    const amount = Number(payment.amount);
    if (!Number.isFinite(amount)) continue;

    const summary = getSummary(project.currency.toUpperCase());
    summary.received += amount;

    const contract = validContractByProject.get(
      payment.project_id,
    );

    if (contract && payment.contract_id === contract.id) {
      summary.collectedAgainstContracts += amount;
    } else {
      summary.unallocated += amount;
    }
  }

  return [...summaries.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, values]) => {
      const outstanding = Math.max(
        values.contracted - values.collectedAgainstContracts,
        0,
      );

      const percentage =
        values.contracted > 0
          ? Math.min(
              (values.collectedAgainstContracts /
                values.contracted) *
                100,
              100,
            )
          : 0;

      return {
        currency,
        ...values,
        outstanding,
        percentage,
      };
    });
}

function buildAgenda(
  projects: Project[],
  meetings: Meeting[],
  proposals: MeetingProposal[],
  now: number,
): {
  upcoming: AgendaItem[];
  pendingStudio: number;
  confirmedCount: number;
  pendingCount: number;
} {
  const projectById = new Map(
    projects.map((project) => [project.id, project]),
  );

  const proposalsByMeeting = new Map<
    string,
    MeetingProposal
  >();

  const sortedProposals = [...proposals].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );

  for (const proposal of sortedProposals) {
    if (
      proposal.status === "pending" &&
      !proposalsByMeeting.has(proposal.meeting_id)
    ) {
      proposalsByMeeting.set(proposal.meeting_id, proposal);
    }
  }

  let pendingStudio = 0;
  let confirmedCount = 0;
  let pendingCount = 0;

  const upcoming: AgendaItem[] = [];

  for (const meeting of meetings) {
    if (
      meeting.status === "cancelled" ||
      meeting.status === "completed"
    ) {
      continue;
    }

    const project = projectById.get(meeting.project_id);
    if (!project) continue;

    const proposal = proposalsByMeeting.get(meeting.id);
    const confirmed = meeting.status === "confirmed";

    if (confirmed) confirmedCount++;
    if (meeting.status === "pending") pendingCount++;

    let awaitingSide: "studio" | "client" | null = null;

    if (proposal) {
      if (
        !proposal.studio_approved_at &&
        proposal.client_approved_at
      ) {
        awaitingSide = "studio";
      } else if (
        proposal.studio_approved_at &&
        !proposal.client_approved_at
      ) {
        awaitingSide = "client";
      } else if (
        !proposal.studio_approved_at &&
        !proposal.client_approved_at
      ) {
        awaitingSide =
          proposal.proposed_by_side === "studio"
            ? "client"
            : "studio";
      }

      if (awaitingSide === "studio") {
        pendingStudio++;
      }
    }

    // A confirmed meeting always uses its confirmed date.
    // An unconfirmed meeting uses its pending proposal date.
    const date = confirmed
      ? meeting.confirmed_start_at
      : proposal?.proposal_type === "cancel"
        ? meeting.confirmed_start_at
        : proposal?.proposed_start_at ?? null;

    if (!date) continue;

    const timestamp = new Date(date).getTime();

    if (!Number.isFinite(timestamp) || timestamp < now) {
      continue;
    }

    upcoming.push({
      meeting,
      projectName: project.name,
      date,
      confirmed,
      awaitingSide,
    });
  }

  upcoming.sort(
    (a, b) =>
      new Date(a.date).getTime() -
      new Date(b.date).getTime(),
  );

  return {
    upcoming: upcoming.slice(0, 6),
    pendingStudio,
    confirmedCount,
    pendingCount,
  };
}

export default async function DashboardPage({
  params,
}: Props) {
  await connection();

  const { lang } = await params;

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

  const { data: profile, error: profileError } =
    await supabase
      .from("profiles")
      .select("full_name, role")
      .eq("id", user.id)
      .single();

  if (profileError || !profile) {
    return <AccessScreen es={es} lang={lang} />;
  }

  if (
    profile.role !== "admin" &&
    profile.role !== "client"
  ) {
    return (
      <AccessScreen es={es} lang={lang} denied />
    );
  }

  if (profile.role !== "admin") {
    redirect(`/${lang}/portal/client/dashboard`);
  }

  const isAdmin = profile.role === "admin";

  // Existing client authorization.
  if (!isAdmin) {
    if (!user.email_confirmed_at) {
      redirect(`/${lang}/portal/pending`);
    }

    const { error: claimError } = await supabase.rpc(
      "claim_my_project_invitations",
    );

    if (claimError) {
      console.error(
        "Invitation claim failed:",
        claimError.message,
      );

      redirect(`/${lang}/portal/pending`);
    }

    const { data: access, error: accessError } =
      await supabase
        .from("client_project_access")
        .select("project_id")
        .eq("user_id", user.id)
        .limit(1);

    if (accessError || !access?.length) {
      if (accessError) {
        console.error(
          "Project access check failed:",
          accessError.message,
        );
      }

      redirect(`/${lang}/portal/pending`);
    }
  }

  // Notifications.
  const notificationsResult = await supabase
    .from("notifications")
    .select(
      "id, project_id, meeting_id, event_type, payload, created_at, read_at",
    )
    .eq("recipient_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (notificationsResult.error) {
    console.error(
      "Failed to load notifications:",
      notificationsResult.error.message,
    );
  }

  const notifications = (
    notificationsResult.data ?? []
  ).map((item) => ({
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

  // Projects, protected by existing RLS.
  const { data, error: projectsError } = await supabase
    .from("projects")
    .select(
      "id, name, status, country, currency, starts_on, due_on, created_at",
    )
    .order("created_at", { ascending: false });

  const projects = (data ?? []) as Project[];

  const total = projects.length;
  const active = projects.filter(
    (project) => project.status === "active",
  ).length;
  const pending = projects.filter(
    (project) => project.status === "pending",
  ).length;
  const completed = projects.filter(
    (project) => project.status === "completed",
  ).length;

  // Financial information: administrators only.
  let financialSummaries: FinancialSummary[] = [];
  let financialError: string | null = null;

  if (isAdmin && !projectsError) {
    const [contractsResult, paymentsResult] =
      await Promise.all([
        supabase
          .from("contracts")
          .select(
            "id, project_id, status, total_amount, version, signed_on, created_at",
          ),
        supabase
          .from("payments")
          .select(
            "id, project_id, contract_id, amount, paid_on",
          ),
      ]);

    if (
      contractsResult.error ||
      paymentsResult.error
    ) {
      financialError =
        contractsResult.error?.message ??
        paymentsResult.error?.message ??
        "Unknown financial query error";

      console.error(
        "Financial dashboard query failed:",
        financialError,
      );
    } else {
      financialSummaries = buildFinancialSummaries(
        projects,
        (contractsResult.data ?? []) as Contract[],
        (paymentsResult.data ?? []) as Payment[],
      );
    }
  }

  // Global meeting overview: administrators only.
  let agenda: ReturnType<typeof buildAgenda> = {
    upcoming: [],
    pendingStudio: 0,
    confirmedCount: 0,
    pendingCount: 0,
  };

  let meetingsError: string | null = null;

  if (isAdmin && !projectsError) {
    const [meetingsResult, proposalsResult] =
      await Promise.all([
        supabase
          .from("project_meetings")
          .select(
            "id, project_id, title, meeting_type, status, confirmed_start_at, confirmed_end_at, created_at",
          ),
        supabase
          .from("meeting_proposals")
          .select(
            "id, meeting_id, proposal_type, status, proposed_by_side, proposed_start_at, proposed_end_at, studio_approved_at, client_approved_at, created_at",
          ),
      ]);

    if (
      meetingsResult.error ||
      proposalsResult.error
    ) {
      meetingsError =
        meetingsResult.error?.message ??
        proposalsResult.error?.message ??
        "Unknown meeting query error";

      console.error(
        "Meeting dashboard query failed:",
        meetingsError,
      );
    } else {
      agenda = buildAgenda(
        projects,
        (meetingsResult.data ?? []) as Meeting[],
        (proposalsResult.data ?? []) as MeetingProposal[],
        Date.now(),
      );
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  const upcomingDeadlines = projects
    .filter(
      (project) =>
        project.due_on &&
        project.due_on >= today &&
        !["completed", "cancelled"].includes(
          project.status,
        ),
    )
    .sort((a, b) =>
      (a.due_on ?? "").localeCompare(b.due_on ?? ""),
    )
    .slice(0, 5);

  // Studio operations: admin-only queries; never expose studio hours to clients.
  let studioTasks: StudioTask[] = [];
  let studioEntries: StudioTimeEntry[] = [];
  let studioSessions: StudioTimeSession[] = [];
  let studioMembers: StudioMember[] = [];
  let operationsError: string | null = null;

  if (isAdmin && !projectsError) {
    const [tasksResult, entriesResult, sessionsResult, membersResult] =
      await Promise.all([
        supabase.from("tasks").select(
          "id, project_id, title, status, assigned_to, due_on, created_at",
        ),
        supabase.from("time_entries").select(
          "id, project_id, user_id, worked_on, hours",
        ),
        supabase.from("time_sessions").select(
          "id, project_id, user_id, status",
        ),
        supabase.from("profiles").select("id, full_name").eq("role", "admin"),
      ]);

    const queryError = [
      tasksResult.error,
      entriesResult.error,
      sessionsResult.error,
      membersResult.error,
    ].find(Boolean);

    if (queryError) {
      operationsError = queryError.message;
      console.error("Studio operations query failed:", operationsError);
    } else {
      studioTasks = (tasksResult.data ?? []) as StudioTask[];
      studioEntries = (entriesResult.data ?? []) as StudioTimeEntry[];
      studioSessions = (sessionsResult.data ?? []) as StudioTimeSession[];
      studioMembers = (membersResult.data ?? []) as StudioMember[];
    }
  }

  const visibleProjectIds = new Set(projects.map((project) => project.id));
  const visibleTasks = studioTasks.filter((task) =>
    visibleProjectIds.has(task.project_id),
  );
  const taskCounts = {
    todo: visibleTasks.filter((task) => task.status === "todo").length,
    inProgress: visibleTasks.filter((task) => task.status === "in_progress").length,
    blocked: visibleTasks.filter((task) => task.status === "blocked").length,
    done: visibleTasks.filter((task) => task.status === "done").length,
    overdue: visibleTasks.filter((task) =>
      task.status !== "done" && !!task.due_on && task.due_on < today,
    ).length,
  };
  const priorityTasks = visibleTasks
    .filter((task) => task.status !== "done")
    .sort((a, b) =>
      taskPriority(a, today) - taskPriority(b, today) ||
      (a.due_on ?? "9999-12-31").localeCompare(b.due_on ?? "9999-12-31") ||
      a.created_at.localeCompare(b.created_at),
    )
    .slice(0, 6);

  const projectNames = new Map(projects.map((project) => [project.id, project.name]));
  const memberNames = new Map(
    studioMembers.map((member) => [member.id, member.full_name || "Admin"]),
  );

  // Finished timers are already reflected in time_entries: do not double-count.
  const visibleEntries = studioEntries.filter((entry) =>
    visibleProjectIds.has(entry.project_id),
  );
  const registeredHours = visibleEntries.reduce((sum, entry) => {
    const value = Number(entry.hours);
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);
  const memberHours = studioMembers.map((member) => ({
    id: member.id,
    name: member.full_name || "Admin",
    hours: visibleEntries
      .filter((entry) => entry.user_id === member.id)
      .reduce((sum, entry) => {
        const value = Number(entry.hours);
        return sum + (Number.isFinite(value) ? value : 0);
      }, 0),
    activeSessions: studioSessions.filter((session) =>
      session.user_id === member.id &&
      visibleProjectIds.has(session.project_id) &&
      session.status === "running",
    ).length,
  }));
  const totalActiveSessions = memberHours.reduce(
    (sum, member) => sum + member.activeSessions,
    0,
  );

  const firstName =
    profile.full_name?.trim().split(/\s+/)[0] || "";

  const statCards = [
    {
      label: es ? "Total de proyectos" : "Total projects",
      value: total,
      icon: "layers",
      color: "text-[#2563EB]",
      background: "bg-blue-50 dark:bg-blue-500/15",
    },
    {
      label: es ? "Activos" : "Active",
      value: active,
      icon: "projects",
      color: "text-[#2563EB]",
      background: "bg-blue-50 dark:bg-blue-500/15",
    },
    {
      label: es ? "Pendientes" : "Pending",
      value: pending,
      icon: "clock",
      color: "text-amber-600",
      background: "bg-amber-50 dark:bg-amber-500/15",
    },
    {
      label: es ? "Completados" : "Completed",
      value: completed,
      icon: "check",
      color: "text-green-600",
      background: "bg-green-50 dark:bg-green-500/15",
    },
  ];

  return (
    <PortalShell
      lang={lang}
      name={profile.full_name || user.email || firstName}
      role={profile.role as "admin" | "client"}
      notifications={notifications}
      showNotifications={!notificationsResult.error}
    >
      <main className="min-w-0 overflow-x-clip">
        {/* WELCOME */}
        <header className="border-b border-[#E4E7EB] bg-white px-5 py-5 dark:border-white/10 dark:bg-[#151E2B] sm:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#2563EB]">
            D/S Studio · Portal
          </p>

          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em] sm:text-[30px]">
            {es
              ? `¡Qué gusto verte de nuevo${firstName ? `, ${firstName}` : ""}!`
              : `Great to see you again${firstName ? `, ${firstName}` : ""}!`}
          </h1>

          <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
            {isAdmin
              ? es
                ? "Centro de control del estudio"
                : "Studio management overview"
              : es
                ? "Portal de cliente"
                : "Client portal"}
          </p>
        </header>

        <div className="mx-auto w-full min-w-0 max-w-[1650px] space-y-8 p-3 sm:p-5 lg:p-8">
          {/* ==================================== */}
          {/* 1. PROJECTS                         */}
          {/* ==================================== */}
          <section className="space-y-6">
            {!projectsError && (
              <div className="space-y-3">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">
                    {es
                      ? "Estado de proyectos"
                      : "Project status"}
                  </h2>

                  <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                    {es
                      ? "Resumen general de los proyectos del estudio."
                      : "Overview of the studio's projects."}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
                  {statCards.map((stat) => (
                    <Card
                      key={stat.label}
                      className="min-w-0 p-3 sm:p-5"
                    >
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.background} ${stat.color}`}
                      >
                        <Icon name={stat.icon} size={19} />
                      </div>

                      <p className="mt-4 text-2xl font-semibold tracking-[-0.04em] sm:text-3xl">
                        {stat.value}
                      </p>

                      <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                        {stat.label}
                      </p>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {projectsError ? (
              <Card className="p-8">
                <h2 className="font-semibold text-red-600">
                  {es
                    ? "No fue posible cargar los proyectos."
                    : "Unable to load projects."}
                </h2>
                <p className="mt-2 text-sm text-[#7B8493]">
                  {es
                    ? "Verifica la conexión y los permisos de Supabase."
                    : "Check Supabase connection and permissions."}
                </p>
              </Card>
            ) : (
              <div className="grid min-w-0 items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(260px,330px)_minmax(0,1fr)]">
                {/* PROJECT LIST */}
                <Card className="overflow-hidden">
                  <div
                    id="projects"
                    className="flex items-center justify-between border-b border-[#E9EDF2] p-6 dark:border-white/10"
                  >
                    <div>
                      <h2 className="text-xl font-semibold tracking-tight">
                        {es ? "Proyectos" : "Projects"}
                      </h2>
                      <p className="mt-1 text-xs text-[#7B8493] dark:text-[#9DAEC3]">
                        {es
                          ? "Proyectos disponibles"
                          : "Available projects"}
                      </p>
                    </div>

                    <span className="rounded-full bg-[#EEF3FF] px-3 py-1 text-sm font-semibold text-[#2563EB] dark:bg-blue-500/15">
                      {total}
                    </span>
                  </div>

                  <div className="max-h-[680px] overflow-y-auto p-3">
                    {projects.length === 0 ? (
                      <div className="px-4 py-12 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F3F5F7] text-[#94A3B8] dark:bg-[#0B1018]">
                          <Icon name="projects" size={23} />
                        </div>

                        <h3 className="mt-4 font-semibold">
                          {es
                            ? "Sin proyectos todavía"
                            : "No projects yet"}
                        </h3>

                        <p className="mt-2 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                          {isAdmin
                            ? es
                              ? "Crea un proyecto para comenzar."
                              : "Create a project to get started."
                            : es
                              ? "Los proyectos asignados aparecerán aquí."
                              : "Assigned projects will appear here."}
                        </p>
                      </div>
                    ) : (
                      projects.map((project) => {
                        const status = getStatus(
                          project.status,
                        );

                        return (
                          <Link
                            key={project.id}
                            href={`/${lang}/portal/projects/${project.id}`}
                            className="group flex items-start gap-3 rounded-xl px-3 py-4 transition hover:bg-[#F4F7FC] dark:hover:bg-white/5"
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] font-semibold text-[#2563EB] dark:bg-blue-500/15">
                              {project.name
                                .charAt(0)
                                .toUpperCase()}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-[#222733] dark:text-[#F4F7FB]">
                                {project.name}
                              </p>

                              <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                                {project.country === "CA"
                                  ? "Canada"
                                  : project.country === "CO"
                                    ? "Colombia"
                                    : project.country || "—"}
                                {project.currency
                                  ? ` · ${project.currency}`
                                  : ""}
                              </p>

                              <span
                                className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                  status?.badge ??
                                  "bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300"
                                }`}
                              >
                                {status
                                  ? es
                                    ? status.es
                                    : status.en
                                  : project.status}
                              </span>
                            </div>

                            <span className="mt-3 text-[#A4ADBA] transition group-hover:translate-x-1 group-hover:text-[#2563EB]">
                              <Icon name="arrow" size={17} />
                            </span>
                          </Link>
                        );
                      })
                    )}
                  </div>
                </Card>

                {/* PROJECT DISTRIBUTION */}
                <Card className="min-w-0 p-4 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-semibold tracking-tight">
                        {es
                          ? "Resumen de proyectos"
                          : "Project overview"}
                      </h2>

                      <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                        {es
                          ? "Distribución operativa"
                          : "Operational distribution"}
                      </p>
                    </div>

                    <span className="rounded-lg bg-[#F4F7FB] px-3 py-2 text-xs font-medium text-[#64748B] dark:bg-[#263247] dark:text-[#A9B8CC]">
                      {es
                        ? "Todos los proyectos"
                        : "All projects"}
                    </span>
                  </div>

                  <div className="mt-6 grid items-center gap-6 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
                    <div className="flex justify-center">
                      <div
                        role="img"
                        aria-label={
                          es
                            ? `${total} proyectos en total`
                            : `${total} total projects`
                        }
                        className="relative flex h-[min(205px,55vw)] w-[min(205px,55vw)] items-center justify-center rounded-full"
                        style={{
                          background:
                            total > 0
                              ? `conic-gradient(
                                  #2563EB 0% ${(active / total) * 100}%,
                                  #F59E0B ${(active / total) * 100}% ${((active + pending) / total) * 100}%,
                                  #16A34A ${((active + pending) / total) * 100}% ${((active + pending + completed) / total) * 100}%,
                                  #CBD5E1 ${((active + pending + completed) / total) * 100}% 100%
                                )`
                              : "conic-gradient(#E8EDF3 0% 100%)",
                        }}
                      >
                        <div className="flex h-[70%] w-[70%] flex-col items-center justify-center rounded-full bg-white dark:bg-[#151E2B]">
                          <span className="text-[39px] font-semibold tracking-[-0.06em]">
                            {total}
                          </span>
                          <span className="text-xs text-[#8993A2] dark:text-[#9DAEC3]">
                            {es ? "Proyectos" : "Projects"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {[
                        {
                          label: es ? "Activos" : "Active",
                          count: active,
                          color: "#2563EB",
                        },
                        {
                          label: es ? "Pendientes" : "Pending",
                          count: pending,
                          color: "#F59E0B",
                        },
                        {
                          label: es
                            ? "Completados"
                            : "Completed",
                          count: completed,
                          color: "#16A34A",
                        },
                        {
                          label: es
                            ? "Otros estados"
                            : "Other statuses",
                          count: Math.max(
                            total -
                              active -
                              pending -
                              completed,
                            0,
                          ),
                          color: "#CBD5E1",
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{
                                backgroundColor: item.color,
                              }}
                            />
                            <span className="text-sm text-[#596373] dark:text-[#B6C2D2]">
                              {item.label}
                            </span>
                          </div>
                          <span className="text-sm font-semibold">
                            {item.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              </div>
            )}
          </section>

          {/* ==================================== */}
          {/* 2. FINANCIAL OVERVIEW - ADMIN ONLY  */}
          {/* ==================================== */}
          {isAdmin && !projectsError && (
            <section id="finances" className="scroll-mt-6 space-y-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {es
                    ? "Resumen financiero"
                    : "Financial overview"}
                </h2>

                <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                  {es
                    ? "Ingresos contratados y pagos recibidos de todos los proyectos."
                    : "Contracted revenue and payments received across all projects."}
                </p>
              </div>

              {financialError ? (
                <Card className="p-6">
                  <p className="font-semibold text-red-600">
                    {es
                      ? "No fue posible cargar las finanzas."
                      : "Unable to load financial data."}
                  </p>
                  <p className="mt-2 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                    {es
                      ? "Verifica los permisos de contracts y payments en Supabase."
                      : "Check permissions for contracts and payments in Supabase."}
                  </p>
                </Card>
              ) : financialSummaries.length === 0 ? (
                <Card className="p-8 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-500/15">
                    <Icon name="wallet" size={24} />
                  </div>
                  <h3 className="mt-4 font-semibold">
                    {es
                      ? "Sin información financiera"
                      : "No financial information"}
                  </h3>
                  <p className="mt-2 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                    {es
                      ? "Los importes aparecerán cuando existan proyectos con una moneda registrada."
                      : "Amounts will appear when projects have an assigned currency."}
                  </p>
                </Card>
              ) : (
                <div className="space-y-5">
                  {financialSummaries.map((summary) => {
                    const money = (value: number) =>
                      formatMoney(
                        value,
                        summary.currency,
                        lang,
                      );

                    const financeCards = [
                      {
                        label: es
                          ? "Valor contratado"
                          : "Contracted value",
                        value: money(summary.contracted),
                        icon: "receipt",
                        color: "text-[#2563EB]",
                        background:
                          "bg-blue-50 dark:bg-blue-500/15",
                        note: es
                          ? "Contratos firmados"
                          : "Signed contracts",
                      },
                      {
                        label: es
                          ? "Dinero recibido"
                          : "Money received",
                        value: money(summary.received),
                        icon: "wallet",
                        color: "text-green-600",
                        background:
                          "bg-green-50 dark:bg-green-500/15",
                        note: es
                          ? "Pagos registrados"
                          : "Recorded payments",
                      },
                      {
                        label: es
                          ? "Por cobrar"
                          : "Outstanding balance",
                        value: money(summary.outstanding),
                        icon: "clock",
                        color: "text-amber-600",
                        background:
                          "bg-amber-50 dark:bg-amber-500/15",
                        note: es
                          ? "Saldo de contratos firmados"
                          : "Signed contract balance",
                      },
                      {
                        label: es
                          ? "Porcentaje cobrado"
                          : "Collection rate",
                        value: `${summary.percentage.toFixed(1)}%`,
                        icon: "trending",
                        color: "text-[#2563EB]",
                        background:
                          "bg-blue-50 dark:bg-blue-500/15",
                        note: es
                          ? "Sobre valor contratado"
                          : "Of contracted value",
                      },
                    ];

                    return (
                      <div
                        key={summary.currency}
                        className="space-y-3"
                      >
                        <div className="flex items-center gap-3">
                          <span className="rounded-lg bg-[#EAF0FF] px-3 py-1.5 text-xs font-bold tracking-wider text-[#2563EB] dark:bg-blue-500/15">
                            {summary.currency}
                          </span>
                          <span className="text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                            {es
                              ? "Resumen por moneda"
                              : "Currency summary"}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
                          {financeCards.map((stat) => (
                            <Card
                              key={stat.label}
                              className="min-w-0 p-3 sm:p-5"
                            >
                              <div
                                className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.background} ${stat.color}`}
                              >
                                <Icon
                                  name={stat.icon}
                                  size={19}
                                />
                              </div>

                              <p className="mt-4 break-words text-xl font-semibold tracking-[-0.04em] sm:text-2xl">
                                {stat.value}
                              </p>

                              <p className="mt-2 text-sm font-medium">
                                {stat.label}
                              </p>

                              <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                                {stat.note}
                              </p>
                            </Card>
                          ))}
                        </div>

                        <Card className="p-4 sm:p-6">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="font-semibold">
                                {es
                                  ? "Estado de cobros"
                                  : "Collection progress"}
                              </h3>

                              <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                                {es
                                  ? "Pagos aplicados a contratos firmados"
                                  : "Payments allocated to signed contracts"}
                              </p>
                            </div>

                            <span className="text-sm font-semibold text-[#2563EB]">
                              {summary.percentage.toFixed(1)}%
                            </span>
                          </div>

                          <div
                            role="progressbar"
                            aria-valuenow={summary.percentage}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="mt-5 h-3 overflow-hidden rounded-full bg-[#E9EDF2] dark:bg-white/10"
                          >
                            <div
                              className="h-full rounded-full bg-green-600 transition-all"
                              style={{
                                width: `${summary.percentage}%`,
                              }}
                            />
                          </div>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                            <span className="text-green-600">
                              {es
                                ? "Cobrado de contratos:"
                                : "Collected from contracts:"}{" "}
                              <strong>
                                {money(
                                  summary.collectedAgainstContracts,
                                )}
                              </strong>
                            </span>

                            <span className="text-amber-600">
                              {es
                                ? "Pendiente:"
                                : "Outstanding:"}{" "}
                              <strong>
                                {money(summary.outstanding)}
                              </strong>
                            </span>
                          </div>

                          {summary.unallocated !== 0 && (
                            <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                              {es
                                ? "Pagos pendientes de conciliación:"
                                : "Unallocated payments:"}{" "}
                              <strong>
                                {money(summary.unallocated)}
                              </strong>

                              <p className="mt-1 leading-5">
                                {es
                                  ? "Estos pagos están incluidos en dinero recibido, pero no se descuentan del saldo de contratos firmados hasta vincularlos correctamente."
                                  : "These payments are included in money received, but are not deducted from signed contract balances until correctly linked."}
                              </p>
                            </div>
                          )}
                        </Card>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ==================================== */}
          {/* 3. MEETINGS AND DEADLINES            */}
          {/* ==================================== */}
          {isAdmin && !projectsError && (
            <section id="meetings" className="scroll-mt-6 space-y-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {es
                    ? "Reuniones y fechas importantes"
                    : "Meetings and important dates"}
                </h2>

                <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                  {es
                    ? "Agenda global, aprobaciones y próximas entregas del estudio."
                    : "Studio-wide agenda, approvals and upcoming deadlines."}
                </p>
              </div>

              {meetingsError ? (
                <Card className="p-6">
                  <p className="font-semibold text-red-600">
                    {es
                      ? "No fue posible cargar las reuniones."
                      : "Unable to load meetings."}
                  </p>

                  <p className="mt-2 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                    {es
                      ? "Verifica los permisos de project_meetings y meeting_proposals en Supabase."
                      : "Check Supabase permissions for project_meetings and meeting_proposals."}
                  </p>
                </Card>
              ) : (
                <>
                  {/* MEETING KPIS */}
                  <div className="grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
                    {[
                      {
                        label: es
                          ? "Próximas reuniones"
                          : "Upcoming meetings",
                        value: agenda.upcoming.length,
                        icon: "calendar",
                        color: "text-[#2563EB]",
                        background:
                          "bg-blue-50 dark:bg-blue-500/15",
                      },
                      {
                        label: es
                          ? "Por aprobar (estudio)"
                          : "Studio approvals",
                        value: agenda.pendingStudio,
                        icon: "clock",
                        color: "text-amber-600",
                        background:
                          "bg-amber-50 dark:bg-amber-500/15",
                      },
                      {
                        label: es
                          ? "Confirmadas"
                          : "Confirmed",
                        value: agenda.confirmedCount,
                        icon: "check",
                        color: "text-green-600",
                        background:
                          "bg-green-50 dark:bg-green-500/15",
                      },
                      {
                        label: es
                          ? "Pendientes"
                          : "Pending",
                        value: agenda.pendingCount,
                        icon: "layers",
                        color: "text-violet-600",
                        background:
                          "bg-violet-50 dark:bg-violet-500/15",
                      },
                    ].map((stat) => (
                      <Card
                        key={stat.label}
                        className="min-w-0 p-3 sm:p-5"
                      >
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.background} ${stat.color}`}
                        >
                          <Icon
                            name={stat.icon}
                            size={19}
                          />
                        </div>

                        <p className="mt-4 text-2xl font-semibold tracking-[-0.04em] sm:text-3xl">
                          {stat.value}
                        </p>

                        <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                          {stat.label}
                        </p>
                      </Card>
                    ))}
                  </div>

                  {/* AGENDA + DEADLINES */}
                  <div className="grid min-w-0 items-start gap-4 lg:gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
                    {/* MEETING AGENDA */}
                    <Card className="overflow-hidden">
                      <div className="flex items-center justify-between border-b border-[#E9EDF2] px-5 py-5 dark:border-white/10 sm:px-6">
                        <div>
                          <h3 className="text-lg font-semibold">
                            {es
                              ? "Agenda de reuniones"
                              : "Meeting agenda"}
                          </h3>

                          <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                            {es
                              ? "Fechas confirmadas y propuestas"
                              : "Confirmed and proposed dates"}
                          </p>
                        </div>

                        <span className="text-[#2563EB]">
                          <Icon name="calendar" size={22} />
                        </span>
                      </div>

                      <div className="divide-y divide-[#EFF1F4] px-4 dark:divide-white/10 sm:px-6">
                        {agenda.upcoming.length === 0 ? (
                          <div className="py-12 text-center">
                            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-500/15">
                              <Icon
                                name="calendar"
                                size={23}
                              />
                            </div>

                            <p className="mt-4 text-sm text-[#8A94A3] dark:text-[#9DAEC3]">
                              {es
                                ? "No hay próximas reuniones programadas."
                                : "No upcoming meetings scheduled."}
                            </p>
                          </div>
                        ) : (
                          agenda.upcoming.map((item) => {
                            const meetingHref =
                              `/${lang}/portal/projects/` +
                              `${item.meeting.project_id}/meetings`;

                            return (
                              <Link
                                key={item.meeting.id}
                                href={meetingHref}
                                className="group flex items-start gap-3 py-5 transition hover:text-[#2563EB]"
                              >
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF] text-[#2563EB] dark:bg-blue-500/15">
                                  <Icon
                                    name={
                                      item.meeting.meeting_type ===
                                      "virtual"
                                        ? "video"
                                        : "calendar"
                                    }
                                    size={20}
                                  />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-semibold">
                                    {item.meeting.title}
                                  </p>

                                  <p className="mt-1 truncate text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                                    {item.projectName}
                                  </p>

                                  <p className="mt-2 text-xs font-medium text-[#2563EB]">
                                    {formatMeetingDate(
                                      item.date,
                                      lang,
                                    )}
                                  </p>

                                  <div className="mt-3 flex flex-wrap gap-2">
                                    <span
                                      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                        item.confirmed
                                          ? "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300"
                                          : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                                      }`}
                                    >
                                      {item.confirmed
                                        ? es
                                          ? "Confirmada"
                                          : "Confirmed"
                                        : es
                                          ? "Fecha propuesta"
                                          : "Proposed date"}
                                    </span>

                                    {!item.confirmed &&
                                      item.awaitingSide && (
                                        <span className="inline-flex rounded-full bg-[#F3F5F7] px-2.5 py-1 text-[11px] font-medium text-[#64748B] dark:bg-white/10 dark:text-[#B6C2D2]">
                                          {item.awaitingSide ===
                                          "client"
                                            ? es
                                              ? "Esperando al cliente"
                                              : "Awaiting client"
                                            : es
                                              ? "Esperando al estudio"
                                              : "Awaiting studio"}
                                        </span>
                                      )}
                                  </div>
                                </div>

                                <span className="mt-3 text-[#A4ADBA] transition group-hover:translate-x-1 group-hover:text-[#2563EB]">
                                  <Icon
                                    name="arrow"
                                    size={17}
                                  />
                                </span>
                              </Link>
                            );
                          })
                        )}
                      </div>
                    </Card>

                    {/* UPCOMING DEADLINES */}
                    <Card className="overflow-hidden">
                      <div className="flex items-center justify-between border-b border-[#E9EDF2] px-5 py-5 dark:border-white/10 sm:px-6">
                        <div>
                          <h3 className="text-lg font-semibold">
                            {es
                              ? "Próximas entregas"
                              : "Upcoming deadlines"}
                          </h3>

                          <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                            {es
                              ? "Fechas límite de proyectos"
                              : "Project due dates"}
                          </p>
                        </div>

                        <span className="text-[#2563EB]">
                          <Icon name="flag" size={22} />
                        </span>
                      </div>

                      <div className="divide-y divide-[#EFF1F4] px-5 dark:divide-white/10 sm:px-6">
                        {upcomingDeadlines.length === 0 ? (
                          <div className="py-12 text-center">
                            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F3F5F7] text-[#94A3B8] dark:bg-[#0B1018]">
                              <Icon name="flag" size={23} />
                            </div>

                            <p className="mt-4 text-sm text-[#8A94A3] dark:text-[#9DAEC3]">
                              {es
                                ? "No hay entregas próximas registradas."
                                : "No upcoming deadlines recorded."}
                            </p>
                          </div>
                        ) : (
                          upcomingDeadlines.map((project) => (
                            <Link
                              key={project.id}
                              href={`/${lang}/portal/projects/${project.id}`}
                              className="group flex items-center justify-between gap-4 py-5 transition hover:text-[#2563EB]"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">
                                  {project.name}
                                </p>

                                <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                                  {es
                                    ? "Fecha de entrega"
                                    : "Due date"}
                                </p>
                              </div>

                              <div className="shrink-0 text-right">
                                <p className="text-xs font-semibold text-[#2563EB]">
                                  {formatDate(
                                    project.due_on,
                                    lang,
                                  )}
                                </p>
                              </div>
                            </Link>
                          ))
                        )}
                      </div>
                    </Card>
                  </div>
                </>
              )}
            </section>
          )}

          {/* ==================================== */}
          {/* 4. PRIORITY TASKS - ADMIN ONLY       */}
          {/* ==================================== */}
          {isAdmin && !projectsError && (
            <section id="tasks" className="scroll-mt-6 space-y-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {es ? "Tareas prioritarias" : "Priority tasks"}
                </h2>
                <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                  {es
                    ? "Trabajo pendiente y actividades que requieren atención."
                    : "Outstanding work and activities requiring attention."}
                </p>
              </div>
              {operationsError ? (
                <Card className="p-6">
                  <p className="text-sm text-red-600">
                    {es ? "No fue posible cargar las tareas y horas." : "Unable to load tasks and hours."}
                  </p>
                </Card>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
                    {[
                      { label: es ? "Por hacer" : "To do", value: taskCounts.todo, icon: "layers", color: "text-slate-600", background: "bg-slate-100 dark:bg-white/10" },
                      { label: es ? "En progreso" : "In progress", value: taskCounts.inProgress, icon: "clock", color: "text-blue-600", background: "bg-blue-50 dark:bg-blue-500/15" },
                      { label: es ? "Bloqueadas" : "Blocked", value: taskCounts.blocked, icon: "flag", color: "text-red-600", background: "bg-red-50 dark:bg-red-500/15" },
                      { label: es ? "Completadas" : "Completed", value: taskCounts.done, icon: "check", color: "text-green-600", background: "bg-green-50 dark:bg-green-500/15" },
                    ].map((stat) => (
                      <Card key={stat.label} className="min-w-0 p-3 sm:p-5">
                        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.background} ${stat.color}`}>
                          <Icon name={stat.icon} size={19} />
                        </div>
                        <p className="mt-4 text-2xl font-semibold sm:text-3xl">{stat.value}</p>
                        <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">{stat.label}</p>
                      </Card>
                    ))}
                  </div>
                  <Card className="overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9EDF2] p-5 dark:border-white/10 sm:p-6">
                      <div>
                        <h3 className="text-lg font-semibold">{es ? "Atención prioritaria" : "Priority attention"}</h3>
                        <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                          {es ? "Bloqueadas, vencidas y próximas a vencer" : "Blocked, overdue and upcoming tasks"}
                        </p>
                      </div>
                      {taskCounts.overdue > 0 && (
                        <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-600 dark:bg-red-500/15">
                          {taskCounts.overdue} {es ? "vencidas" : "overdue"}
                        </span>
                      )}
                    </div>
                    {priorityTasks.length === 0 ? (
                      <div className="px-6 py-12 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-500/15">
                          <Icon name="check" size={23} />
                        </div>
                        <p className="mt-4 text-sm text-[#8A94A3] dark:text-[#9DAEC3]">
                          {es ? "No hay tareas pendientes." : "No outstanding tasks."}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EFF1F4] px-5 dark:divide-white/10 sm:px-6">
                        {priorityTasks.map((task) => {
                          const overdue = !!task.due_on && task.due_on < today;
                          return (
                            <Link
                              key={task.id}
                              href={`/${lang}/portal/projects/${task.project_id}`}
                              className="group flex items-start justify-between gap-4 py-5 transition hover:text-[#2563EB]"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{task.title}</p>
                                <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                                  {projectNames.get(task.project_id) ?? "—"}
                                </p>
                                <p className="mt-2 text-xs text-[#64748B] dark:text-[#A9B8CC]">
                                  {es ? "Responsable:" : "Assigned to:"}{" "}
                                  {task.assigned_to
                                    ? memberNames.get(task.assigned_to) ?? (es ? "Usuario asignado" : "Assigned user")
                                    : es ? "Sin asignar" : "Unassigned"}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                  task.status === "blocked"
                                    ? "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300"
                                    : task.status === "in_progress"
                                      ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                                      : "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                                }`}>
                                  {taskLabel(task.status, es)}
                                </span>
                                {task.due_on && (
                                  <p className={`mt-2 text-xs ${overdue ? "font-semibold text-red-600" : "text-[#8A94A3] dark:text-[#9DAEC3]"}`}>
                                    {formatDate(task.due_on, lang)}
                                  </p>
                                )}
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </Card>
                </>
              )}
            </section>
          )}

          {/* ==================================== */}
          {/* 5. WORK HOURS - ADMIN ONLY           */}
          {/* ==================================== */}
          {isAdmin && !projectsError && !operationsError && (
            <section id="hours" className="scroll-mt-6 space-y-4">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {es ? "Horas de trabajo" : "Work hours"}
                </h2>
                <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                  {es ? "Tiempo registrado por los miembros del estudio." : "Time recorded by studio members."}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Card className="p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-500/15">
                    <Icon name="clock" size={20} />
                  </div>
                  <p className="mt-4 text-3xl font-semibold">{formatHours(registeredHours)} h</p>
                  <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                    {es ? "Total de horas registradas" : "Total recorded hours"}
                  </p>
                </Card>
                <Card className="p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-500/15">
                    <Icon name="trending" size={20} />
                  </div>
                  <p className="mt-4 text-3xl font-semibold">{totalActiveSessions}</p>
                  <p className="mt-1 text-sm text-[#7B8493] dark:text-[#9DAEC3]">
                    {es ? "Cronómetros activos" : "Active timers"}
                  </p>
                </Card>
              </div>
              <Card className="overflow-hidden">
                <div className="border-b border-[#E9EDF2] p-5 dark:border-white/10 sm:p-6">
                  <h3 className="text-lg font-semibold">{es ? "Horas por integrante" : "Hours by team member"}</h3>
                  <p className="mt-1 text-xs text-[#8A94A3] dark:text-[#9DAEC3]">
                    {es ? "Horas consolidadas desde time_entries" : "Hours consolidated from time_entries"}
                  </p>
                </div>
                <div className="divide-y divide-[#EFF1F4] px-5 dark:divide-white/10 sm:px-6">
                  {memberHours.map((member) => {
                    const percentage = registeredHours > 0
                      ? Math.min((member.hours / registeredHours) * 100, 100)
                      : 0;
                    return (
                      <div key={member.id} className="py-5">
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{member.name}</p>
                            {member.activeSessions > 0 && (
                              <p className="mt-1 text-xs text-green-600">
                                {es ? "Cronómetro activo" : "Timer running"}
                              </p>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-[#2563EB]">
                            {formatHours(member.hours)} h
                          </p>
                        </div>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#E9EDF2] dark:bg-white/10">
                          <div className="h-full rounded-full bg-[#2563EB]" style={{ width: `${percentage}%` }} />
                        </div>
                      </div>
                    );
                  })}
                  {memberHours.length === 0 && (
                    <p className="py-10 text-center text-sm text-[#8A94A3]">
                      {es ? "No hay integrantes disponibles." : "No team members available."}
                    </p>
                  )}
                </div>
              </Card>
            </section>
          )}

          <footer className="pb-4 pt-4 text-center text-xs tracking-[0.12em] text-[#9AA4B2] dark:text-[#8293A8]">
            © D/S STUDIO · MANAGEMENT PORTAL
          </footer>
        </div>
      </main>
    </PortalShell>
  );
}