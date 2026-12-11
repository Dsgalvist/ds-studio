import type { FinanceCurrency, FinanceLanguage } from "./types";

export function finiteMoney(value: number | string | null | undefined): number {
  if (value === null || value === undefined || String(value).trim() === "") {
    throw new Error("Missing monetary value.");
  }

  const result = Number(value);

  if (!Number.isFinite(result) || result < 0) {
    throw new Error("Invalid monetary value.");
  }

  return result;
}

export function formatFinanceMoney(
  amount: number,
  currency: FinanceCurrency,
  lang: FinanceLanguage,
): string {
  if (!Number.isFinite(amount)) {
    return "—";
  }

  return new Intl.NumberFormat(lang === "es" ? "es-CO" : "en-CA", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    minimumFractionDigits:
      currency === "COP" && Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatFinanceDate(
  value: string | null | undefined,
  lang: FinanceLanguage,
): string {
  if (!value) return "—";

  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value,
  );

  if (!Number.isFinite(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat(lang === "es" ? "es-CO" : "en-CA", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export function formatFinancePercentage(
  value: number | null | undefined,
  lang: FinanceLanguage,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }

  return `${new Intl.NumberFormat(lang === "es" ? "es-CO" : "en-CA", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

export function financeProgressWidth(
  percentage: number | null | undefined,
): number {
  if (
    percentage === null ||
    percentage === undefined ||
    !Number.isFinite(percentage)
  ) {
    return 0;
  }

  return Math.min(100, Math.max(0, percentage));
}

export function collectionStatusLabel(
  status: string,
  lang: FinanceLanguage,
): string {
  const es = lang === "es";

  switch (status) {
    case "no_budget":
      return es ? "Sin presupuesto" : "No budget";

    case "unpaid":
      return es ? "Sin pagos" : "Unpaid";

    case "partially_paid":
      return es ? "Pago parcial" : "Partially paid";

    case "paid":
      return es ? "Pagado" : "Paid";

    case "overpaid":
      return es ? "Saldo a favor" : "Overpaid";

    default:
      return es ? "Desconocido" : "Unknown";
  }
}
