"use client";

import { useActionState } from "react";

import {
  UserPlus,
  UserMinus,
  UserCheck,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

import {
  inviteClient,
  revokeProjectMember,
  reactivateProjectMember,
  type InvitationActionState,
} from "@/backend/invitations/actions";

import { assignProjectAdmin } from "@/backend/projects/assign-admin";

type Operation =
  | "assignAdmin"
  | "assign"
  | "revoke"
  | "reactivate";

type Props = {
  lang: string;
  projectId: string;
  userId?: string;
  operation: Operation;
};

const initialState: InvitationActionState = {};

const actions = {
  assign: inviteClient,
  assignAdmin: assignProjectAdmin,
  revoke: revokeProjectMember,
  reactivate: reactivateProjectMember,
};

export default function MemberAccessForm({
  lang,
  projectId,
  userId,
  operation,
}: Props) {
  const es = lang === "es";

  const [state, formAction, pending] =
    useActionState(
      actions[operation],
      initialState,
    );

  const configuration = {
    assignAdmin: { label: es ? "Agregar al proyecto" : "Add to project", pendingLabel: es ? "Asignando..." : "Assigning...", icon: UserPlus, buttonClass: "bg-blue-600 text-white hover:bg-blue-700" },
    assign: {
      label: es
        ? "Invitar o asignar miembro"
        : "Invite or assign member",
      pendingLabel: es
        ? "Asignando..."
        : "Assigning...",
      icon: UserPlus,
      buttonClass:
        "bg-blue-600 text-white hover:bg-blue-700",
    },
    revoke: {
      label: es
        ? "Revocar acceso"
        : "Revoke access",
      pendingLabel: es
        ? "Revocando..."
        : "Revoking...",
      icon: UserMinus,
      buttonClass:
        "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20",
    },
    reactivate: {
      label: es
        ? "Reactivar acceso"
        : "Reactivate access",
      pendingLabel: es
        ? "Reactivando..."
        : "Reactivating...",
      icon: UserCheck,
      buttonClass:
        "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20",
    },
  };

  const config = configuration[operation];

  const ActionIcon = config.icon;

  return (
    <form
      action={formAction}
      className="min-w-0 space-y-3"
      onSubmit={(event) => {
        if (operation === "revoke") {
          const confirmed = window.confirm(
            es
              ? "¿Deseas revocar el acceso de este miembro al proyecto?"
              : "Do you want to revoke this member's access to the project?",
          );

          if (!confirmed) {
            event.preventDefault();
          }
        }
      }}
    >
      <input
        type="hidden"
        name="lang"
        value={lang}
      />

      <input
        type="hidden"
        name="projectId"
        value={projectId}
      />

      {operation === "assign" ? (
        <>
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
            {es
              ? "Correo electrónico"
              : "Email address"}
          </span>

          <input
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="off"
            spellCheck={false}
            disabled={pending}
            placeholder="client@example.com"
            className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 disabled:opacity-60 dark:border-white/10 dark:bg-[#101826] dark:text-white"
          />
        </label>
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
            {es ? "Nombre completo (para cuentas nuevas)" : "Full name (for new accounts)"}
          </span>
          <input name="fullName" maxLength={200} autoComplete="name" disabled={pending}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-white/10 dark:bg-[#101826] dark:text-white" />
        </label>
        </>
      ) : (
        <input
          type="hidden"
          name="userId"
          value={userId ?? ""}
        />
      )}

      {state.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />

          <p>{state.error}</p>
        </div>
      )}

      {state.success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />

          <p>{state.success}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={
          pending ||
          (operation !== "assign" && !userId)
        }
        className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
          operation === "assign"
            ? ""
            : "w-full"
        } ${config.buttonClass}`}
      >
        {pending ? (
          <LoaderCircle className="h-4 w-4 animate-spin" />
        ) : (
          <ActionIcon className="h-4 w-4" />
        )}

        {pending
          ? config.pendingLabel
          : config.label}
      </button>
    </form>
  );
}
