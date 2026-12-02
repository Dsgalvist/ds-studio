
"use client";

import {
  useActionState,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";

import {
  voidProjectCharge,
  type AdditionalChargeActionState,
} from "@/backend/projects/additional-charges-actions";

import type {
  AdditionalCharge,
} from "@/backend/finance/types";

import {
  formatFinanceMoney,
} from "@/backend/finance/calculations";

type Props = {
  projectId: string;
  currency: string;
  lang: "es" | "en";
  charges: AdditionalCharge[];
};

type ChargeRowProps = {
  charge: AdditionalCharge;
  projectId: string;
  currency: string;
  lang: "es" | "en";
};

const initialState: AdditionalChargeActionState = {};

function ChargeRow({
  charge,
  projectId,
  currency,
  lang,
}: ChargeRowProps) {
  const es = lang === "es";
  const router = useRouter();

  const [confirming, setConfirming] = useState(false);

  const [state, action, pending] = useActionState(
    voidProjectCharge,
    initialState,
  );

  useEffect(() => {
    if (!state.success) return;

    setConfirming(false);
    router.refresh();
  }, [state.success, router]);

  const date = new Date(charge.created_at);

  const formattedDate = Number.isNaN(date.getTime())
    ? charge.created_at
    : new Intl.DateTimeFormat(
        es ? "es-CO" : "en-CA",
        {
          dateStyle: "medium",
          timeStyle: "short",
        },
      ).format(date);

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 py-4">
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold">
          {charge.description}
        </p>

        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {formattedDate}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold text-violet-600 dark:text-violet-400">
          +
          {formatFinanceMoney(
            Number(charge.amount),
            currency,
            lang,
          )}
        </span>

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

            <input
              type="hidden"
              name="lang"
              value={lang}
            />

            <p className="max-w-52 text-xs text-rose-600 dark:text-rose-300">
              {es
                ? "¿Confirmas la anulación? Se conservará el historial."
                : "Confirm voiding? The history will be retained."}
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={pending}
                className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:cursor-wait disabled:opacity-60"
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
      </div>

      {state.error && (
        <p
          role="alert"
          className="w-full text-xs text-rose-600 dark:text-rose-300"
        >
          {state.error}
        </p>
      )}
    </div>
  );
}

export default function AdditionalServices({
  projectId,
  currency,
  lang,
  charges,
}: Props) {
  const es = lang === "es";

  const activeCharges = charges.filter(
    (charge) => charge.status === "active",
  );

  return (
    <section aria-label={
      es
        ? "Servicios adicionales activos"
        : "Active additional services"
    }>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">
          {es
            ? "Servicios adicionales activos"
            : "Active additional services"}
        </h3>

        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">
          {activeCharges.length}
        </span>
      </div>

      {activeCharges.length === 0 ? (
        <div className="mt-4 rounded-xl bg-slate-50 px-4 py-7 text-center text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">
          {es
            ? "No hay servicios adicionales activos."
            : "No active additional services."}
        </div>
      ) : (
        <div className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
          {activeCharges.map((charge) => (
            <ChargeRow
              key={charge.id}
              charge={charge}
              projectId={projectId}
              currency={currency}
              lang={lang}
            />
          ))}
        </div>
      )}
    </section>
  );
}
