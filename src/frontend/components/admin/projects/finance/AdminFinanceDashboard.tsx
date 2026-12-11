import type {
  ProjectFinance,
  FinanceLanguage,
} from "@/backend/finance/types";

import FinanceWorkspace from "@/frontend/components/portal/project/FinanceWorkspace";

type Props = {
  data: ProjectFinance;
  lang: FinanceLanguage;
  canManage: boolean;
};

export default function AdminFinanceDashboard({
  data,
  lang,
  canManage,
}: Props) {
  const es = lang === "es";

  if (!canManage || !data.canManage) {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-5"
      >
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
          {es
            ? "No tienes permisos para administrar las finanzas."
            : "You do not have permission to manage finances."}
        </p>
      </section>
    );
  }

  return (
    <FinanceWorkspace
      data={data}
      lang={lang}
      canManage={true}
    />
  );
}