
"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateProjectStatus } from "@/backend/projects/actions";

type Props = {
  projectId: string;
  initialStatus: string;
  lang: string;
  canManage: boolean;
};

const options = [
  { value: "pending", en: "Pending", es: "Pendiente" },
  { value: "active", en: "Active", es: "Activo" },
  { value: "on_hold", en: "On hold", es: "En pausa" },
  { value: "completed", en: "Completed", es: "Completado" },
];

const labels: Record<string, { en: string; es: string }> = {
  lead: { en: "Lead", es: "Prospecto" },
  pending: { en: "Pending", es: "Pendiente" },
  active: { en: "Active", es: "Activo" },
  on_hold: { en: "On hold", es: "En pausa" },
  completed: { en: "Completed", es: "Completado" },
  cancelled: { en: "Cancelled", es: "Cancelado" },
};

const errorMessages: Record<
  string,
  { es: string; en: string }
> = {
  invalid_status: {
    es: "El estado seleccionado no es válido.",
    en: "The selected status is invalid.",
  },
  invalid_project: {
    es: "El identificador del proyecto no es válido.",
    en: "The project ID is invalid.",
  },
  unauthenticated: {
    es: "Tu sesión ha expirado. Inicia sesión nuevamente.",
    en: "Your session has expired. Please sign in again.",
  },
  unauthorized: {
    es: "No tienes permisos de administrador.",
    en: "You do not have administrator permissions.",
  },
  update_failed: {
    es: "Supabase rechazó la actualización. Revisa la terminal del servidor.",
    en: "Supabase rejected the update. Check the server terminal.",
  },
};

export default function ProjectStatusSelector({
  projectId,
  initialStatus,
  lang,
  canManage,
}: Props) {
  const router = useRouter();
  const es = lang === "es";

  const [status, setStatus] = useState(initialStatus);
  const [savedStatus, setSavedStatus] = useState(initialStatus);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const [isPending, startTransition] = useTransition();

  // Sincronizar el estado cuando Next.js actualice
  // los datos del proyecto desde el servidor.
  useEffect(() => {
    setStatus(initialStatus);
    setSavedStatus(initialStatus);
  }, [initialStatus, projectId]);

  const currentLabel = labels[savedStatus];

  function handleSave() {
    if (isPending || status === savedStatus) {
      return;
    }

    setError("");
    setSuccess(false);

    startTransition(async () => {
      try {
        const result = await updateProjectStatus(
          projectId,
          status,
        );

        if (!result.success) {
          console.warn(
            "[ProjectStatusSelector] Update failed:",
            result.error,
          );

          const message = errorMessages[result.error];

          setError(
            message
              ? es
                ? message.es
                : message.en
              : es
                ? `No se pudo actualizar el estado (${result.error}).`
                : `Unable to update status (${result.error}).`,
          );

          return;
        }

        setSavedStatus(result.status);
        setStatus(result.status);
        setSuccess(true);

        router.refresh();
      } catch (error) {
        console.error(
          "[ProjectStatusSelector] Unexpected error:",
          error,
        );

        setError(
          es
            ? "Ocurrió un error inesperado al guardar el estado."
            : "An unexpected error occurred while saving the status.",
        );
      }
    });
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#111820]">
      {/* =====================================================
          HEADER
      ===================================================== */}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-white/40">
            {es ? "Estado del proyecto" : "Project status"}
          </p>

          <h3 className="mt-2 text-lg font-semibold text-slate-950 dark:text-white">
            {currentLabel
              ? es
                ? currentLabel.es
                : currentLabel.en
              : savedStatus}
          </h3>
        </div>

        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
            savedStatus === "active"
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : savedStatus === "on_hold"
                ? "border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                : savedStatus === "completed"
                  ? "border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                  : "border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/10 dark:text-slate-300"
          }`}
        >
          <span className="h-2 w-2 rounded-full bg-current" />

          {currentLabel
            ? es
              ? currentLabel.es
              : currentLabel.en
            : savedStatus}
        </span>
      </div>

      {/* =====================================================
          STATUS SELECTOR
      ===================================================== */}

      {canManage && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <select
            aria-label={
              es ? "Seleccionar estado" : "Select status"
            }
            value={status}
            disabled={isPending}
            onChange={(event) => {
              setStatus(event.target.value);
              setSuccess(false);
              setError("");
            }}
            className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-950 outline-none transition focus:border-blue-500 disabled:opacity-60 dark:border-white/15 dark:bg-[#18212b] dark:text-white"
          >
            {!options.some(
              (option) => option.value === status,
            ) && (
              <option value={status} disabled>
                {labels[status]
                  ? es
                    ? labels[status].es
                    : labels[status].en
                  : status}
              </option>
            )}

            {options.map((option) => (
              <option
                key={option.value}
                value={option.value}
              >
                {es ? option.es : option.en}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSave}
            disabled={
              isPending ||
              status === savedStatus
            }
            className="min-h-11 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            {isPending
              ? es
                ? "Guardando..."
                : "Saving..."
              : es
                ? "Guardar estado"
                : "Save status"}
          </button>
        </div>
      )}

      {/* =====================================================
          ERROR MESSAGE
      ===================================================== */}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 p-3"
        >
          <p className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        </div>
      )}

      {/* =====================================================
          SUCCESS MESSAGE
      ===================================================== */}

      {success && !error && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3"
        >
          <p className="text-sm text-emerald-600 dark:text-emerald-400">
            {es
              ? "Estado actualizado correctamente."
              : "Project status updated successfully."}
          </p>
        </div>
      )}
    </section>
  );
}
