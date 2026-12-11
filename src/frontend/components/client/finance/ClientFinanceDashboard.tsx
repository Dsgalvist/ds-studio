import type {
  ProjectFinance,
  FinanceLanguage,
} from "@/backend/finance/types";

import FinanceWorkspace from "@/frontend/components/portal/project/FinanceWorkspace";

type Props = {
  data: ProjectFinance;
  lang: FinanceLanguage;
};

export default function ClientFinanceDashboard({
  data,
  lang,
}: Props) {
  const clientData: ProjectFinance = {
    ...data,

    canManage: false,

    payments: data.payments.map(
      (payment) => ({
        ...payment,
        notes: "",
      }),
    ),
  };

  return (
    <FinanceWorkspace
      data={clientData}
      lang={lang}
      canManage={false}
    />
  );
}