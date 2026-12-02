
"use client";

import { useActionState } from "react";
import {
  inviteClient,
  revokeInvitation,
} from "@/backend/invitations/actions";

type Invitation = {
  id: string;
  email: string;
  status: string;
  created_at: string;
  claimed_at: string | null;
};

type Props = {
  lang: string;
  projectId: string;
  invitations: Invitation[];
};

export default function ClientInvitations({
  lang,
  projectId,
  invitations,
}: Props) {
  const es = lang === "es";

  const [inviteState, inviteAction, invitePending] =
    useActionState(inviteClient, {});

  const [revokeState, revokeAction, revokePending] =
    useActionState(revokeInvitation, {});

  return (
    <section className="min-w-0 rounded-3xl border border-white/10 bg-linear-to-br from-[#111820] via-[#0d141c] to-[#0b1118] p-5 text-white sm:p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold">
          {es ? "Acceso de clientes" : "Client access"}
        </h2>

        <p className="mt-1 text-xs text-white/50">
          {es
            ? "Invita a un cliente a este proyecto mediante su correo verificado."
            : "Invite a client to this project using their verified email."}
        </p>
      </div>

      <form
        action={inviteAction}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <input type="hidden" name="lang" value={lang} />
        <input
          type="hidden"
          name="projectId"
          value={projectId}
        />

        <label className="flex-1 text-xs text-white/60">
          {es ? "Correo del cliente" : "Client email"}

          <input
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            placeholder="client@example.com"
            className="mt-2 w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-blue-400"
          />
        </label>

        <button
          disabled={invitePending}
          type="submit"
          className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {invitePending
            ? es
              ? "Guardando…"
              : "Saving…"
            : es
              ? "Crear invitación"
              : "Create invitation"}
        </button>
      </form>

      {inviteState.error && (
        <p role="alert" className="mt-3 text-sm text-rose-300">
          {inviteState.error}
        </p>
      )}

      {inviteState.success && (
        <p
          role="status"
          className="mt-3 text-sm text-emerald-300"
        >
          {inviteState.success}
        </p>
      )}

      <p className="mt-3 text-xs text-amber-200/80">
        {es
          ? "Esto guarda la invitación, pero todavía no envía un correo automático."
          : "This saves the invitation but does not send an automatic email yet."}
      </p>

      <div className="mt-6 space-y-3 border-t border-white/10 pt-5">
        <h3 className="text-sm font-semibold">
          {es
            ? "Invitaciones registradas"
            : "Recorded invitations"}{" "}
          ({invitations.length})
        </h3>

        {invitations.length === 0 ? (
          <p className="text-sm text-white/40">
            {es
              ? "No hay invitaciones."
              : "No invitations yet."}
          </p>
        ) : (
          invitations.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/2.5 p-4"
            >
              <div className="min-w-0">
                <p className="break-all text-sm font-medium">
                  {inv.email}
                </p>

                <p className="mt-1 text-xs text-white/45">
                  {inv.status === "pending"
                    ? es
                      ? "Pendiente"
                      : "Pending"
                    : inv.status === "claimed"
                      ? es
                        ? "Aceptada"
                        : "Claimed"
                      : es
                        ? "Revocada"
                        : "Revoked"}
                </p>
              </div>

              {inv.status !== "revoked" && (
                <form action={revokeAction}>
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

                  <input
                    type="hidden"
                    name="invitationId"
                    value={inv.id}
                  />

                  <button
                    type="submit"
                    disabled={revokePending}
                    className="rounded-lg border border-rose-400/25 px-3 py-2 text-xs text-rose-300 hover:bg-rose-400/10 disabled:opacity-50"
                  >
                    {es ? "Revocar" : "Revoke"}
                  </button>
                </form>
              )}
            </div>
          ))
        )}

        {revokeState.error && (
          <p role="alert" className="text-sm text-rose-300">
            {revokeState.error}
          </p>
        )}

        {revokeState.success && (
          <p
            role="status"
            className="text-sm text-emerald-300"
          >
            {revokeState.success}
          </p>
        )}
      </div>
    </section>
  );
}
