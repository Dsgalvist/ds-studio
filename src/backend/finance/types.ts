import type { Database } from "@/shared/types/database.types";

type Functions = Database["public"]["Functions"];
type Enums = Database["public"]["Enums"];

export type FinanceLanguage = "es" | "en";

export type FinanceCurrency = Enums["project_currency"];

export type FinanceServiceType = Enums["project_service_type"];

export type FinanceServiceStatus = Enums["project_service_status"];

export type FinancePaymentStatus = Enums["payment_status"];

export type FinanceService =
  Functions["ds_get_project_services"]["Returns"][number];

export type FinancePayment =
  Functions["ds_get_project_payments"]["Returns"][number];

export type FinanceSummary =
  Functions["ds_get_project_finance_summary"]["Returns"][number];

export type FinanceCollectionStatus =
  | "no_budget"
  | "unpaid"
  | "partially_paid"
  | "paid"
  | "overpaid";

export type ProjectFinance = {
  projectId: string;
  currency: FinanceCurrency;
  canManage: boolean;
  services: FinanceService[];
  payments: FinancePayment[];
  summary: FinanceSummary;
};

export type FinanceActionState = {
  error?: string;
  success?: string;
};

export type FinanceActionResult =
  | {
      ok: true;
      value: string;
    }
  | {
      ok: false;
      error: string;
    };
