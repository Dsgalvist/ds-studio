
import type {
  AdditionalCharge,
} from "@/backend/finance/types";

import {
  formatFinanceMoney,
} from "@/backend/finance/calculations";

type Props = {
  charges: AdditionalCharge[];
  currency: string;
  lang: "es" | "en";
};

function formatVoidDate(
  value: string | null,
  lang: "es" | "en",
): string {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(
    lang === "es" ? "es-CO" : "en-CA",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(date);
}

export default function VoidHistory({
  charges,
  currency,
  lang,
}: Props) {
  const es = lang === "es";

  const voidedCharges = charges
    .filter((charge) => charge.status === "voided")
    .sort((a, b) =>
      (b.voided_at ?? "").localeCompare(
        a.voided_at ?? "",
      ),
    );

  return (
    <section
      aria-label={
        es
          ? "Historial de anulaciones"
          : "Voided services history"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">
          {es
            ? "Historial de anulaciones"
            : "Voided services history"}
        </h3>

        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-white/10 dark:text-slate-300">
          {voidedCharges.length}
        </span>
      </div>

      {voidedCharges.length === 0 ? (
        <div className="mt-4 rounded-xl bg-slate-50 px-4 py-7 text-center dark:bg-white/5">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "No hay servicios adicionales anulados."
              : "No additional services have been voided."}
          </p>
        </div>
      ) : (
        <div className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
          {voidedCharges.map((charge) => (
            <div
              key={charge.id}
              className="flex flex-wrap items-start justify-between gap-4 py-4"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium text-slate-500 line-through dark:text-slate-400">
                  {charge.description}
                </p>

                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {es ? "Anulado el" : "Voided on"}{" "}
                  {formatVoidDate(
                    charge.voided_at,
                    lang,
                  )}
                </p>

                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  {es
                    ? "Registrado originalmente:"
                    : "Originally registered:"}{" "}
                  {formatVoidDate(
                    charge.created_at,
                    lang,
                  )}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-2">
                <span className="text-sm font-semibold text-slate-500 line-through dark:text-slate-400">
                  {formatFinanceMoney(
                    Number(charge.amount),
                    currency,
                    lang,
                  )}
                </span>

                <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                  {es ? "Anulado" : "Voided"}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
