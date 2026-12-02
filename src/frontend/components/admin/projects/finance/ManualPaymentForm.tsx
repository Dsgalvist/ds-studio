
"use client";

import {
  useActionState,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";

import {
  recordManualPayment,
} from "@/backend/finance/admin-actions";

import type {
  FinanceActionState,
} from "@/backend/finance/types";

type Props = {
  projectId: string;
  currency: string;
  lang: "es" | "en";
  onClose: () => void;
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-white/10 dark:bg-[#151E2B] dark:text-white";

export default function ManualPaymentForm({
  projectId,
  currency,
  lang,
  onClose,
}: Props) {
  const es = lang === "es";
  const router = useRouter();

  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState("");
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");

  const [state, action, pending] = useActionState(
    recordManualPayment,
    {} as FinanceActionState,
  );

  useEffect(() => {
    if (state.success) {
      setAmount("");
      setPaidOn("");
      setReference("");
      router.refresh();
      onClose();
    }
  }, [state.success, router, onClose]);

  return (
    <form
      action={action}
      className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/5"
    >
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="lang" value={lang} />

      <h3 className="text-base font-semibold">
        {es ? "Registrar pago recibido" : "Record received payment"}
      </h3>

      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {es
          ? "Registra únicamente pagos que ya hayan sido recibidos y verificados."
          : "Record only payments already received and verified."}
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="payment-amount" className="mb-2 block text-sm font-medium">
            {es ? "Importe" : "Amount"} ({currency})
          </label>
          <input
            id="payment-amount"
            name="amount"
            type="number"
            min="0.01"
            max="9999999999999.99"
            step="0.01"
            inputMode="decimal"
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="payment-date" className="mb-2 block text-sm font-medium">
            {es ? "Fecha del pago" : "Payment date"}
          </label>
          <input
            id="payment-date"
            name="paidOn"
            type="date"
            required
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="payment-method" className="mb-2 block text-sm font-medium">
            {es ? "Medio de pago" : "Payment method"}
          </label>
          <select
            id="payment-method"
            name="method"
            required
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            className={inputClass}
          >
            <option value="bank_transfer">
              {es ? "Transferencia bancaria" : "Bank transfer"}
            </option>
            <option value="cash">
              {es ? "Efectivo" : "Cash"}
            </option>
            <option value="card">
              {es ? "Tarjeta" : "Card"}
            </option>
            <option value="deposit">
              {es ? "Depósito" : "Deposit"}
            </option>
            <option value="other">
              {es ? "Otro" : "Other"}
            </option>
          </select>
        </div>

        <div>
          <label htmlFor="payment-reference" className="mb-2 block text-sm font-medium">
            {es ? "Referencia (opcional)" : "Reference (optional)"}
          </label>
          <input
            id="payment-reference"
            name="reference"
            maxLength={250}
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            className={inputClass}
            placeholder={es ? "Número de comprobante" : "Receipt number"}
          />
        </div>
      </div>

      {state.error && (
        <p role="alert" className="mt-4 text-sm text-rose-600">
          {state.error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending
            ? es ? "Registrando..." : "Recording..."
            : es ? "Confirmar pago" : "Confirm payment"}
        </button>

        <button
          type="button"
          disabled={pending}
          onClick={onClose}
          className="rounded-xl border border-slate-200 px-5 py-3 text-sm dark:border-white/10"
        >
          {es ? "Cancelar" : "Cancel"}
        </button>
      </div>
    </form>
  );
}
