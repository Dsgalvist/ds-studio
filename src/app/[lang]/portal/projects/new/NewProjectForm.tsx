
"use client";

import { useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { createProject } from "@/backend/projects/actions";

type Admin = {
  id: string;
  full_name: string | null;
};

type Props = {
  lang: string;
  admins: Admin[];
  error?: string;
};

const inputClass =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#101826] dark:text-white";

const labelClass =
  "mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200";

const sectionClass =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151E2B] sm:p-7";

function SubmitButton({ es }: { es: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
    >
      {pending
        ? es
          ? "Creando..."
          : "Creating..."
        : es
          ? "Crear proyecto"
          : "Create project"}
    </button>
  );
}

export default function NewProjectForm({
  lang,
  admins,
  error,
}: Props) {
  const es = lang === "es";

  const [country, setCountry] = useState("CA");
  const [budget, setBudget] = useState("");
  const [weeks, setWeeks] = useState("");

  const [clientAccess, setClientAccess] =
    useState<"invite" | "later">("later");

  const currency = country === "CA" ? "CAD" : "COP";

  const numericBudget = Number(budget);

  const formattedBudget =
    budget !== "" && Number.isFinite(numericBudget)
      ? new Intl.NumberFormat(
          es ? "es-CO" : "en-CA",
          {
            style: "currency",
            currency,
            maximumFractionDigits: 2,
          },
        ).format(numericBudget)
      : "—";

  const messages: Record<
    string,
    { es: string; en: string }
  > = {
    invalid_fields: {
      es: "Revisa los datos del proyecto.",
      en: "Check the project details.",
    },
    invalid_country: {
      es: "País no válido.",
      en: "Invalid country.",
    },
    invalid_status: {
      es: "Estado no válido.",
      en: "Invalid status.",
    },
    missing_members: {
      es: "Selecciona al menos un administrador válido.",
      en: "Select at least one valid administrator.",
    },
    invalid_dates: {
      es: "Verifica las fechas del proyecto.",
      en: "Check the project dates.",
    },
    invalid_budget: {
      es: "El presupuesto debe ser positivo y tener máximo dos decimales.",
      en: "Budget must be nonnegative with at most two decimals.",
    },
    invalid_client_access: {
      es: "Configuración de acceso inválida.",
      en: "Invalid client access configuration.",
    },
    invalid_client_email: {
      es: "Introduce un correo válido para el cliente.",
      en: "Enter a valid client email.",
    },
    invalid_weeks: {
      es: "La duración debe estar entre 1 y 520 semanas.",
      en: "Duration must be between 1 and 520 weeks.",
    },
    creation_failed: {
      es: "No se pudo crear el proyecto. Revisa los permisos y la función SQL.",
      en: "Unable to create project. Check permissions and the SQL function.",
    },
    unauthorized: {
      es: "No tienes permiso para crear proyectos.",
      en: "You do not have permission to create projects.",
    },
  };

  const message = error
    ? messages[error] ?? messages.creation_failed
    : null;

  return (
    <form action={createProject} className="space-y-6">
      <input
        type="hidden"
        name="locale"
        value={lang}
      />

      {message && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          {es ? message.es : message.en}
        </div>
      )}

      {/* 1. GENERAL INFORMATION */}

      <section className={sectionClass}>
        <h2 className="text-lg font-semibold">
          {es
            ? "1. Cliente e información general"
            : "1. Client and general information"}
        </h2>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {es
            ? "Identifica al cliente y define el alcance inicial."
            : "Identify the client and define the initial scope."}
        </p>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="business_name"
              className={labelClass}
            >
              {es
                ? "Cliente o empresa"
                : "Client or business"}{" "}
              *
            </label>

            <input
              id="business_name"
              name="business_name"
              required
              maxLength={200}
              className={inputClass}
              placeholder={
                es
                  ? "Nombre de la empresa"
                  : "Company name"
              }
            />
          </div>

          <div>
            <label
              htmlFor="project_name"
              className={labelClass}
            >
              {es
                ? "Nombre del proyecto"
                : "Project name"}{" "}
              *
            </label>

            <input
              id="project_name"
              name="project_name"
              required
              maxLength={200}
              className={inputClass}
              placeholder={
                es
                  ? "Rediseño web"
                  : "Website redesign"
              }
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="project_type"
              className={labelClass}
            >
              {es
                ? "Tipo de proyecto"
                : "Project type"}
            </label>

            <select
              id="project_type"
              name="project_type"
              className={inputClass}
              defaultValue=""
            >
              <option value="">
                {es
                  ? "Seleccionar (opcional)"
                  : "Select (optional)"}
              </option>

              {[
                ["web_development", "Desarrollo web", "Web development"],
                ["web_app", "Aplicación web", "Web application"],
                ["mobile_app", "Aplicación móvil", "Mobile application"],
                ["ui_ux", "Diseño UI/UX", "UI/UX design"],
                ["branding", "Identidad visual", "Brand identity"],
                ["maintenance", "Mantenimiento", "Maintenance"],
                ["consulting", "Consultoría", "Consulting"],
                ["other", "Otro", "Other"],
              ].map(([value, spanish, english]) => (
                <option key={value} value={value}>
                  {es ? spanish : english}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="description"
              className={labelClass}
            >
              {es
                ? "Descripción y alcance preliminar"
                : "Description and preliminary scope"}
            </label>

            <textarea
              id="description"
              name="description"
              rows={4}
              maxLength={5000}
              className={inputClass}
              placeholder={
                es
                  ? "Describe los entregables y objetivos principales..."
                  : "Describe the main deliverables and objectives..."
              }
            />
          </div>
        </div>
      </section>

      {/* 2. COMMERCIAL CONFIGURATION */}

      <section className={sectionClass}>
        <h2 className="text-lg font-semibold">
          {es
            ? "2. Configuración comercial"
            : "2. Commercial configuration"}
        </h2>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {es
            ? "El presupuesto es orientativo; el valor contractual se define al firmar."
            : "The budget is indicative; the contract amount is defined upon signing."}
        </p>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="country"
              className={labelClass}
            >
              {es
                ? "País y moneda"
                : "Country and currency"}{" "}
              *
            </label>

            <select
              id="country"
              name="country"
              value={country}
              onChange={(e) =>
                setCountry(e.target.value)
              }
              className={inputClass}
            >
              <option value="CA">
                Canada · CAD
              </option>
              <option value="CO">
                Colombia · COP
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="estimated_budget"
              className={labelClass}
            >
              {es
                ? "Presupuesto inicial estimado"
                : "Initial estimated budget"}{" "}
              ({currency})
            </label>

            <input
              id="estimated_budget"
              name="estimated_budget"
              type="number"
              min="0"
              max="9999999999999.99"
              step="0.01"
              inputMode="decimal"
              value={budget}
              onChange={(e) =>
                setBudget(e.target.value)
              }
              className={inputClass}
              placeholder="1000.00"
            />
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-5 dark:border-blue-500/20 dark:bg-blue-500/10">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
            {es
              ? "Presupuesto de referencia"
              : "Reference budget"}
          </p>

          <p className="mt-2 break-words text-2xl font-semibold text-blue-700 dark:text-blue-300">
            {formattedBudget}
          </p>

          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            {es
              ? "No se contabiliza como contrato firmado ni como pago recibido."
              : "Not counted as a signed contract or a received payment."}
          </p>
        </div>
      </section>

      {/* 3. PLANNING */}

      <section className={sectionClass}>
        <h2 className="text-lg font-semibold">
          {es
            ? "3. Planificación"
            : "3. Planning"}
        </h2>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="status"
              className={labelClass}
            >
              {es
                ? "Estado inicial"
                : "Initial status"}
            </label>

            <select
              id="status"
              name="status"
              defaultValue="pending"
              className={inputClass}
            >
              {[
                ["lead", "Prospecto", "Lead"],
                ["pending", "Pendiente", "Pending"],
                ["active", "Activo", "Active"],
                ["on_hold", "En pausa", "On hold"],
                ["completed", "Completado", "Completed"],
                ["cancelled", "Cancelado", "Cancelled"],
              ].map(([value, spanish, english]) => (
                <option key={value} value={value}>
                  {es ? spanish : english}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="estimated_weeks"
              className={labelClass}
            >
              {es
                ? "Duración estimada (semanas)"
                : "Estimated duration (weeks)"}
            </label>

            <input
              id="estimated_weeks"
              name="estimated_weeks"
              type="number"
              min="1"
              max="520"
              step="1"
              value={weeks}
              onChange={(e) =>
                setWeeks(e.target.value)
              }
              className={inputClass}
              placeholder="6"
            />
          </div>

          <div>
            <label
              htmlFor="starts_on"
              className={labelClass}
            >
              {es
                ? "Fecha de inicio"
                : "Start date"}
            </label>

            <input
              id="starts_on"
              name="starts_on"
              type="date"
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="due_on"
              className={labelClass}
            >
              {es
                ? "Fecha de entrega"
                : "Due date"}
            </label>

            <input
              id="due_on"
              name="due_on"
              type="date"
              className={inputClass}
            />
          </div>
        </div>
      </section>

      {/* 4. PROJECT MEMBERS */}

      <section className={sectionClass}>
        <h2 className="text-lg font-semibold">
          {es
            ? "4. Responsables"
            : "4. Project members"}
        </h2>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {es
            ? "Selecciona a Diego, Sara o ambos. La RPC verifica sus permisos."
            : "Select either administrator or both. The RPC verifies permissions."}
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {admins.map((admin) => (
            <label
              key={admin.id}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-4 transition hover:border-blue-400 dark:border-white/10"
            >
              <input
                type="checkbox"
                name="member_ids"
                value={admin.id}
                defaultChecked
                className="h-4 w-4 accent-blue-600"
              />

              <span className="min-w-0 truncate text-sm font-medium">
                {admin.full_name ||
                  (es
                    ? "Administrador"
                    : "Administrator")}
              </span>
            </label>
          ))}
        </div>
      </section>

      {/* 5. CLIENT ACCESS */}

      <section className={sectionClass}>
        <h2 className="text-lg font-semibold">
          {es
            ? "5. Acceso inicial del cliente"
            : "5. Initial client access"}
        </h2>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {es
            ? "Puedes registrar una invitación al crear el proyecto o hacerlo después desde Accesos."
            : "Record an invitation when creating the project, or do it later in Access."}
        </p>

        <fieldset className="mt-5 space-y-3">
          <legend className="sr-only">
            {es
              ? "Acceso del cliente"
              : "Client access"}
          </legend>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 dark:border-white/10">
            <input
              type="radio"
              name="client_access"
              value="later"
              checked={clientAccess === "later"}
              onChange={() =>
                setClientAccess("later")
              }
              className="mt-1 accent-blue-600"
            />

            <span className="text-sm">
              {es
                ? "Configurar acceso más adelante"
                : "Set up access later"}
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4 dark:border-white/10">
            <input
              type="radio"
              name="client_access"
              value="invite"
              checked={clientAccess === "invite"}
              onChange={() =>
                setClientAccess("invite")
              }
              className="mt-1 accent-blue-600"
            />

            <span className="text-sm">
              {es
                ? "Registrar invitación ahora"
                : "Record an invitation now"}
            </span>
          </label>
        </fieldset>

        {clientAccess === "invite" && (
          <div className="mt-5">
            <label
              htmlFor="client_email"
              className={labelClass}
            >
              {es
                ? "Correo del cliente"
                : "Client email"}{" "}
              *
            </label>

            <input
              id="client_email"
              name="client_email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              className={inputClass}
              placeholder="client@example.com"
            />

            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
              {es
                ? "Se guardará la invitación, pero no se enviará un correo automático. Si falla, podrás reintentar desde Accesos sin recrear el proyecto."
                : "The invitation will be saved, but no automatic email will be sent. If it fails, retry from Access without recreating the project."}
            </p>
          </div>
        )}
      </section>

      {/* ACTIONS */}

      <div className="flex flex-wrap items-center justify-end gap-3 pb-8">
        <Link
          href={`/${lang}/portal/dashboard#projects`}
          className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-medium hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10"
        >
          {es ? "Cancelar" : "Cancel"}
        </Link>

        <SubmitButton es={es} />
      </div>
    </form>
  );
}
