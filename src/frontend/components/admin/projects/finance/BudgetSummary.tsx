
import {
  formatFinanceMoney,
} from "@/backend/finance/calculations";

import type {
  FinanceSummary,
  FinanceLanguage,
} from "@/backend/finance/types";

type Props = {
  summary: FinanceSummary;
  currency: string;
  lang: FinanceLanguage;
};

function clampProgress(value: number | null): number {
  if (value === null || !Number.isFinite(value)) {
    return 0;
  }

  return Math.min(100, Math.max(0, value));
}

export default function BudgetSummary({
  summary,
  currency,
  lang,
}: Props) {
  const es = lang === "es";

  const money = (value: number | null): string => {
    if (value === null || !Number.isFinite(value)) {
      return "—";
    }

    return formatFinanceMoney(value, currency, lang);
  };

  const estimatedProgress =
    summary.estimatedPaymentProgress;

  const visualProgress =
    clampProgress(estimatedProgress);

  const contractualProgress =
    summary.contractualPaymentProgress;

  const cards = [
    {
      key: "initial",
      label: es ? "Presupuesto inicial" : "Initial budget",
      value: money(summary.initialBudget),
      color: "",
    },
    {
      key: "additions",
      label: es ? "Adicionales activos" : "Active additions",
      value: `+${money(summary.additionsTotal)}`,
      color: "text-violet-600 dark:text-violet-400",
    },
    {
      key: "updated",
      label: es ? "Presupuesto actualizado" : "Updated budget",
      value: money(summary.updatedBudget),
      color: "text-violet-600 dark:text-violet-400",
    },
    {
      key: "paid",
      label: es ? "Pagos recibidos" : "Payments received",
      value: money(summary.totalPaid),
      color: "text-emerald-600 dark:text-emerald-400",
    },
    {
      key: "balance",
      label: es
        ? "Saldo pendiente estimado"
        : "Estimated outstanding balance",
      value: money(summary.estimatedBalance),
      color: "",
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.key}
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.02]"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {card.label}
            </p>

            <p
              className={`mt-3 break-words text-xl font-semibold tabular-nums sm:text-2xl ${card.color}`}
            >
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">
            {es ? "Progreso de pagos" : "Payment progress"}
          </h3>

          <span className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {estimatedProgress === null ||
            !Number.isFinite(estimatedProgress)
              ? "—"
              : `${estimatedProgress.toFixed(1)}%`}
          </span>
        </div>

        <div
          className="h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
          role="progressbar"
          aria-label={
            es
              ? "Progreso de pagos estimado"
              : "Estimated payment progress"
          }
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={
            estimatedProgress === null ||
            !Number.isFinite(estimatedProgress)
              ? undefined
              : visualProgress
          }
          aria-valuetext={
            estimatedProgress === null ||
            !Number.isFinite(estimatedProgress)
              ? es
                ? "No disponible"
                : "Unavailable"
              : `${estimatedProgress.toFixed(1)}%`
          }
        >
          <div
            className="h-full rounded-full bg-emerald-500 transition-all"
            style={{
              width: `${visualProgress}%`,
            }}
          />
        </div>

        <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
          {es
            ? "Progreso calculado sobre el presupuesto estimado actualizado. Los contratos firmados no se modifican automáticamente."
            : "Progress calculated against the updated estimated budget. Signed contracts are not automatically modified."}
        </p>

        {estimatedProgress !== null &&
          Number.isFinite(estimatedProgress) &&
          estimatedProgress > 100 && (
            <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
              {es
                ? "Los pagos registrados superan el presupuesto estimado."
                : "Recorded payments exceed the estimated budget."}
            </p>
          )}
      </div>

      {summary.contractTotal !== null && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
          <h3 className="text-sm font-semibold">
            {es
              ? "Referencia contractual"
              : "Contract reference"}
          </h3>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {es ? "Valor contractual" : "Contract value"}
              </p>

              <p className="mt-1 break-words text-lg font-semibold tabular-nums">
                {money(summary.contractTotal)}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {es
                  ? "Saldo contractual"
                  : "Contractual balance"}
              </p>

              <p className="mt-1 break-words text-lg font-semibold tabular-nums">
                {money(summary.contractualBalance)}
              </p>
            </div>
          </div>

          {contractualProgress !== null &&
            Number.isFinite(contractualProgress) && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {es
                      ? "Progreso contractual"
                      : "Contractual progress"}
                  </p>

                  <span className="text-xs font-semibold tabular-nums">
                    {contractualProgress.toFixed(1)}%
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label={
                    es
                      ? "Progreso contractual"
                      : "Contractual progress"
                  }
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={clampProgress(
                    contractualProgress,
                  )}
                  aria-valuetext={`${contractualProgress.toFixed(1)}%`}
                  className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"
                >
                  <div
                    className="h-full rounded-full bg-violet-500"
                    style={{
                      width: `${clampProgress(
                        contractualProgress,
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

          <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {es
              ? "La información contractual se presenta por separado del presupuesto estimado. Los pagos deben estar correctamente asociados al contrato para calcular su saldo."
              : "Contract information is displayed separately from the estimated budget. Payments must be correctly associated with the contract to calculate its balance."}
          </p>
        </div>
      )}
    </div>
  );
}
