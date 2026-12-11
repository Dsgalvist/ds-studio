import "server-only";

import type { ReactNode } from "react";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";

import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

import type { Database } from "@/shared/types/database.types";

export type Props = {
  params: Promise<{
    lang: string;
    id: string;
  }>;
};

export type Project =
  Database["public"]["Tables"]["projects"]["Row"];

export type Company =
  Database["public"]["Tables"]["companies"]["Row"];

export type ProjectMember =
  Database["public"]["Functions"]["ds_get_project_members"]["Returns"][number];

export type ProjectFinanceSummary =
  Database["public"]["Functions"]["ds_get_project_finance_summary"]["Returns"][number];

export type ProjectService =
  Database["public"]["Functions"]["ds_get_project_services"]["Returns"][number];

export type ProjectPayment =
  Database["public"]["Functions"]["ds_get_project_payments"]["Returns"][number];

export type ProjectTimeSummary =
  Database["public"]["Functions"]["ds_get_project_time_summary"]["Returns"][number];

export type ProjectProgress =
  Database["public"]["Functions"]["ds_get_project_progress"]["Returns"][number];

export type ProjectNotification =
  Database["public"]["Functions"]["ds_get_project_notifications"]["Returns"][number];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ============================================================
// SHARED VISUAL UTILITIES
// ============================================================

export const panel =
  "min-w-0 rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-6";

export const statusLabels: Record<
  string,
  { en: string; es: string }
> = {
  lead: {
    en: "Lead",
    es: "Prospecto",
  },
  pending: {
    en: "Pending",
    es: "Pendiente",
  },
  active: {
    en: "Active",
    es: "Activo",
  },
  on_hold: {
    en: "On hold",
    es: "En pausa",
  },
  completed: {
    en: "Completed",
    es: "Completado",
  },
  cancelled: {
    en: "Cancelled",
    es: "Cancelado",
  },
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
      maximumFractionDigits: 2,
    },
  ).format(amount);
}

export function formatDate(
  date: string | null,
  lang: string,
) {
  if (!date) return "—";

  const parsed = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? `${date}T12:00:00Z`
      : date,
  );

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
  icon: ReactNode;
  title: string;
  subtitle: string;
  accent?: "blue" | "emerald" | "violet" | "amber";
}) {
  const colors = {
    blue:
      "bg-blue-500/10 text-blue-700 dark:text-blue-300",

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
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl ${colors[accent]}`}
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
  icon: ReactNode;
  accent: "blue" | "violet" | "emerald" | "amber";
  progress?: number;
}) {
  const colors = {
    blue:
      "text-blue-600 dark:text-blue-300",

    violet:
      "text-violet-600 dark:text-violet-300",

    emerald:
      "text-emerald-600 dark:text-emerald-300",

    amber:
      "text-amber-600 dark:text-amber-300",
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
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(
            100,
            Math.max(0, progress),
          )}
          className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
        >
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

// ============================================================
// PROJECT WORKSPACE
// ============================================================

const loadWorkspaceCached = cache(
  async (requestedLang: string, id: string) => {
    if (!isLocale(requestedLang)) {
      redirect("/en/portal/login");
    }

    const lang = requestedLang;
    const es = lang === "es";

    if (!UUID_RE.test(id)) {
      notFound();
    }

    const supabase = await createClient();

    // ========================================================
    // AUTHENTICATION
    // ========================================================

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      redirect(`/${lang}/portal/login`);
    }

    // ========================================================
    // AUTHORIZATION
    // ========================================================

    const [
      verificationResult,
      roleResult,
      membershipResult,
      adminAccessResult,
    ] = await Promise.all([
      supabase.rpc("ds_is_verified_user"),

      supabase.rpc("ds_current_role"),

      supabase.rpc("ds_is_project_member", {
        p_project_id: id,
      }),

      supabase.rpc("ds_is_project_admin", {
        p_project_id: id,
      }),
    ]);

    if (
      verificationResult.error ||
      verificationResult.data !== true ||
      roleResult.error
    ) {
      notFound();
    }

    if (
      membershipResult.error ||
      membershipResult.data !== true ||
      adminAccessResult.error
    ) {
      notFound();
    }

    const role = roleResult.data;

    if (role !== "admin" && role !== "client") {
      notFound();
    }

    const isAdmin = role === "admin";

    const canManage =
      isAdmin && adminAccessResult.data === true;

    if (isAdmin && !canManage) {
      notFound();
    }

    // ========================================================
    // PROJECT AND PROFILE
    // ========================================================

    const [projectResult, profileResult] =
      await Promise.all([
        supabase
          .from("projects")
          .select("*")
          .eq("id", id)
          .maybeSingle(),

        supabase
          .from("profiles")
          .select("id, full_name, role, avatar_url")
          .eq("id", user.id)
          .single(),
      ]);

    if (
      projectResult.error ||
      !projectResult.data ||
      profileResult.error ||
      !profileResult.data
    ) {
      notFound();
    }

    const project: Project = projectResult.data;
    const profile = profileResult.data;

    // ========================================================
    // AUTHORIZED PROJECT DATA
    // ========================================================

    const [
      companyResult,
      membersResult,
      tasksResult,
      progressResult,
      financeResult,
      servicesResult,
      paymentsResult,
      timeResult,
      meetingsResult,
      deliveriesResult,
      deliverySummaryResult,
      notificationsResult,
    ] = await Promise.all([
      supabase
        .from("companies")
        .select("*")
        .eq("id", project.company_id)
        .maybeSingle(),

      supabase.rpc("ds_get_project_members", {
        p_project_id: id,
      }),

      supabase
        .from("tasks")
        .select("*")
        .eq("project_id", id)
        .order("created_at", {
          ascending: false,
        }),

      supabase.rpc("ds_get_project_progress", {
        p_project_id: id,
      }),

      supabase.rpc("ds_get_project_finance_summary", {
        p_project_id: id,
      }),

      supabase.rpc("ds_get_project_services", {
        p_project_id: id,
      }),

      supabase.rpc("ds_get_project_payments", {
        p_project_id: id,
      }),

      supabase.rpc("ds_get_project_time_summary", {
        p_project_id: id,
      }),

      supabase.rpc("ds_get_project_meetings", {
        p_project_id: id,
      }),

      supabase.rpc("ds_get_project_deliveries", {
        p_project_id: id,
      }),

      supabase.rpc("ds_get_project_delivery_summary", {
        p_project_id: id,
      }),

      supabase.rpc("ds_get_project_notifications", {
        p_project_id: id,
        p_limit: 25,
        p_unread_only: false,
      }),
    ]);

    // ========================================================
    // NORMALIZED DATA
    // ========================================================

    const company: Company | null =
      companyResult.error
        ? null
        : companyResult.data;

    const members: ProjectMember[] =
      membersResult.data ?? [];

    const signAvatar = async (id: string, path: string | null) => {
      if (!path || !path.startsWith(`${id}/`) || !UUID_RE.test(id) || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(path)) return null;
      const result = await supabase.storage.from("ds-profile-avatars").createSignedUrl(path, 300);
      return result.data?.signedUrl ?? null;
    };
    const profileAvatarUrl = await signAvatar(user.id, profile.avatar_url);
    const memberAvatars = Object.fromEntries(await Promise.all(members.map(async m => [m.user_id, await signAvatar(m.user_id, m.avatar_url)] as const)));
    const availableResult = canManage ? await supabase.rpc("ds_list_project_admin_directory") : null;
    const availableAdmins = await Promise.all((availableResult?.data ?? []).filter(a => !members.some(m => m.user_id === a.id)).map(async a => ({id: a.id, full_name: a.full_name, avatarUrl: await signAvatar(a.id, a.avatar_url)})));
    const tasks = tasksResult.data ?? [];

    const progressSummary: ProjectProgress | null =
      progressResult.error
        ? null
        : progressResult.data?.[0] ?? null;

    const finance: ProjectFinanceSummary | null =
      financeResult.error
        ? null
        : financeResult.data?.[0] ?? null;

    const services: ProjectService[] =
      servicesResult.data ?? [];

    const payments: ProjectPayment[] =
      paymentsResult.data ?? [];

    const timeSummary: ProjectTimeSummary | null =
      timeResult.error
        ? null
        : timeResult.data?.[0] ?? null;

    const meetings = meetingsResult.data ?? [];

    const deliveries = deliveriesResult.data ?? [];

    const deliverySummary =
      deliverySummaryResult.error
        ? null
        : deliverySummaryResult.data?.[0] ?? null;

    const notifications: ProjectNotification[] =
      notificationsResult.data ?? [];

    // ========================================================
    // PRIVATE COMPANY LOGO
    // ========================================================

    let companyLogoUrl: string | null = null;

    if (company?.logo_url) {
      const parts = company.logo_url.split("/");

      const validPath =
        parts.length === 2 &&
        parts[0] === company.id &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/.test(
          parts[1],
        );

      if (validPath) {
        const signedResult = await supabase.storage
          .from("ds-company-logos")
          .createSignedUrl(company.logo_url, 300);

        if (!signedResult.error) {
          companyLogoUrl =
            signedResult.data?.signedUrl ?? null;
        } else {
          console.warn(
            "[ProjectWorkspace] Company logo unavailable:",
            signedResult.error.message,
          );
        }
      }
    }

    // ========================================================
    // ADMINISTRATIVE TIME ENTRIES
    // ========================================================

    const timeEntriesResult = canManage
      ? await supabase.rpc(
          "ds_get_project_time_entries",
          {
            p_project_id: id,
          },
        )
      : null;

    const timeEntries =
      timeEntriesResult?.data ?? [];

    // ========================================================
    // TASK ASSIGNMENT OPTIONS
    // ========================================================

    const taskMembers = members
      .filter(
        (member) =>
          member.is_active &&
          member.role === "admin",
      )
      .map((member) => ({
        id: member.user_id,
        full_name: member.full_name,
      }));

    // ========================================================
    // ERROR HANDLING
    // ========================================================

    const errors = {
      company:
        companyResult.error?.message ??
        (!company ? "Company unavailable" : null),

      members:
        membersResult.error?.message ?? null,

      tasks:
        tasksResult.error?.message ?? null,

      progress:
        progressResult.error?.message ??
        (!progressSummary
          ? "Progress summary unavailable"
          : null),

      finance:
        financeResult.error?.message ??
        (!finance
          ? "Finance summary unavailable"
          : null),

      services:
        servicesResult.error?.message ?? null,

      payments:
        paymentsResult.error?.message ?? null,

      time:
        timeResult.error?.message ??
        (!timeSummary
          ? "Time summary unavailable"
          : null),

      timeEntries:
        timeEntriesResult?.error?.message ?? null,

      meetings:
        meetingsResult.error?.message ?? null,

      deliveries:
        deliveriesResult.error?.message ?? null,

      deliverySummary:
        deliverySummaryResult.error?.message ??
        (!deliverySummary
          ? "Delivery summary unavailable"
          : null),

      notifications:
        notificationsResult.error?.message ?? null,
    };

    const hasFinancialError = Boolean(
      errors.finance ||
      errors.services ||
      errors.payments,
    );

    const money = (amount: number) =>
      formatMoney(
        amount,
        project.currency,
        lang,
      );

    // ========================================================
    // RETURN WORKSPACE
    // ========================================================

    return {
      lang,
      id,
      es,

      user,
      profile,
      profileAvatarUrl,
      memberAvatars,
      availableAdmins,
      availableAdminsError: availableResult?.error?.message ?? null,
      role,
      isAdmin,
      canManage,

      project,
      company,
      companyLogoUrl,

      members,
      tasks,
      taskMembers,

      progressSummary,

      progress:
        progressSummary?.completion_percentage ?? null,

      completedTasks:
        progressSummary?.completed_tasks ?? null,

      finance,
      services,
      payments,

      timeSummary,
      timeEntries,

      totalHours:
        timeSummary?.total_hours ?? null,

      meetings,
      deliveries,
      deliverySummary,

      notifications,

      errors,
      hasFinancialError,
      money,
    };
  },
);

// ============================================================
// PUBLIC SERVER-SIDE LOADER
// ============================================================

export async function loadProjectWorkspace({
  params,
}: Props) {
  const { lang, id } = await params;

  return loadWorkspaceCached(lang, id);
}

export type ProjectWorkspace = Awaited<
  ReturnType<typeof loadProjectWorkspace>
>;
