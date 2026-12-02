import type { AdditionalCharge, FinancePayment, FinanceSummary } from "./types";

export function finiteMoney(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === "") {
    throw new Error("Missing monetary value");
  }

  const result = Number(value);

  if (!Number.isFinite(result) || result < 0) {
    throw new Error("Invalid monetary value");
  }

  return result;
}

function sumAmounts(items: Array<{ amount: number | string }>): number {
  return items.reduce((sum, item) => sum + finiteMoney(item.amount), 0);
}

function progress(paid: number, total: number | null): number | null {
  if (total === null) return null;

  if (total === 0) {
    return paid === 0 ? 0 : 100;
  }

  return Math.min(100, Math.max(0, (paid / total) * 100));
}

export function calculateProjectFinance(input: {
  initialBudget: number | string | null;
  charges: AdditionalCharge[];
  payments: FinancePayment[];
  contractTotal?: number | string | null;
}): FinanceSummary {
  const initialBudget =
    input.initialBudget === null ? null : finiteMoney(input.initialBudget);

  const additionsTotal = sumAmounts(
    input.charges.filter((charge) => charge.status === "active"),
  );

  const totalPaid = sumAmounts(input.payments);

  const updatedBudget =
    initialBudget === null ? null : initialBudget + additionsTotal;

  const contractTotal =
    input.contractTotal === null || input.contractTotal === undefined
      ? null
      : finiteMoney(input.contractTotal);

  return {
    initialBudget,
    additionsTotal,
    updatedBudget,
    totalPaid,

    estimatedBalance: updatedBudget === null ? null : updatedBudget - totalPaid,

    estimatedPaymentProgress: progress(totalPaid, updatedBudget),

    contractTotal,

    contractualBalance:
      contractTotal === null ? null : contractTotal - totalPaid,

    contractualPaymentProgress: progress(totalPaid, contractTotal),
  };
}

export function formatFinanceMoney(
  amount: number,
  currency: string,
  lang: "es" | "en",
): string {
  return new Intl.NumberFormat(lang === "es" ? "es-CO" : "en-CA", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "COP" ? 0 : 2,
  }).format(amount);
}
