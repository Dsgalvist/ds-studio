
import "server-only";

import { cache } from "react";
import { notFound, redirect } from "next/navigation";

import { createClient } from "@/backend/supabase/server";
import {
  loadFrozenReviews,
  type FrozenReview,
} from "@/backend/contracts/frozen-review";
import { isLocale } from "@/shared/i18n/config";

export type Props = {
  params: Promise<{
    lang: string;
    id: string;
  }>;
};

export type ProjectAdditionalCharge = {
  id: string;
  project_id: string;
  description: string;
  amount: number | string;
  status: "active" | "voided";
  created_by: string;
  created_at: string;
  voided_by: string | null;
  voided_at: string | null;
};

export const panel =
  "min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-6";

export const statusLabels: Record<
  string,
  { en: string; es: string }
> = {
  lead: { en: "Lead", es: "Prospecto" },
  pending: { en: "Pending", es: "Pendiente" },
  active: { en: "Active", es: "Activo" },
  on_hold: { en: "On hold", es: "En pausa" },
  completed: { en: "Completed", es: "Completado" },
  cancelled: { en: "Cancelled", es: "Cancelado" },
};

export const statusStyles: Record<string, string> = {
  lead:
    "border-violet-400/25 bg-violet-400/10 text-violet-700 dark:text-violet-300",
  pending:
    "border-amber-400/25 bg-amber-400/10 text-amber-700 dark:text-amber-300",
  active:
    "border-emerald-400/25 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300",
  on_hold:
    "border-orange-400/25 bg-orange-400/10 text-orange-700 dark:text-orange-300",
  completed:
    "border-sky-400/25 bg-sky-400/10 text-sky-700 dark:text-sky-300",
  cancelled:
    "border-rose-400/25 bg-rose-400/10 text-rose-700 dark:text-rose-300",
};

export function formatMoney(
  amount: number,
  currency: string,
  lang: string,
) {
  return new Intl.NumberFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "COP" ? 0 : 2,
    },
  ).format(amount);
}

export function formatDate(
  date: string | null,
  lang: string,
) {
  if (!date) return "—";

  const parsed = new Date(`${date}T12:00:00Z`);

  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  return new Intl.DateTimeFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    },
  ).format(parsed);
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

export function SectionHeading({
  icon,
  title,
  subtitle,
  accent = "blue",
}: {
  icon: string;
  title: string;
  subtitle: string;
  accent?: "blue" | "emerald" | "violet" | "amber";
}) {
  const colors = {
    blue: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
    emerald:
      "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    violet:
      "bg-violet-500/10 text-violet-700 dark:text-violet-300",
    amber:
      "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  };

  return (
    <div className="mb-6 flex items-center gap-3">
      <div
        className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xl ${colors[accent]}`}
      >
        {icon}
      </div>

      <div>
        <h2 className="text-lg font-semibold">
          {title}
        </h2>

        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>
      </div>
    </div>
  );
}

export function MetricCard({
  label,
  value,
  description,
  icon,
  accent,
  progress,
}: {
  label: string;
  value: string;
  description: string;
  icon: string;
  accent: "blue" | "violet" | "emerald" | "amber";
  progress?: number;
}) {
  const colors = {
    blue: "text-blue-600 dark:text-blue-300",
    violet: "text-violet-600 dark:text-violet-300",
    emerald: "text-emerald-600 dark:text-emerald-300",
    amber: "text-amber-600 dark:text-amber-300",
  };

  return (
    <article className={panel}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {label}
        </p>

        <span className={`text-xl ${colors[accent]}`}>
          {icon}
        </span>
      </div>

      <p className="mt-4 break-words text-2xl font-bold">
        {value}
      </p>

      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {description}
      </p>

      {progress !== undefined && (
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
          <div
            className="h-full rounded-full bg-blue-600"
            style={{
              width: `${Math.min(
                100,
                Math.max(0, progress),
              )}%`,
            }}
          />
        </div>
      )}
    </article>
  );
}

const loadWorkspaceCached = cache(
  async (lang: string, id: string) => {
    // ============================================================
    // LOCALE AND AUTHENTICATION
    // ============================================================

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

    const {
      data: profile,
      error: profileError,
    } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", user.id)
      .single();

    if (
      profileError ||
      !profile ||
      !["admin", "client"].includes(profile.role)
    ) {
      redirect(`/${lang}/portal/dashboard`);
    }

    const isAdmin = profile.role === "admin";

    // ============================================================
    // NOTIFICATIONS
    // ============================================================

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
        "Failed to load project notifications:",
        notificationsResult.error.message,
      );
    }

    // ============================================================
    // PROJECT
    // ============================================================

    const {
      data: project,
      error: projectError,
    } = await supabase
      .from("projects")
      .select(
        "id, client_id, name, description, country, currency, status, starts_on, due_on, estimated_weeks, estimated_budget, project_type",
      )
      .eq("id", id)
      .maybeSingle();

    if (projectError || !project) {
      notFound();
    }

    // ============================================================
    // TASKS, CONTRACTS AND PAYMENTS
    // ============================================================

    const [
      tasksResult,
      contractsResult,
      paymentsResult,
    ] = await Promise.all([
      supabase
        .from("tasks")
        .select(
          "id, title, description, status, assigned_to, due_on, completed_at, completed_by",
        )
        .eq("project_id", project.id)
        .order("created_at", {
          ascending: false,
        }),

      supabase
        .from("contracts")
        .select("*")
        .eq("project_id", project.id)
        .order("version", {
          ascending: false,
        }),

      // ==========================================================
      // FINANCE UPDATE
      //
      // Keep the original payment query and add:
      // - project_id
      // - contract_id
      // - reference
      // - created_at
      //
      // These fields are required by the new finance dashboard.
      // ==========================================================

      supabase
        .from("payments")
        .select(
          "id, project_id, contract_id, amount, paid_on, method, reference, created_at",
        )
        .eq("project_id", project.id)
        .order("paid_on", {
          ascending: false,
        }),
    ]);

    // ============================================================
    // ADMIN-ONLY DATA
    // ============================================================

    const [
      membersResult,
      timeResult,
      clientResult,
    ] = isAdmin
      ? await Promise.all([
          supabase
            .from("project_members")
            .select("user_id, can_manage")
            .eq("project_id", project.id),

          supabase
            .from("time_entries")
            .select("id, user_id, hours, worked_on")
            .eq("project_id", project.id),

          supabase
            .from("clients")
            .select("business_name, contact_name, logo_path")
            .eq("id", project.client_id)
            .maybeSingle(),
        ])
      : [null, null, null];

    // ============================================================
    // CLIENT LOGO - PRIVATE STORAGE
    // ============================================================

    const clientLogoPath =
      clientResult?.data?.logo_path ?? null;

    let clientLogoUrl: string | null = null;

    if (isAdmin && clientLogoPath) {
      const expectedPrefix = `clients/${project.client_id}/`;

      const validLogoPath =
        clientLogoPath.startsWith(expectedPrefix) &&
        /^logo\.(png|jpg|jpeg|webp)$/i.test(
          clientLogoPath.slice(expectedPrefix.length),
        );

      if (validLogoPath) {
        const {
          data: signedLogo,
          error: logoError,
        } = await supabase.storage
          .from("ds-client-logos")
          .createSignedUrl(clientLogoPath, 60 * 30);

        if (logoError) {
          console.warn(
            "[Projects] Client logo unavailable:",
            logoError.message,
          );
        } else {
          clientLogoUrl = signedLogo?.signedUrl ?? null;
        }
      }
    }

    // ============================================================
    // NORMALIZED DATA
    // ============================================================

    const tasks = tasksResult.data ?? [];
    const contracts = contractsResult.data ?? [];
    const payments = paymentsResult.data ?? [];
    const members = membersResult?.data ?? [];
    const timeEntries = timeResult?.data ?? [];

    // ============================================================
    // TASK PROGRESS
    // ============================================================

    const completedTasks = tasks.filter(
      (task) => task.status === "done",
    ).length;

    const progress = tasks.length
      ? Math.round(
          (completedTasks / tasks.length) * 100,
        )
      : 0;

    // ============================================================
    // TIME TRACKING
    // ============================================================

    const totalHours = timeEntries.reduce(
      (sum, entry) => sum + Number(entry.hours),
      0,
    );

    // ============================================================
    // CONTRACTS AND PAYMENTS
    // ============================================================

    const totalPaid = payments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0,
    );

    const currentContract = contracts.find(
      (contract) => contract.status === "signed",
    );

    const contractTotal = currentContract
      ? Number(currentContract.total_amount)
      : null;

    const balance =
      contractTotal === null
        ? null
        : contractTotal - totalPaid;

    const paymentProgress =
      contractTotal !== null && contractTotal > 0
        ? Math.min(
            100,
            Math.max(
              0,
              (totalPaid / contractTotal) * 100,
            ),
          )
        : 0;

    // ============================================================
    // MEMBER PROFILES
    // ============================================================

    let memberProfiles: {
      id: string;
      full_name: string;
    }[] = [];

    if (isAdmin && members.length > 0) {
      const {
        data,
        error,
      } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in(
          "id",
          members.map((member) => member.user_id),
        );

      if (!error) {
        memberProfiles = data ?? [];
      }
    }

    // ============================================================
    // PROJECT PERMISSIONS
    // ============================================================

    const canManage =
      isAdmin &&
      members.some(
        (member) =>
          member.user_id === user.id &&
          member.can_manage === true,
      );

    // ============================================================
    // PROJECT ADDITIONAL CHARGES
    // Only authorized administrators can access this data.
    // ============================================================

    const additionalChargesResult = canManage
      ? await supabase
          .from("project_additional_charges")
          .select(
            "id, project_id, description, amount, status, created_by, created_at, voided_by, voided_at",
          )
          .eq("project_id", project.id)
          .order("created_at", {
            ascending: false,
          })
      : null;

    if (additionalChargesResult?.error) {
      console.error(
        "[Projects] Failed to load additional charges:",
        {
          projectId: project.id,
          code: additionalChargesResult.error.code,
          message: additionalChargesResult.error.message,
        },
      );
    }

    const hasAdditionalChargesError = Boolean(
      additionalChargesResult?.error,
    );

    const additionalCharges: ProjectAdditionalCharge[] =
      canManage && !hasAdditionalChargesError
        ? (
            additionalChargesResult?.data ?? []
          ).map((charge) => ({
            id: charge.id,
            project_id: charge.project_id,
            description: charge.description,
            amount: charge.amount,
            status:
              charge.status === "voided"
                ? "voided"
                : "active",
            created_by: charge.created_by,
            created_at: charge.created_at,
            voided_by: charge.voided_by,
            voided_at: charge.voided_at,
          }))
        : [];

    const activeAdditionalCharges =
      additionalCharges.filter(
        (charge) => charge.status === "active",
      );

    const voidedAdditionalCharges =
      additionalCharges.filter(
        (charge) => charge.status === "voided",
      );

    const estimatedBudget =
      project.estimated_budget === null
        ? null
        : Number(project.estimated_budget);

    const additionalChargesTotal =
      hasAdditionalChargesError
        ? null
        : activeAdditionalCharges.reduce(
            (sum, charge) =>
              sum + Number(charge.amount),
            0,
          );

    const updatedEstimatedBudget =
      estimatedBudget === null ||
      additionalChargesTotal === null
        ? null
        : estimatedBudget + additionalChargesTotal;

    // These are estimates, not recognized revenue.
    // Signed contract values remain independent.

    // ============================================================
    // CONTRACT WORKFLOWS
    // ============================================================

    const workflowResult = canManage
      ? await supabase.rpc(
          "ds_list_my_contract_workflows",
          {
            p_project_id: project.id,
          },
        )
      : null;

    const workflowInfo: Record<
      string,
      {
        stage: string;
        isMyTurn: boolean;
      }
    > = {};

    if (
      !workflowResult?.error &&
      Array.isArray(workflowResult?.data)
    ) {
      for (const entry of workflowResult.data) {
        if (
          entry &&
          typeof entry === "object" &&
          typeof entry.contract_id === "string" &&
          typeof entry.stage === "string"
        ) {
          workflowInfo[entry.contract_id] = {
            stage: entry.stage,
            isMyTurn:
              entry.is_my_turn === true,
          };
        }
      }
    }

    // ============================================================
    // FROZEN CONTRACT REVIEWS
    // ============================================================

    const reviewableIds = Object.entries(
      workflowInfo,
    )
      .filter(([, info]) =>
        [
          "awaiting_first_provider",
          "awaiting_second_provider",
          "awaiting_client",
          "signed",
        ].includes(info.stage),
      )
      .map(([contractId]) => contractId);

    const frozenReviewResult: {
      reviews: Record<string, FrozenReview>;
      failed: boolean;
    } =
      canManage && reviewableIds.length > 0
        ? await loadFrozenReviews(
            supabase,
            project.id,
            reviewableIds,
          )
        : {
            reviews: {},
            failed: false,
          };

    // ============================================================
    // CLIENT INVITATIONS
    // ============================================================

    const invitationsResult = canManage
      ? await supabase.rpc(
          "list_project_invitations",
          {
            p_project_id: project.id,
          },
        )
      : null;

    // ============================================================
    // TASK MEMBER OPTIONS
    // ============================================================

    const taskMembers = memberProfiles.map(
      (member) => ({
        id: member.id,
        full_name: member.full_name,
      }),
    );

    // ============================================================
    // FINANCIAL ERROR HANDLING
    // ============================================================

    const hasFinancialError =
      Boolean(contractsResult.error) ||
      Boolean(paymentsResult.error);

    const money = (amount: number) =>
      formatMoney(
        amount,
        project.currency,
        lang,
      );

    // ============================================================
    // PROJECT SHELL NOTIFICATIONS
    // ============================================================

    const shellNotifications = (
      notificationsResult.data ?? []
    ).map((item) => ({
      ...item,
      payload:
        item.payload &&
        typeof item.payload === "object" &&
        !Array.isArray(item.payload)
          ? (item.payload as {
              project_name?: string;
              actor_name?: string;
              task_title?: string;
              meeting_title?: string;
              assignee_name?: string | null;
              due_on?: string | null;
              status?: string;
              meeting_status?: string;
              confirmed_start_at?: string | null;
              confirmed_end_at?: string | null;
              proposal_id?: string;
              action_details?: {
                proposal_type?: string;
                result?: string;
              };
            })
          : null,
    }));

    // ============================================================
    // RETURN WORKSPACE
    // ============================================================

    return {
      lang,
      id,
      es,
      supabase,
      user,
      profile,
      isAdmin,

      notificationsResult,
      shellNotifications,

      project,

      tasksResult,
      contractsResult,
      paymentsResult,

      membersResult,
      timeResult,
      clientResult,

      clientLogoPath,
      clientLogoUrl,

      tasks,
      contracts,
      payments,
      members,
      timeEntries,

      completedTasks,
      progress,
      totalHours,

      totalPaid,
      currentContract,
      contractTotal,
      balance,
      paymentProgress,

      memberProfiles,
      canManage,

      workflowResult,
      workflowInfo,
      reviewableIds,
      frozenReviewResult,

      invitationsResult,
      taskMembers,

      hasFinancialError,
      money,

      // Project budget information
      estimatedBudget,
      projectType: project.project_type,

      // Additional services
      additionalChargesResult,
      additionalCharges,
      activeAdditionalCharges,
      voidedAdditionalCharges,
      additionalChargesTotal,
      updatedEstimatedBudget,
      hasAdditionalChargesError,
    };
  },
);

export async function loadProjectWorkspace({
  params,
}: Props) {
  const { lang, id } = await params;

  return loadWorkspaceCached(lang, id);
}
