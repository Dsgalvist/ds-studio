
import { Suspense } from "react";
import { connection } from "next/server";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import {
  calculateProjectFinance,
} from "@/backend/finance/calculations";

import type {
  AdditionalCharge,
  FinancePayment,
  ProjectFinance,
} from "@/backend/finance/types";

import OverviewView from "@/frontend/components/portal/project/OverviewView";

import AdminFinanceDashboard from "@/frontend/components/admin/projects/finance/AdminFinanceDashboard";

export const instant = false;

type Workspace = Awaited<
  ReturnType<typeof loadProjectWorkspace>
>;

function buildFinanceData(
  data: Workspace,
): ProjectFinance {
  const charges: AdditionalCharge[] =
    data.additionalCharges.map((charge) => ({
      id: charge.id,
      project_id: charge.project_id,
      description: charge.description,
      amount: charge.amount,
      status: charge.status,
      created_by: charge.created_by,
      created_at: charge.created_at,
      voided_by: charge.voided_by,
      voided_at: charge.voided_at,
    }));

  // Payment details now come directly from
  // the updated workspace loader.
  const payments: FinancePayment[] =
    data.payments.map((payment) => ({
      id: payment.id,
      project_id: payment.project_id,
      contract_id: payment.contract_id,
      amount: payment.amount,
      paid_on: payment.paid_on,
      method: payment.method,
      reference: payment.reference,
      created_at: payment.created_at,
    }));

  const summary = calculateProjectFinance({
    initialBudget: data.estimatedBudget,
    charges,
    payments,
    contractTotal: data.contractTotal,
  });

  return {
    projectId: data.project.id,
    currency: data.project.currency,
    charges,
    payments,
    summary,
  };
}

async function OverviewContent({
  params,
}: Props) {
  await connection();

  const data = await loadProjectWorkspace({
    params,
  });

  // Preserve the existing role separation.
  // Client-specific pages remain independent.
  if (!data.isAdmin) {
    return null;
  }

  const showFinance =
    data.canManage &&
    !data.hasFinancialError &&
    !data.hasAdditionalChargesError;

  const financeData = showFinance
    ? buildFinanceData(data)
    : null;

  return (
    <div className="space-y-6">
      {/* Existing overview:
          project information, tasks,
          contracts and other sections. */}
      <OverviewView data={data} />

      {/* Administrative finance dashboard */}
      {financeData && (
        <div id="project-finance">
          <AdminFinanceDashboard
            data={financeData}
            lang={data.lang === "es" ? "es" : "en"}
            canManage={data.canManage}
          />
        </div>
      )}

      {/* Avoid displaying incomplete financial data */}
      {data.canManage &&
        (data.hasFinancialError ||
          data.hasAdditionalChargesError) && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200"
          >
            {data.lang === "es"
              ? "No se pudo cargar la información financiera completa. El panel administrativo no se muestra para evitar presentar cifras incompletas."
              : "Complete financial data could not be loaded. The administrative panel is hidden to avoid displaying incomplete figures."}
          </div>
        )}
    </div>
  );
}

export default function OverviewPage({
  params,
}: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />

            <p className="text-sm text-slate-500 dark:text-slate-400">
              Loading overview...
            </p>
          </div>
        </div>
      }
    >
      <OverviewContent params={params} />
    </Suspense>
  );
}
