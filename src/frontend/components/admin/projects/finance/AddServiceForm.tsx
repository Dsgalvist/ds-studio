
"use client";

import {
  useActionState,
  useEffect,
  useId,
  useState,
} from "react";
import { useRouter } from "next/navigation";

import {
  addProjectCharge,
  type AdditionalChargeActionState,
} from "@/backend/projects/additional-charges-actions";

type Props = {
  projectId: string;
  currency: string;
  lang: "es" | "en";
  onClose: () => void;
};

const initialState: AdditionalChargeActionState = {};

const inputClass =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-white/10 dark:bg-[#151E2B] dark:text-white";

export default function AddServiceForm({
  projectId,
  currency,
  lang,
  onClose,
}: Props) {
  const es = lang === "es";
  const router = useRouter();
  const formId = useId();

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");

  const [state, action, pending] = useActionState(
    addProjectCharge,
    initialState,
  );

  useEffect(() => {
    if (!state.success) return;

    setDescription("");
    setAmount("");

    router.refresh();
    onClose();
  }, [state.success, router, onClose]);

  const descriptionId = `${formId}-description`;
  const amountId = `${formId}-amount`;

  return (
    <form
      action={action}
      aria-label={
        es
          ? "Agregar servicio adicional"
          : "Add additional service"
      }
      className="rounded-2xl border border-violet-200 bg-violet-50/50 p-5 dark:border-violet-500/20 dark:bg-violet-500/5"
    >
      <input
        type="hidden"
        name="projectId"
        value={projectId}
      />

      <input
        type="hidden"
        name="lang"
        value={lang}
      />

      <h3 className="text-base font-semibold">
        {es
          ? "Nuevo servicio adicional"
          : "New additional service"}
      </h3>

      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {es
          ? "El servicio se agregará al presupuesto estimado del proyecto."
          : "The service will be added to the project's estimated budget."}
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
        <div className="min-w-0">
          <label
            htmlFor={descriptionId}
            className="mb-2 block text-sm font-medium"
          >
            {es
              ? "Descripción del servicio"
              : "Service description"}
          </label>

          <input
            id={descriptionId}
            name="description"
            type="text"
            required
            minLength={3}
            maxLength={250}
            autoComplete="off"
            disabled={pending}
            value={description}
            onChange={(event) =>
              setDescription(event.target.value)
            }
            placeholder={
              es
                ? "Ej. Configuración de reseñas de Google"
                : "E.g. Google Reviews setup"
            }
            className={inputClass}
          />
        </div>

        <div className="min-w-0">
          <label
            htmlFor={amountId}
            className="mb-2 block text-sm font-medium"
          >
            {es ? "Importe" : "Amount"} ({currency})
          </label>

          <input
            id={amountId}
            name="amount"
            type="number"
            required
            min="0.01"
            max="9999999999999.99"
            step="0.01"
            inputMode="decimal"
            disabled={pending}
            value={amount}
            onChange={(event) =>
              setAmount(event.target.value)
            }
            placeholder="500.00"
            className={inputClass}
          />
        </div>
      </div>

      {state.error && (
        <p
          role="alert"
          className="mt-4 text-sm text-rose-600 dark:text-rose-300"
        >
          {state.error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-wait disabled:opacity-60"
        >
          {pending
            ? es
              ? "Guardando..."
              : "Saving..."
            : es
              ? "Agregar servicio"
              : "Add service"}
        </button>

        <button
          type="button"
          disabled={pending}
          onClick={onClose}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 px-5 py-3 text-sm font-medium transition hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/5"
        >
          {es ? "Cancelar" : "Cancel"}
        </button>
      </div>
    </form>
  );
}
