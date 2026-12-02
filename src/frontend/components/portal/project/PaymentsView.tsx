
import type { loadProjectWorkspace } from "@/backend/projects/workspace";

type Workspace = Awaited<ReturnType<typeof loadProjectWorkspace>>;

type PaymentsViewProps = {
  data: Workspace;
};

export default function PaymentsView({
  data,
}: PaymentsViewProps) {
  const {
    es,
    project,
    paymentsResult,
    contractsResult,
    payments,
    totalPaid,
    contractTotal,
    balance,
    paymentProgress,
  } = data;

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat(es ? "es-CO" : "en-CA", {
      style: "currency",
      currency: project.currency || "CAD",
      maximumFractionDigits: project.currency === "COP" ? 0 : 2,
    }).format(value);

  const hasPaymentError = Boolean(paymentsResult.error);
  const hasContractError = Boolean(contractsResult.error);

  const hasContract = contractTotal !== null;

  const contractValue =
    hasContractError || !hasContract
      ? "—"
      : formatCurrency(contractTotal);

  const paidValue = hasPaymentError
    ? "—"
    : formatCurrency(totalPaid);

  const balanceValue =
    hasPaymentError || hasContractError || balance === null
      ? "—"
      : formatCurrency(balance);

  const validProgress =
    hasPaymentError || hasContractError || !hasContract
      ? 0
      : Math.min(100, Math.max(0, paymentProgress));

  return (
    <div className="min-w-0 space-y-6">
      {/* FINANCIAL METRICS */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Metric
          title={es ? "Valor del contrato" : "Contract value"}
          value={contractValue}
          description={
            hasContract
              ? es
                ? "Contrato firmado"
                : "Signed contract"
              : es
                ? "Sin contrato firmado"
                : "No signed contract"
          }
        />

        <Metric
          title={es ? "Total pagado" : "Total paid"}
          value={paidValue}
          description={
            es
              ? "Pagos registrados en el proyecto"
              : "Payments recorded for this project"
          }
        />

        <Metric
          title={es ? "Saldo pendiente" : "Outstanding balance"}
          value={balanceValue}
          description={
            es
              ? "Saldo restante del contrato"
              : "Remaining contract balance"
          }
        />
      </section>

      {/* PAYMENT PROGRESS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151E2B] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              {es ? "Progreso de pagos" : "Payment progress"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Porcentaje pagado del contrato firmado"
                : "Percentage paid toward the signed contract"}
            </p>
          </div>

          <span className="text-2xl font-bold">
            {hasContract && !hasPaymentError && !hasContractError
              ? `${Math.round(validProgress)}%`
              : "—"}
          </span>
        </div>

        <div
          className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
          role="progressbar"
          aria-label={es ? "Progreso de pagos" : "Payment progress"}
          aria-valuenow={Math.round(validProgress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-500"
            style={{
              width: `${validProgress}%`,
            }}
          />
        </div>

        {!hasContract && !hasContractError && (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            {es
              ? "El progreso estará disponible cuando exista un contrato firmado."
              : "Payment progress will be available once a contract is signed."}
          </p>
        )}
      </section>

      {/* PAYMENT HISTORY */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151E2B] sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">
              {es ? "Historial de pagos" : "Payment history"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Registro de los pagos realizados"
                : "Record of completed payments"}
            </p>
          </div>

          {!hasPaymentError && (
            <span className="rounded-full bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
              {payments.length} {es ? "registros" : "records"}
            </span>
          )}
        </div>

        {hasPaymentError ? (
          <p className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4 text-sm text-rose-700 dark:text-rose-300">
            {es
              ? "No se pudieron cargar los pagos."
              : "Unable to load payments."}
          </p>
        ) : payments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-12 text-center dark:border-white/10">
            <p className="text-base font-medium">
              {es
                ? "Todavía no hay pagos registrados"
                : "No payments recorded yet"}
            </p>

            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Los pagos aparecerán aquí cuando sean registrados."
                : "Payments will appear here once recorded."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {payments.map((payment) => (
              <article
                key={payment.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-[#141c26]"
              >
                <div className="min-w-0">
                  <p className="break-words text-base font-semibold">
                    {formatCurrency(Number(payment.amount))}
                  </p>

                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {payment.paid_on
                      ? new Date(
                          `${payment.paid_on}T12:00:00Z`
                        ).toLocaleDateString(
                          es ? "es-CO" : "en-CA",
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            timeZone: "UTC",
                          }
                        )
                      : es
                        ? "Fecha no disponible"
                        : "Date unavailable"}
                  </p>

                  {payment.method && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {es ? "Método: " : "Method: "}
                      {payment.method}
                    </p>
                  )}
                </div>

                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {es ? "Registrado" : "Recorded"}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({
  title,
  value,
  description,
}: {
  title: string;
  value: string;
  description: string;
}) {
  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151E2B] sm:p-6">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {title}
      </p>

      <p className="mt-4 break-words text-2xl font-bold tracking-tight">
        {value}
      </p>

      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </article>
  );
}
