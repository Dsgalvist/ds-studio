
"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  addProjectCharge,
  voidProjectCharge,
  type AdditionalChargeActionState,
} from "@/backend/projects/additional-charges-actions";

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

type Props = {
  lang: string;
  projectId: string;
  currency: string;
  estimatedBudget: number | null;
  charges: ProjectAdditionalCharge[];
  canManage: boolean;
  hasError?: boolean;
};

const cardStyle =
  "min-w-0 rounded-[22px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-6";

const inputStyle =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15 dark:border-white/10 dark:bg-[#151E2B] dark:text-white";

const initialState: AdditionalChargeActionState = {};

function formatAmount(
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

function formatTimestamp(value: string, lang: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(date);
}

function SubmitButton({
  pending,
  es,
}: {
  pending: boolean;
  es: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-wait disabled:opacity-60"
    >
      {pending
        ? es
          ? "Guardando..."
          : "Saving..."
        : es
          ? "Agregar adicional"
          : "Add charge"}
    </button>
  );
}

function VoidChargeForm({
  lang,
  projectId,
  charge,
  onSuccess,
}: {
  lang: string;
  projectId: string;
  charge: ProjectAdditionalCharge;
  onSuccess: () => void;
}) {
  const es = lang === "es";

  const [state, action, pending] = useActionState(
    voidProjectCharge,
    initialState,
  );

  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (state.success) {
      setConfirming(false);
      onSuccess();
    }
  }, [state.success, onSuccess]);

  return (
    <div className="shrink-0">
      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
        >
          {es ? "Anular" : "Void"}
        </button>
      ) : (
        <form action={action} className="space-y-2">
          <input type="hidden" name="lang" value={lang} />
          <input
            type="hidden"
            name="projectId"
            value={projectId}
          />
          <input
            type="hidden"
            name="chargeId"
            value={charge.id}
          />

          <p className="max-w-48 text-xs text-rose-700 dark:text-rose-300">
            {es
              ? "¿Confirmas la anulación? Se conservará el historial."
              : "Confirm voiding? The history will be preserved."}
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {pending
                ? es
                  ? "Anulando..."
                  : "Voiding..."
                : es
                  ? "Confirmar"
                  : "Confirm"}
            </button>

            <button
              type="button"
              disabled={pending}
              onClick={() => setConfirming(false)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium dark:border-white/10"
            >
              {es ? "Cancelar" : "Cancel"}
            </button>
          </div>
        </form>
      )}

      {state.error && (
        <p role="alert" className="mt-2 max-w-56 text-xs text-rose-600">
          {state.error}
        </p>
      )}
    </div>
  );
}

export default function AdditionalCharges({
  lang,
  projectId,
  currency,
  estimatedBudget,
  charges,
  canManage,
  hasError = false,
}: Props) {
  const es = lang === "es";
  const router = useRouter();

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [state, action, pending] = useActionState(
    addProjectCharge,
    initialState,
  );

  useEffect(() => {
    if (state.success) {
      setDescription("");
      setAmount("");
      setShowForm(false);
      router.refresh();
    }
  }, [state.success, router]);

  const activeCharges = charges.filter(
    (charge) => charge.status === "active",
  );

  const voidedCharges = charges.filter(
    (charge) => charge.status === "voided",
  );

  const additionalTotal = activeCharges.reduce(
    (sum, charge) => sum + Number(charge.amount),
    0,
  );

  const updatedBudget =
    estimatedBudget === null
      ? null
      : estimatedBudget + additionalTotal;

  const money = (value: number) =>
    formatAmount(value, currency, lang);

  return (
    <section className={cardStyle}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
            {es
              ? "Presupuesto y servicios adicionales"
              : "Budget and additional services"}
          </h2>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "Control de presupuesto previo a la formalización contractual."
              : "Budget tracking before contractual formalization."}
          </p>
        </div>

        {canManage && !hasError && (
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-violet-50 px-4 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-300"
          >
            <span aria-hidden="true">
              {showForm ? "×" : "+"}
            </span>
            {showForm
              ? es
                ? "Cerrar"
                : "Close"
              : es
                ? "Agregar servicio"
                : "Add service"}
          </button>
        )}
      </div>

      {hasError ? (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {es
            ? "No se pudieron cargar los adicionales. No se mostrará un total incompleto."
            : "Additional charges could not be loaded. An incomplete total will not be displayed."}
        </p>
      ) : (
        <>
          {/* BUDGET SUMMARY */}

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {es
                  ? "Presupuesto inicial"
                  : "Initial budget"}
              </p>

              <p className="mt-3 break-words text-xl font-semibold">
                {estimatedBudget === null
                  ? "—"
                  : money(estimatedBudget)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {es
                  ? "Adicionales activos"
                  : "Active additions"}
              </p>

              <p className="mt-3 break-words text-xl font-semibold text-violet-600 dark:text-violet-400">
                +{money(additionalTotal)}
              </p>
            </div>

            <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 dark:border-violet-500/30 dark:bg-violet-500/10">
              <p className="text-xs text-violet-700 dark:text-violet-300">
                {es
                  ? "Presupuesto actualizado"
                  : "Updated budget"}
              </p>

              <p className="mt-3 break-words text-xl font-semibold text-violet-700 dark:text-violet-300">
                {updatedBudget === null
                  ? "—"
                  : money(updatedBudget)}
              </p>
            </div>
          </div>

          {estimatedBudget === null && (
            <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
              {es
                ? "Este proyecto no tiene presupuesto inicial registrado. Los adicionales se muestran por separado."
                : "This project has no initial budget. Additional charges are shown separately."}
            </p>
          )}

          {/* ADD FORM */}

          {canManage && showForm && (
            <form
              action={action}
              className="mt-6 rounded-2xl border border-violet-200 bg-violet-50/50 p-5 dark:border-violet-500/20 dark:bg-violet-500/5"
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

              <h3 className="text-sm font-semibold">
                {es
                  ? "Nuevo servicio adicional"
                  : "New additional service"}
              </h3>

              <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
                <div>
                  <label
                    htmlFor="charge-description"
                    className="mb-2 block text-sm font-medium"
                  >
                    {es
                      ? "Descripción del servicio"
                      : "Service description"}
                  </label>

                  <input
                    id="charge-description"
                    name="description"
                    value={description}
                    onChange={(event) =>
                      setDescription(event.target.value)
                    }
                    required
                    minLength={3}
                    maxLength={250}
                    className={inputStyle}
                    placeholder={
                      es
                        ? "Configuración de reseñas de Google"
                        : "Google Reviews setup"
                    }
                  />
                </div>

                <div>
                  <label
                    htmlFor="charge-amount"
                    className="mb-2 block text-sm font-medium"
                  >
                    {es ? "Importe" : "Amount"} ({currency})
                  </label>

                  <input
                    id="charge-amount"
                    name="amount"
                    type="number"
                    min="0.01"
                    max="9999999999999.99"
                    step="0.01"
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) =>
                      setAmount(event.target.value)
                    }
                    required
                    className={inputStyle}
                    placeholder="500.00"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <SubmitButton pending={pending} es={es} />

                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium dark:border-white/10"
                >
                  {es ? "Cancelar" : "Cancel"}
                </button>
              </div>

              {state.error && (
                <p
                  role="alert"
                  className="mt-3 text-sm text-rose-600 dark:text-rose-300"
                >
                  {state.error}
                </p>
              )}
            </form>
          )}

          {state.success && !showForm && (
            <p
              role="status"
              className="mt-4 text-sm text-emerald-600 dark:text-emerald-400"
            >
              {state.success}
            </p>
          )}

          {/* ACTIVE CHARGES */}

          <div className="mt-7 border-t border-slate-100 pt-5 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">
                {es
                  ? "Servicios adicionales activos"
                  : "Active additional services"}
              </h3>

              <span className="text-xs text-slate-500 dark:text-slate-400">
                {activeCharges.length}{" "}
                {es ? "registrados" : "registered"}
              </span>
            </div>

            {activeCharges.length === 0 ? (
              <div className="mt-4 rounded-xl bg-slate-50 px-4 py-7 text-center dark:bg-white/5">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {es
                    ? "Todavía no hay servicios adicionales."
                    : "No additional services yet."}
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-white/10">
                {activeCharges.map((charge) => (
                  <div
                    key={charge.id}
                    className="flex flex-wrap items-start justify-between gap-4 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold">
                        {charge.description}
                      </p>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {formatTimestamp(
                          charge.created_at,
                          lang,
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-semibold text-violet-600 dark:text-violet-400">
                        +{money(Number(charge.amount))}
                      </span>

                      {canManage && (
                        <VoidChargeForm
                          lang={lang}
                          projectId={projectId}
                          charge={charge}
                          onSuccess={() => router.refresh()}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* VOIDED HISTORY */}

          {voidedCharges.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-5 dark:border-white/10">
              <h3 className="text-sm font-semibold">
                {es
                  ? "Historial de anulaciones"
                  : "Voided charges history"}
              </h3>

              <div className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
                {voidedCharges.map((charge) => (
                  <div
                    key={charge.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3 opacity-70"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm line-through">
                        {charge.description}
                      </p>

                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {es ? "Anulado" : "Voided"} ·{" "}
                        {charge.voided_at
                          ? formatTimestamp(
                              charge.voided_at,
                              lang,
                            )
                          : "—"}
                      </p>
                    </div>

                    <span className="text-sm font-medium line-through">
                      {money(Number(charge.amount))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CONTRACT NOTICE */}

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
              {es
                ? "Los adicionales modifican únicamente el presupuesto estimado. No alteran automáticamente contratos firmados, pagos recibidos ni saldos pendientes. Los cambios contractuales deben formalizarse por separado."
                : "Additional charges only update the estimated budget. They do not automatically change signed contracts, received payments or outstanding balances. Contract changes must be formalized separately."}
            </p>
          </div>
        </>
      )}
    </section>
  );
}
