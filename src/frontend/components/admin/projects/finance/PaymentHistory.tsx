
import type {
  FinancePayment,
} from "@/backend/finance/types";

import {
  formatFinanceMoney,
} from "@/backend/finance/calculations";

type Props = {
  payments: FinancePayment[];
  currency: string;
  lang: "es" | "en";
};

const methods: Record<string, { es: string; en: string }> = {
  bank_transfer: {
    es: "Transferencia bancaria",
    en: "Bank transfer",
  },
  cash: { es: "Efectivo", en: "Cash" },
  card: { es: "Tarjeta", en: "Card" },
  deposit: { es: "Depósito", en: "Deposit" },
  other: { es: "Otro", en: "Other" },
};

export default function PaymentHistory({
  payments,
  currency,
  lang,
}: Props) {
  const es = lang === "es";

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">
          {es ? "Historial de pagos" : "Payment history"}
        </h3>
        <span className="text-xs text-slate-500">
          {payments.length}
        </span>
      </div>

      {payments.length === 0 ? (
        <div className="mt-4 rounded-xl bg-slate-50 px-4 py-7 text-center text-sm text-slate-500 dark:bg-white/5">
          {es ? "Sin pagos registrados." : "No payments recorded."}
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-white/10">
              <tr>
                <th scope="col" className="px-3 py-3 font-medium">
                  {es ? "Fecha" : "Date"}
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  {es ? "Medio" : "Method"}
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  {es ? "Referencia" : "Reference"}
                </th>
                <th scope="col" className="px-3 py-3 text-right font-medium">
                  {es ? "Importe" : "Amount"}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-white/10">
              {payments.map((payment) => {
                const date = new Date(`${payment.paid_on}T12:00:00`);

                return (
                  <tr key={payment.id}>
                    <td className="px-3 py-4">
                      {Number.isNaN(date.getTime())
                        ? payment.paid_on
                        : new Intl.DateTimeFormat(
                            es ? "es-CO" : "en-CA",
                            { dateStyle: "medium" },
                          ).format(date)}
                    </td>

                    <td className="px-3 py-4">
                      {payment.method
                        ? methods[payment.method]?.[lang] ?? payment.method
                        : es ? "No especificado" : "Not specified"}
                    </td>

                    <td className="max-w-48 break-words px-3 py-4 text-slate-500">
                      {payment.reference || "—"}
                    </td>

                    <td className="px-3 py-4 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      +{formatFinanceMoney(
                        Number(payment.amount),
                        currency,
                        lang,
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
