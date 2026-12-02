export type FinanceLanguage = "es" | "en";

export type AdditionalCharge = {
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

export type FinancePayment = {
  id: string;
  project_id: string;
  contract_id: string | null;
  amount: number | string;
  paid_on: string;
  method: string | null;
  reference: string | null;
  created_at: string;
};

export type FinanceSummary = {
  initialBudget: number | null;
  additionsTotal: number;
  updatedBudget: number | null;
  totalPaid: number;
  estimatedBalance: number | null;
  estimatedPaymentProgress: number | null;
  contractTotal: number | null;
  contractualBalance: number | null;
  contractualPaymentProgress: number | null;
};

export type ProjectFinance = {
  projectId: string;
  currency: string;
  charges: AdditionalCharge[];
  payments: FinancePayment[];
  summary: FinanceSummary;
};

export type FinanceActionState = {
  error?: string;
  success?: string;
};
