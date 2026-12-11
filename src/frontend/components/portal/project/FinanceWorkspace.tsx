"use client";

import {
  useActionState,
  useRef,
  startTransition,
  useState,
} from "react";

import { useRouter } from "next/navigation";

import {
  ArrowDownLeft,
  Wallet,
  Receipt,
  Layers3,
  Plus,
  Pencil,
  X,
  Ban,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

import {
  recordManualPayment,
  updatePayment,
  voidPayment,
  createProjectService,
  updateProjectService,
  cancelProjectService,
  restorePayment,
  reactivateProjectService,
} from "@/backend/finance/admin-actions";

import {
  formatFinanceMoney,
  formatFinanceDate,
  formatFinancePercentage,
  financeProgressWidth,
  collectionStatusLabel,
} from "@/backend/finance/calculations";

import type {
  FinanceActionState,
  FinanceLanguage,
  FinancePayment,
  FinanceService,
  ProjectFinance,
} from "@/backend/finance/types";

type Props = {
  data: ProjectFinance;
  lang: FinanceLanguage;
  canManage: boolean;
};

type Editor =
  | { kind: "create_service" }
  | { kind: "create_payment" }
  | { kind: "edit_service"; service: FinanceService }
  | { kind: "edit_payment"; payment: FinancePayment }
  | { kind: "cancel_service"; service: FinanceService }
  | { kind: "void_payment"; payment: FinancePayment }
  | { kind: "restore_payment"; payment: FinancePayment }
  | { kind: "reactivate_service"; service: FinanceService };

type FinanceAction = (
  previous: FinanceActionState,
  formData: FormData,
) => Promise<FinanceActionState>;

const panel =
  "min-w-0 rounded-[22px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-6";

const fieldClass =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 disabled:opacity-50 dark:border-white/10 dark:bg-[#0B1018] dark:text-white";

const labelClass =
  "mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300";

const primaryButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButton =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium transition hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/5";

const iconButton =
  "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5";

const initialState: FinanceActionState = {};

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

function Metric({
  title,
  value,
  description,
  icon,
  tone = "default",
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ReactNode;
  tone?: "default" | "green" | "amber";
}) {
  const toneClass =
    tone === "green"
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      : tone === "amber"
        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
        : "bg-blue-500/10 text-blue-600 dark:text-blue-400";

  return (
    <article className={panel}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          {title}
        </p>

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneClass}`}
        >
          {icon}
        </div>
      </div>

      <p className="mt-4 break-words text-2xl font-bold tracking-tight">
        {value}
      </p>

      <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </article>
  );
}

function StatusBadge({
  active,
  activeLabel,
  inactiveLabel,
}: {
  active: boolean;
  activeLabel: string;
  inactiveLabel: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
        active
          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-emerald-500" : "bg-rose-500"
        }`}
      />

      {active ? activeLabel : inactiveLabel}
    </span>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-10 text-center dark:border-white/10">
      <p className="text-sm font-semibold">{title}</p>

      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </div>
  );
}

function FinanceEditor({
  editor,
  data,
  lang,
  onClose,
  onSuccess,
}: {
  editor: Editor;
  data: ProjectFinance;
  lang: FinanceLanguage;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const es = lang === "es";

  const isService =
    editor.kind === "create_service" ||
    editor.kind === "edit_service";

  const isPayment =
    editor.kind === "create_payment" ||
    editor.kind === "edit_payment";

  const destructive =
    editor.kind === "cancel_service" ||
    editor.kind === "void_payment";

  const service =
    editor.kind === "edit_service" ||
    (editor.kind === "cancel_service" || editor.kind === "reactivate_service")
      ? editor.service
      : null;

  const payment =
    editor.kind === "edit_payment" ||
    (editor.kind === "void_payment" || editor.kind === "restore_payment")
      ? editor.payment
      : null;

  const actions: Record<
    Editor["kind"],
    FinanceAction
  > = {
    restore_payment: restorePayment,
    reactivate_service: reactivateProjectService,
    create_service: createProjectService,
    create_payment: recordManualPayment,
    edit_service: updateProjectService,
    edit_payment: updatePayment,
    cancel_service: cancelProjectService,
    void_payment: voidPayment,
  };

  const titles: Record<
    Editor["kind"],
    [string, string]
  > = {
    restore_payment: ["Restaurar pago", "Restore payment"],
    reactivate_service: ["Reactivar servicio", "Reactivate service"],
    create_service: [
      "Agregar servicio",
      "Add service",
    ],
    create_payment: [
      "Registrar pago",
      "Record payment",
    ],
    edit_service: [
      "Editar servicio",
      "Edit service",
    ],
    edit_payment: [
      "Editar pago",
      "Edit payment",
    ],
    cancel_service: [
      "Cancelar servicio",
      "Cancel service",
    ],
    void_payment: [
      "Anular pago",
      "Void payment",
    ],
  };

  const [review, setReview] = useState<FormData | null>(null);
  const busy = useRef(false);
  const recovery = editor.kind === "restore_payment" || editor.kind === "reactivate_service";
  const [state, formAction, pending] =
    useActionState(
      async (
        previous: FinanceActionState,
        formData: FormData,
      ): Promise<FinanceActionState> => {
        try {
        const result = await actions[editor.kind](
          previous,
          formData,
        );

        if (result.success) {
          onSuccess(result.success);
        }

        return result;
        } finally { busy.current = false; }
      },
      initialState,
    );

  const money = (amount: number) =>
    formatFinanceMoney(
      amount,
      data.currency,
      lang,
    );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="finance-editor-title"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-[24px] border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#111820] sm:p-7"
      >
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="finance-editor-title"
              className="text-xl font-bold tracking-tight"
            >
              {titles[editor.kind][es ? 0 : 1]}
            </h2>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? `Moneda del proyecto: ${data.currency}`
                : `Project currency: ${data.currency}`}
            </p>
          </div>

          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label={es ? "Cerrar" : "Close"}
            className={iconButton}
          >
            <X size={18} />
          </button>
        </header>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (busy.current || pending) return;
            const values = review ?? new FormData(event.currentTarget);
            if (!destructive && !recovery && !review) { setReview(values); return; }
            busy.current = true;
            startTransition(() => formAction(values));
          }}
          className="mt-6 space-y-5"
        >
          <input
            type="hidden"
            name="projectId"
            value={data.projectId}
          />

          <input
            type="hidden"
            name="lang"
            value={lang}
          />

          {service && (
            <input
              type="hidden"
              name="serviceId"
              value={service.service_id}
            />
          )}

          {payment && (
            <input
              type="hidden"
              name="paymentId"
              value={payment.payment_id}
            />
          )}

          <div className={review ? "hidden" : "space-y-5"}>
          {isService && (
            <>
              <div>
                <label
                  htmlFor="finance-service-name"
                  className={labelClass}
                >
                  {es
                    ? "Nombre del servicio"
                    : "Service name"}
                </label>

                <input
                  id="finance-service-name"
                  name="name"
                  required
                  maxLength={150}
                  disabled={pending}
                  defaultValue={service?.name ?? ""}
                  placeholder={
                    es
                      ? "Ej. Desarrollo web"
                      : "E.g. Website development"
                  }
                  className={fieldClass}
                />
              </div>

              {editor.kind === "create_service" && (
                <div>
                  <label
                    htmlFor="finance-service-type"
                    className={labelClass}
                  >
                    {es
                      ? "Tipo de servicio"
                      : "Service type"}
                  </label>

                  <select
                    id="finance-service-type"
                    name="type"
                    defaultValue="additional"
                    disabled={pending}
                    className={fieldClass}
                  >
                    <option value="initial">
                      {es
                        ? "Servicio inicial"
                        : "Initial service"}
                    </option>

                    <option value="additional">
                      {es
                        ? "Servicio adicional"
                        : "Additional service"}
                    </option>
                  </select>
                </div>
              )}

              {editor.kind === "edit_service" && (
                <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/5">
                  {es ? "Tipo: " : "Type: "}

                  {service?.type === "initial"
                    ? es
                      ? "Inicial"
                      : "Initial"
                    : es
                      ? "Adicional"
                      : "Additional"}
                </div>
              )}

              <div>
                <label
                  htmlFor="finance-service-description"
                  className={labelClass}
                >
                  {es
                    ? "Descripción"
                    : "Description"}
                </label>

                <textarea
                  id="finance-service-description"
                  name="description"
                  rows={4}
                  maxLength={2000}
                  disabled={pending}
                  defaultValue={
                    service?.description ?? ""
                  }
                  className={`${fieldClass} resize-y`}
                />
              </div>
            </>
          )}

          {(isService || isPayment) && (
            <div>
              <label
                htmlFor="finance-amount"
                className={labelClass}
              >
                {es ? "Importe" : "Amount"} (
                {data.currency})
              </label>

              <input
                id="finance-amount"
                name="amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={
                  isPayment ||
                  service?.type === "additional"
                    ? "0.01"
                    : "0"
                }
                max="9999999999999.99"
                required
                disabled={pending}
                defaultValue={
                  service?.amount ??
                  payment?.amount ??
                  ""
                }
                placeholder="0.00"
                className={fieldClass}
              />
            </div>
          )}

          {isPayment && (
            <>
              <div>
                <label
                  htmlFor="finance-paid-on"
                  className={labelClass}
                >
                  {es
                    ? "Fecha de pago"
                    : "Payment date"}
                </label>

                <input
                  id="finance-paid-on"
                  name="paidOn"
                  type="date"
                  required
                  max={todayUTC()}
                  disabled={pending}
                  defaultValue={
                    payment?.paid_on ??
                    todayUTC()
                  }
                  className={fieldClass}
                />
              </div>

              <div>
                <label
                  htmlFor="finance-payment-method"
                  className={labelClass}
                >
                  {es
                    ? "Método de pago"
                    : "Payment method"}
                </label>

                <input
                  id="finance-payment-method"
                  name="method"
                  maxLength={80}
                  disabled={pending}
                  defaultValue={
                    payment?.method ?? ""
                  }
                  placeholder={
                    es
                      ? "Ej. Transferencia bancaria"
                      : "E.g. Bank transfer"
                  }
                  className={fieldClass}
                />
              </div>

              <div>
                <label
                  htmlFor="finance-payment-reference"
                  className={labelClass}
                >
                  {es
                    ? "Referencia"
                    : "Reference"}
                </label>

                <input
                  id="finance-payment-reference"
                  name="reference"
                  maxLength={250}
                  disabled={pending}
                  defaultValue={
                    payment?.reference ?? ""
                  }
                  className={fieldClass}
                />
              </div>

              <div>
                <label
                  htmlFor="finance-payment-notes"
                  className={labelClass}
                >
                  {es
                    ? "Notas privadas"
                    : "Private notes"}
                </label>

                <textarea
                  id="finance-payment-notes"
                  name="notes"
                  rows={3}
                  maxLength={2000}
                  disabled={pending}
                  defaultValue={
                    payment?.notes ?? ""
                  }
                  className={`${fieldClass} resize-y`}
                />

                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {es
                    ? "Solo visibles para administradores autorizados."
                    : "Only visible to authorized administrators."}
                </p>
              </div>
            </>
          )}

          </div>
          {review && (
            <div className="rounded-2xl border border-blue-500/20 p-4 space-y-2 break-words">
              <p className="font-semibold">{es ? "Confirma los datos" : "Confirm details"}</p>
              {([ ["name", es ? "Servicio" : "Service"], ["type", es ? "Tipo" : "Type"], ["description", es ? "Descripción" : "Description"], ["amount", es ? "Importe" : "Amount"], ["paidOn", es ? "Fecha" : "Date"], ["method", es ? "Método" : "Method"], ["reference", es ? "Referencia" : "Reference"], ["notes", es ? "Notas privadas" : "Private notes"] ] as const).map(([key, label]) => {
                const value = review.get(key);
                if (typeof value !== "string" || !value) return null;
                return <p key={key} className="text-sm whitespace-pre-wrap"><strong>{label}: </strong>{key === "amount" ? money(Number(value)) : key === "type" ? (value === "initial" ? (es ? "Inicial" : "Initial") : (es ? "Adicional" : "Additional")) : value}</p>;
              })}
              {(service?.status === "cancelled" || payment?.status === "voided") && <p className="text-sm">{es ? "El registro seguirá inactivo y no afectará los totales." : "The record remains inactive and will not affect totals."}</p>}
            </div>
          )}
          {recovery && <div className="rounded-2xl border border-blue-500/20 p-4 space-y-2"><p className="font-semibold">{es ? "Confirma esta operación" : "Confirm this operation"}</p><p className="text-sm">{es ? "El registro volverá a incluirse en los totales financieros." : "The record will be included in financial totals again."}</p><p>{service?.name ?? payment?.reference ?? (es ? "Pago" : "Payment")} · {money(service?.amount ?? payment?.amount ?? 0)}</p></div>}
          {destructive && (
            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle
                  size={20}
                  className="mt-0.5 shrink-0 text-rose-600"
                />

                <div>
                  <p className="font-semibold text-rose-700 dark:text-rose-300">
                    {es
                      ? "Confirma esta operación"
                      : "Confirm this operation"}
                  </p>

                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {editor.kind === "cancel_service"
                      ? es
                        ? "El servicio dejará de formar parte del presupuesto activo, pero permanecerá en el historial."
                        : "The service will no longer contribute to the active budget but will remain in the history."
                      : es
                        ? "El pago dejará de formar parte del total recibido, pero permanecerá en el historial. Esta acción no realiza un reembolso."
                        : "The payment will no longer contribute to the received total but will remain in the history. This action does not issue a refund."}
                  </p>

                  <p className="mt-3 font-semibold">
                    {service?.name ??
                      payment?.reference ??
                      (es ? "Pago" : "Payment")}

                    {" · "}

                    {money(
                      service?.amount ??
                        payment?.amount ??
                        0,
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {state.error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-sm text-rose-700 dark:text-rose-300"
            >
              {state.error}
            </div>
          )}

          <footer className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5 dark:border-white/10">
            <button
              type="button"
              disabled={pending}
              onClick={() => review ? setReview(null) : onClose()}
              className={secondaryButton}
            >
              {es ? "Volver" : "Back"}
            </button>

            <button
              type="submit"
              disabled={pending}
              className={
                destructive
                  ? "inline-flex min-h-10 items-center justify-center rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
                  : primaryButton
              }
            >
              {pending
                ? es
                  ? "Procesando..."
                  : "Processing..."
                : destructive || recovery || review
                  ? es
                    ? "Confirmar"
                    : "Confirm"
                  : es
                    ? "Revisar"
                    : "Review"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export default function FinanceWorkspace({
  data,
  lang,
  canManage,
}: Props) {
  const router = useRouter();

  const es = lang === "es";

  const editable =
    canManage && data.canManage;

  const [editor, setEditor] =
    useState<Editor | null>(null);

  const [success, setSuccess] =
    useState<string | null>(null);

  const [serviceFilter, setServiceFilter] =
    useState<"all" | "initial" | "additional">(
      "all",
    );

  const [paymentFilter, setPaymentFilter] =
    useState<"all" | "recorded" | "voided">(
      "all",
    );

  const {
    summary,
    currency,
    services,
    payments,
  } = data;

  const money = (
    amount: number | null | undefined,
  ) =>
    amount === null || amount === undefined
      ? "—"
      : formatFinanceMoney(
          amount,
          currency,
          lang,
        );

  const progress = financeProgressWidth(
    summary.payment_percentage,
  );

  const filteredServices = services.filter(
    (service) =>
      serviceFilter === "all" ||
      service.type === serviceFilter,
  );

  const filteredPayments = payments.filter(
    (payment) =>
      paymentFilter === "all" ||
      payment.status === paymentFilter,
  );

  function openEditor(value: Editor) {
    if (!editable) return;

    setSuccess(null);
    setEditor(value);
  }

  function handleSuccess(message: string) {
    setEditor(null);
    setSuccess(message);
    router.refresh();
  }

  return (
    <div className="min-w-0 space-y-6">
      {/* HEADER */}

      <section className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-bold tracking-tight">
                {es
                  ? "Presupuesto y finanzas"
                  : "Budget and finances"}
              </h2>

              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                {currency}
              </span>
            </div>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {editable
                ? es
                  ? "Administra los servicios, el presupuesto y los pagos del proyecto."
                  : "Manage project services, budget and payments."
                : es
                  ? "Consulta el presupuesto y los movimientos financieros de tu proyecto."
                  : "Review your project budget and financial activity."}
            </p>
          </div>

          {editable && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  openEditor({
                    kind: "create_service",
                  })
                }
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-500/10 px-4 py-2.5 text-sm font-semibold text-violet-700 transition hover:bg-violet-500/20 dark:text-violet-300"
              >
                <Plus size={16} />

                {es
                  ? "Agregar servicio"
                  : "Add service"}
              </button>

              <button
                type="button"
                onClick={() =>
                  openEditor({
                    kind: "create_payment",
                  })
                }
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <Plus size={16} />

                {es
                  ? "Registrar pago"
                  : "Record payment"}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* SUCCESS MESSAGE */}

      {success && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-700 dark:text-emerald-300"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2
              size={18}
              className="shrink-0"
            />

            {success}
          </div>

          <button
            type="button"
            onClick={() => setSuccess(null)}
            aria-label={es ? "Cerrar" : "Close"}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* FINANCIAL METRICS */}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          title={
            es
              ? "Presupuesto inicial"
              : "Initial budget"
          }
          value={money(summary.initial_amount)}
          description={
            es
              ? "Servicios iniciales activos"
              : "Active initial services"
          }
          icon={<Layers3 size={20} />}
        />

        <Metric
          title={
            es
              ? "Servicios adicionales"
              : "Additional services"
          }
          value={money(summary.additional_amount)}
          description={
            es
              ? "Servicios adicionales activos"
              : "Active additional services"
          }
          icon={<Plus size={20} />}
        />

        <Metric
          title={
            es
              ? "Total acordado"
              : "Agreed amount"
          }
          value={money(summary.agreed_amount)}
          description={
            es
              ? "Presupuesto total vigente"
              : "Current total budget"
          }
          icon={<Wallet size={20} />}
        />

        <Metric
          title={
            es
              ? "Total recibido"
              : "Received amount"
          }
          value={money(summary.received_amount)}
          description={
            es
              ? "Pagos registrados"
              : "Recorded payments"
          }
          icon={<ArrowDownLeft size={20} />}
          tone="green"
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Metric
          title={
            es
              ? "Saldo pendiente"
              : "Outstanding balance"
          }
          value={money(summary.outstanding_amount)}
          description={
            es
              ? "Importe pendiente de pago"
              : "Remaining amount to be paid"
          }
          icon={<Receipt size={20} />}
          tone="amber"
        />

        <Metric
          title={
            es
              ? "Saldo a favor"
              : "Credit balance"
          }
          value={money(summary.credit_amount)}
          description={
            es
              ? "Pagos que exceden el presupuesto"
              : "Payments exceeding the agreed amount"
          }
          icon={<Wallet size={20} />}
          tone="green"
        />
      </section>

      {/* PAYMENT PROGRESS */}

      <section className={panel}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              {es
                ? "Progreso de pagos"
                : "Payment progress"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Pagos recibidos respecto al presupuesto vigente."
                : "Payments received against the current budget."}
            </p>
          </div>

          <span className="rounded-full bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
            {collectionStatusLabel(
              summary.collection_status,
              lang,
            )}
          </span>
        </div>

        <div className="mt-6 flex items-end justify-between gap-3">
          <span className="text-3xl font-bold tracking-tight">
            {formatFinancePercentage(
              summary.payment_percentage,
              lang,
            )}
          </span>

          <span className="text-right text-xs text-slate-500 dark:text-slate-400">
            {money(summary.received_amount)}
            {" / "}
            {money(summary.agreed_amount)}
          </span>
        </div>

        {summary.payment_percentage != null ? (
          <div
            className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
            role="progressbar"
            aria-label={
              es
                ? "Progreso de pagos"
                : "Payment progress"
            }
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuetext={formatFinancePercentage(
              summary.payment_percentage,
              lang,
            )}
          >
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-500"
              style={{
                width: `${progress}%`,
              }}
            />
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "El progreso estará disponible cuando exista un presupuesto mayor a cero."
              : "Payment progress will be available when the budget is greater than zero."}
          </p>
        )}
      </section>

      {/* PROJECT SERVICES */}

      <section className={panel}>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              {es
                ? "Servicios del proyecto"
                : "Project services"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Servicios iniciales, adicionales y cancelados."
                : "Initial, additional and cancelled services."}
            </p>
          </div>

          <select
            aria-label={
              es
                ? "Filtrar servicios"
                : "Filter services"
            }
            value={serviceFilter}
            onChange={(event) => {
              const value = event.target.value;

              if (
                value === "all" ||
                value === "initial" ||
                value === "additional"
              ) {
                setServiceFilter(value);
              }
            }}
            className={`${fieldClass} sm:w-auto`}
          >
            <option value="all">
              {es ? "Todos" : "All services"}
            </option>

            <option value="initial">
              {es ? "Iniciales" : "Initial"}
            </option>

            <option value="additional">
              {es
                ? "Adicionales"
                : "Additional"}
            </option>
          </select>
        </header>

        <div className="mt-5 space-y-3">
          {filteredServices.length === 0 ? (
            <EmptyState
              title={
                es
                  ? "No hay servicios"
                  : "No services found"
              }
              description={
                es
                  ? "Los servicios del proyecto aparecerán aquí."
                  : "Project services will appear here."
              }
            />
          ) : (
            filteredServices.map((service) => (
              <article
                key={service.service_id}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-[#0B1018]"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words font-semibold">
                        {service.name}
                      </h3>

                      <span className="rounded-md bg-violet-500/10 px-2 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                        {service.type === "initial"
                          ? es
                            ? "Inicial"
                            : "Initial"
                          : es
                            ? "Adicional"
                            : "Additional"}
                      </span>
                    </div>

                    {service.description && (
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-500 dark:text-slate-400">
                        {service.description}
                      </p>
                    )}

                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {formatFinanceDate(
                        service.created_at,
                        lang,
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <p
                      className={`text-lg font-bold ${
                        service.status === "cancelled"
                          ? "text-slate-400 line-through"
                          : ""
                      }`}
                    >
                      {money(service.amount)}
                    </p>

                    <StatusBadge
                      active={
                        service.status === "active"
                      }
                      activeLabel={
                        es ? "Activo" : "Active"
                      }
                      inactiveLabel={
                        es
                          ? "Cancelado"
                          : "Cancelled"
                      }
                    />
                  </div>
                </div>

                {editable && (
                    <div className="mt-4 flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() =>
                          openEditor({
                            kind: "edit_service",
                            service,
                          })
                        }
                        className={secondaryButton}
                      >
                        <Pencil size={14} />

                        {es ? "Editar" : "Edit"}
                      </button>

                      {service.status === "active" ? (
                      <button
                        type="button"
                        onClick={() =>
                          openEditor({
                            kind: "cancel_service",
                            service,
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        <Ban size={14} />

                        {es
                          ? "Cancelar"
                          : "Cancel"}
                      </button>
                      ) : (
                        <button type="button" className={secondaryButton} onClick={() => openEditor({ kind: "reactivate_service", service })}>{es ? "Reactivar" : "Reactivate"}</button>
                      )}
                    </div>
                  )}
              </article>
            ))
          )}
        </div>
      </section>

      {/* PAYMENT HISTORY */}

      <section className={panel}>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              {es
                ? "Historial de pagos"
                : "Payment history"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Registro de pagos recibidos y anulados."
                : "Record of received and voided payments."}
            </p>
          </div>

          <select
            aria-label={
              es
                ? "Filtrar pagos"
                : "Filter payments"
            }
            value={paymentFilter}
            onChange={(event) => {
              const value = event.target.value;

              if (
                value === "all" ||
                value === "recorded" ||
                value === "voided"
              ) {
                setPaymentFilter(value);
              }
            }}
            className={`${fieldClass} sm:w-auto`}
          >
            <option value="all">
              {es ? "Todos" : "All payments"}
            </option>

            <option value="recorded">
              {es
                ? "Registrados"
                : "Recorded"}
            </option>

            <option value="voided">
              {es ? "Anulados" : "Voided"}
            </option>
          </select>
        </header>

        <div className="mt-5 space-y-3">
          {filteredPayments.length === 0 ? (
            <EmptyState
              title={
                es
                  ? "No hay pagos"
                  : "No payments found"
              }
              description={
                es
                  ? "Los pagos registrados aparecerán aquí."
                  : "Recorded payments will appear here."
              }
            />
          ) : (
            filteredPayments.map((payment) => (
              <article
                key={payment.payment_id}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-[#0B1018]"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p
                      className={`break-words text-xl font-bold ${
                        payment.status === "voided"
                          ? "text-slate-400 line-through"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {money(payment.amount)}
                    </p>

                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                      {formatFinanceDate(
                        payment.paid_on,
                        lang,
                      )}
                    </p>

                    {payment.method && (
                      <p className="mt-1 break-words text-xs text-slate-500 dark:text-slate-400">
                        {es
                          ? "Método: "
                          : "Method: "}

                        {payment.method}
                      </p>
                    )}

                    {payment.reference && (
                      <p className="mt-1 break-words text-xs text-slate-500 dark:text-slate-400">
                        {es
                          ? "Referencia: "
                          : "Reference: "}

                        {payment.reference}
                      </p>
                    )}

                    {editable &&
                      payment.recorder_name && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {es
                            ? "Registrado por: "
                            : "Recorded by: "}

                          {payment.recorder_name}
                        </p>
                      )}
                  </div>

                  <StatusBadge
                    active={
                      payment.status === "recorded"
                    }
                    activeLabel={
                      es
                        ? "Registrado"
                        : "Recorded"
                    }
                    inactiveLabel={
                      es
                        ? "Anulado"
                        : "Voided"
                    }
                  />
                </div>

                {editable && payment.notes && (
                  <div className="mt-4 rounded-xl border border-amber-500/10 bg-amber-500/5 p-3">
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                      {es
                        ? "Notas privadas"
                        : "Private notes"}
                    </p>

                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600 dark:text-slate-300">
                      {payment.notes}
                    </p>
                  </div>
                )}

                {editable && (
                    <div className="mt-4 flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() =>
                          openEditor({
                            kind: "edit_payment",
                            payment,
                          })
                        }
                        className={secondaryButton}
                      >
                        <Pencil size={14} />

                        {es ? "Editar" : "Edit"}
                      </button>

                      {payment.status === "recorded" ? (
                      <button
                        type="button"
                        onClick={() =>
                          openEditor({
                            kind: "void_payment",
                            payment,
                          })
                        }
                        className="inline-flex items-center gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        <Ban size={14} />

                        {es ? "Anular" : "Void"}
                      </button>
                      ) : (
                        <button type="button" className={secondaryButton} onClick={() => openEditor({ kind: "restore_payment", payment })}>{es ? "Restaurar" : "Restore"}</button>
                      )}
                    </div>
                  )}
              </article>
            ))
          )}
        </div>
      </section>

      {/* FINANCIAL INFORMATION */}

      <footer className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
        <p className="text-xs leading-6 text-slate-600 dark:text-slate-400">
          {es
            ? "Los importes financieros se calculan a partir de los servicios activos y los pagos registrados. Los servicios cancelados y los pagos anulados se conservan en el historial, pero no afectan los totales vigentes."
            : "Financial amounts are calculated from active services and recorded payments. Cancelled services and voided payments remain in the history but do not affect current totals."}
        </p>
      </footer>

      {editable && editor && (
        <FinanceEditor
          key={editor.kind}
          editor={editor}
          data={data}
          lang={lang}
          onClose={() => setEditor(null)}
          onSuccess={handleSuccess}
        />
      )}
    </div>
  );
}
