
"use client";

import { useCallback, useState } from "react";

import type {
  ProjectFinance,
  FinanceLanguage,
} from "@/backend/finance/types";

import BudgetSummary from "./BudgetSummary";
import AddServiceForm from "./AddServiceForm";
import AdditionalServices from "./AdditionalServices";
import ManualPaymentForm from "./ManualPaymentForm";
import PaymentHistory from "./PaymentHistory";
import VoidHistory from "./VoidHistory";

type Props = {
  data: ProjectFinance;
  lang: FinanceLanguage;
  canManage: boolean;
};

type OpenForm = "service" | "payment" | null;

const sectionClass =
  "min-w-0 rounded-[22px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-6";

export default function AdminFinanceDashboard({
  data,
  lang,
  canManage,
}: Props) {
  const es = lang === "es";
  const [openForm, setOpenForm] = useState<OpenForm>(null);

  const closeForm = useCallback(() => {
    setOpenForm(null);
  }, []);

  if (!canManage) {
    return (
      <p role="alert" className="text-sm text-rose-600">
        {es
          ? "No tienes permisos para administrar las finanzas."
          : "You do not have permission to manage finances."}
      </p>
    );
  }

  return (
    <section className={sectionClass}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
            {es ? "Presupuesto y finanzas" : "Budget and finances"}
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "Control del presupuesto, servicios adicionales y pagos recibidos."
              : "Manage budgets, additional services and received payments."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-expanded={openForm === "service"}
            onClick={() =>
              setOpenForm(openForm === "service" ? null : "service")
            }
            className="inline-flex min-h-10 items-center rounded-xl bg-violet-50 px-4 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-300"
          >
            {openForm === "service"
              ? es ? "Cerrar" : "Close"
              : es ? "+ Agregar servicio" : "+ Add service"}
          </button>

          <button
            type="button"
            aria-expanded={openForm === "payment"}
            onClick={() =>
              setOpenForm(openForm === "payment" ? null : "payment")
            }
            className="inline-flex min-h-10 items-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            {openForm === "payment"
              ? es ? "Cerrar" : "Close"
              : es ? "+ Registrar pago" : "+ Record payment"}
          </button>
        </div>
      </header>

      <div className="mt-6">
        <BudgetSummary
          summary={data.summary}
          currency={data.currency}
          lang={lang}
        />
      </div>

      {openForm === "service" && (
        <div className="mt-6">
          <AddServiceForm
            projectId={data.projectId}
            currency={data.currency}
            lang={lang}
            onClose={closeForm}
          />
        </div>
      )}

      {openForm === "payment" && (
        <div className="mt-6">
          <ManualPaymentForm
            projectId={data.projectId}
            currency={data.currency}
            lang={lang}
            onClose={closeForm}
          />
        </div>
      )}

      <div className="mt-7 border-t border-slate-100 pt-6 dark:border-white/10">
        <AdditionalServices
          projectId={data.projectId}
          currency={data.currency}
          lang={lang}
          charges={data.charges}
        />
      </div>

      <div className="mt-7 border-t border-slate-100 pt-6 dark:border-white/10">
        <PaymentHistory
          payments={data.payments}
          currency={data.currency}
          lang={lang}
        />
      </div>

      <div className="mt-7 border-t border-slate-100 pt-6 dark:border-white/10">
        <VoidHistory
          charges={data.charges}
          currency={data.currency}
          lang={lang}
        />
      </div>

      <footer className="mt-7 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
        <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
          {es
            ? "Los servicios adicionales modifican el presupuesto estimado. Los pagos registrados actualizan el saldo estimado. Ninguno de estos movimientos modifica automáticamente un contrato firmado. Todos los movimientos deben conservar su historial de auditoría."
            : "Additional services update the estimated budget. Recorded payments update the estimated balance. Neither automatically modifies a signed contract. All movements must retain an audit history."}
        </p>
      </footer>
    </section>
  );
}
