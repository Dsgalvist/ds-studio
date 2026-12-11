import type { loadProjectWorkspace } from "@/backend/projects/workspace";

import type { ProjectFinance } from "@/backend/finance/types";

import AdminFinanceDashboard from "@/frontend/components/admin/projects/finance/AdminFinanceDashboard";

import ClientFinanceDashboard from "@/frontend/components/client/finance/ClientFinanceDashboard";

type Workspace = Awaited<
  ReturnType<typeof loadProjectWorkspace>
>;

type Props = {
  data: Workspace;
};

export default function PaymentsView({ data }: Props) {
  const {
    es,
    project,
    finance,
    services,
    payments,
    errors,
    canManage,
  } = data;

  const lang = es ? "es" : "en";

  if (
    errors.finance ||
    errors.services ||
    errors.payments ||
    !finance
  ) {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6"
      >
        <h2 className="font-semibold text-rose-700 dark:text-rose-300">
          {es
            ? "Información financiera no disponible"
            : "Financial information unavailable"}
        </h2>

        <p className="mt-2 text-sm text-rose-600 dark:text-rose-300">
          {es
            ? "No se pudieron cargar todos los datos financieros del proyecto. Intenta nuevamente."
            : "Unable to load all project financial information. Please try again."}
        </p>
      </section>
    );
  }

  const financeData: ProjectFinance = {
    projectId: project.id,
    currency: project.currency,
    canManage,
    summary: finance,
    services,
    payments,
  };

  return (
    <div className="min-w-0 space-y-6">
      {canManage ? (
        <AdminFinanceDashboard
          data={financeData}
          lang={lang}
          canManage={canManage}
        />
      ) : (
        <ClientFinanceDashboard
          data={financeData}
          lang={lang}
        />
      )}
    </div>
  );
}