"use client";

import { useState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";

import {
  Building2,
  BriefcaseBusiness,
  Wallet,
  Users,
  CheckCircle2,
  Plus,
  ChevronRight,
  LoaderCircle,
} from "lucide-react";

import { createProject } from "@/backend/projects/actions";

import type { Database } from "@/shared/types/database.types";

type Company = Pick<
  Database["public"]["Tables"]["companies"]["Row"],
  "id" | "name" | "city"
>;

type Currency =
  Database["public"]["Enums"]["project_currency"];

type Props = {
  lang: string;
  companies: Company[];
  administratorName: string;
  administratorAvatarUrl?: string | null;
  administrators: { id: string; full_name: string; avatarUrl?: string | null }[];
  error?: string;
};

const inputClass =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 dark:border-white/10 dark:bg-[#101826] dark:text-white";

const labelClass =
  "mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200";

const sectionClass =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#151E2B] sm:p-7";

const services = [
  {
    value: "Web Development",
    es: "Desarrollo web",
    en: "Web development",
  },
  {
    value: "Web Application",
    es: "Aplicación web",
    en: "Web application",
  },
  {
    value: "Mobile Application",
    es: "Aplicación móvil",
    en: "Mobile application",
  },
  {
    value: "Software Development",
    es: "Desarrollo de software",
    en: "Software development",
  },
  {
    value: "AI and Automation",
    es: "Inteligencia artificial y automatización",
    en: "AI and automation",
  },
  {
    value: "UI/UX Design",
    es: "Diseño UI/UX",
    en: "UI/UX design",
  },
  {
    value: "Brand Identity",
    es: "Identidad visual",
    en: "Brand identity",
  },
  {
    value: "Digital Marketing",
    es: "Marketing digital",
    en: "Digital marketing",
  },
  {
    value: "Maintenance",
    es: "Mantenimiento",
    en: "Maintenance",
  },
  {
    value: "Consulting",
    es: "Consultoría",
    en: "Consulting",
  },
  {
    value: "Other",
    es: "Otro",
    en: "Other",
  },
];

const statuses = [
  {
    value: "lead",
    es: "Prospecto",
    en: "Lead",
  },
  {
    value: "pending",
    es: "Pendiente",
    en: "Pending",
  },
  {
    value: "active",
    es: "Activo",
    en: "Active",
  },
  {
    value: "on_hold",
    es: "En pausa",
    en: "On hold",
  },
  {
    value: "completed",
    es: "Completado",
    en: "Completed",
  },
  {
    value: "cancelled",
    es: "Cancelado",
    en: "Cancelled",
  },
];

const messages: Record<
  string,
  { es: string; en: string }
> = {
  invalid_fields: {
    es: "Revisa los datos del proyecto.",
    en: "Check the project details.",
  },

  invalid_company: {
    es: "Selecciona una empresa válida.",
    en: "Select a valid company.",
  },

  invalid_company_mode: {
    es: "Selecciona cómo deseas registrar la empresa.",
    en: "Select how you want to register the company.",
  },

  invalid_currency: {
    es: "Selecciona una moneda válida.",
    en: "Select a valid currency.",
  },

  invalid_status: {
    es: "Selecciona un estado válido.",
    en: "Select a valid status.",
  },

  invalid_budget: {
    es: "Introduce un presupuesto no negativo con máximo dos decimales.",
    en: "Enter a nonnegative budget with at most two decimal places.",
  },

  unauthorized: {
    es: "No tienes permiso para crear proyectos.",
    en: "You do not have permission to create projects.",
  },

  creation_failed: {
    es: "No se pudo crear el proyecto. Intenta nuevamente.",
    en: "Unable to create the project. Please try again.",
  },

  creation_unconfirmed: {
    es: "No se pudo confirmar el resultado de la creación. Revisa tus proyectos antes de volver a intentarlo.",
    en: "The creation result could not be confirmed. Check your projects before retrying.",
  },
};

function SubmitButton({ es }: { es: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
    >
      {pending ? (
        <LoaderCircle className="h-4 w-4 animate-spin" />
      ) : (
        <Plus className="h-4 w-4" />
      )}

      {pending
        ? es
          ? "Creando proyecto..."
          : "Creating project..."
        : es
          ? "Crear proyecto"
          : "Create project"}
    </button>
  );
}

export default function NewProjectForm({
  lang,
  companies,
  administratorName,
  administratorAvatarUrl,
  administrators,
  error,
}: Props) {
  const es = lang === "es";
  const [selectedAdmins, setSelectedAdmins] = useState<string[]>([]);

  const [companyMode, setCompanyMode] = useState<
    "new" | "existing"
  >("new");

  const [companyId, setCompanyId] = useState("");

  const [companyName, setCompanyName] = useState("");

  const [projectName, setProjectName] = useState("");

  const [serviceType, setServiceType] = useState("");

  const [currency, setCurrency] =
    useState<Currency>("CAD");

  const [budget, setBudget] = useState("0");

  const [status, setStatus] = useState("pending");

  const selectedCompany = companies.find(
    (company) => company.id === companyId,
  );

  const selectedService = services.find(
    (service) => service.value === serviceType,
  );

  const selectedStatus = statuses.find(
    (item) => item.value === status,
  );

  const numericBudget = Number(budget);

  const formattedBudget =
    budget !== "" &&
    Number.isFinite(numericBudget) &&
    numericBudget >= 0
      ? new Intl.NumberFormat(
          es ? "es-CO" : "en-CA",
          {
            style: "currency",
            currency,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          },
        ).format(numericBudget)
      : "—";

  const message = error
    ? messages[error] ?? messages.creation_failed
    : null;

  return (
    <form
      action={createProject}
      className="space-y-6"
    >
      <input
        type="hidden"
        name="locale"
        value={lang}
      />

      <input
        type="hidden"
        name="company_mode"
        value={companyMode}
      />

      {message && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          {es ? message.es : message.en}
        </div>
      )}

      {/* COMPANY INFORMATION */}

      <section className={sectionClass}>
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
            <Building2 className="h-5 w-5" />
          </div>

          <div>
            <h2 className="text-lg font-semibold">
              {es
                ? "1. Empresa"
                : "1. Company"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Registra una empresa nueva o utiliza una existente."
                : "Register a new company or use an existing one."}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={companyMode === "new"}
            onClick={() => setCompanyMode("new")}
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition ${
              companyMode === "new"
                ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10"
                : "border-slate-200 hover:border-blue-400 dark:border-white/10"
            }`}
          >
            <Plus className="h-5 w-5 shrink-0 text-blue-600" />

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {es
                  ? "Nueva empresa"
                  : "New company"}
              </p>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {es
                  ? "Crear empresa y proyecto."
                  : "Create company and project."}
              </p>
            </div>

            {companyMode === "new" && (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-blue-600" />
            )}
          </button>

          <button
            type="button"
            disabled={companies.length === 0}
            aria-pressed={companyMode === "existing"}
            onClick={() =>
              setCompanyMode("existing")
            }
            className={`flex items-center gap-3 rounded-xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
              companyMode === "existing"
                ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10"
                : "border-slate-200 hover:border-blue-400 dark:border-white/10"
            }`}
          >
            <Building2 className="h-5 w-5 shrink-0 text-blue-600" />

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {es
                  ? "Empresa existente"
                  : "Existing company"}
              </p>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {companies.length === 0
                  ? es
                    ? "No hay empresas disponibles."
                    : "No companies available."
                  : es
                    ? "Agregar otro proyecto."
                    : "Add another project."}
              </p>
            </div>

            {companyMode === "existing" && (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-blue-600" />
            )}
          </button>
        </div>

        {companyMode === "new" ? (
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <label
                htmlFor="company_name"
                className={labelClass}
              >
                {es
                  ? "Nombre de la empresa"
                  : "Company name"}{" "}
                *
              </label>

              <input
                id="company_name"
                name="company_name"
                required
                maxLength={200}
                value={companyName}
                onChange={(event) =>
                  setCompanyName(event.target.value)
                }
                className={inputClass}
                placeholder={
                  es
                    ? "Nombre comercial"
                    : "Business name"
                }
              />
            </div>

            <div>
              <label
                htmlFor="company_city"
                className={labelClass}
              >
                {es ? "Ciudad" : "City"}
              </label>

              <input
                id="company_city"
                name="company_city"
                maxLength={150}
                className={inputClass}
                placeholder="Calgary / Bogotá"
              />
            </div>

            <div>
              <label
                htmlFor="company_address"
                className={labelClass}
              >
                {es ? "Dirección" : "Address"}
              </label>

              <input
                id="company_address"
                name="company_address"
                maxLength={500}
                className={inputClass}
                autoComplete="street-address"
              />
            </div>
          </div>
        ) : (
          <div className="mt-6">
            <label
              htmlFor="company_id"
              className={labelClass}
            >
              {es
                ? "Seleccionar empresa"
                : "Select company"}{" "}
              *
            </label>

            <select
              id="company_id"
              name="company_id"
              required
              value={companyId}
              onChange={(event) =>
                setCompanyId(event.target.value)
              }
              className={inputClass}
            >
              <option value="">
                {es
                  ? "Seleccionar empresa"
                  : "Select a company"}
              </option>

              {companies.map((company) => (
                <option
                  key={company.id}
                  value={company.id}
                >
                  {company.name}
                  {company.city
                    ? ` · ${company.city}`
                    : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* PROJECT INFORMATION */}

      <section className={sectionClass}>
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
            <BriefcaseBusiness className="h-5 w-5" />
          </div>

          <div>
            <h2 className="text-lg font-semibold">
              {es
                ? "2. Información del proyecto"
                : "2. Project information"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Define el servicio y los objetivos del proyecto."
                : "Define the service and project objectives."}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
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
              value={projectName}
              onChange={(event) =>
                setProjectName(event.target.value)
              }
              className={inputClass}
              placeholder={
                es
                  ? "Rediseño del sitio web"
                  : "Website redesign"
              }
            />
          </div>

          <div>
            <label
              htmlFor="service_type"
              className={labelClass}
            >
              {es
                ? "Tipo de servicio"
                : "Service type"}{" "}
              *
            </label>

            <select
              id="service_type"
              name="service_type"
              required
              value={serviceType}
              onChange={(event) =>
                setServiceType(event.target.value)
              }
              className={inputClass}
            >
              <option value="">
                {es
                  ? "Seleccionar servicio"
                  : "Select service"}
              </option>

              {services.map((service) => (
                <option
                  key={service.value}
                  value={service.value}
                >
                  {es ? service.es : service.en}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="description"
              className={labelClass}
            >
              {es ? "Descripción" : "Description"}
            </label>

            <textarea
              id="description"
              name="description"
              rows={4}
              maxLength={5000}
              className={inputClass}
              placeholder={
                es
                  ? "Describe los objetivos principales..."
                  : "Describe the main objectives..."
              }
            />
          </div>

          <div>
            <label
              htmlFor="included_scope"
              className={labelClass}
            >
              {es
                ? "Alcance incluido"
                : "Included scope"}
            </label>

            <textarea
              id="included_scope"
              name="included_scope"
              rows={5}
              maxLength={5000}
              className={inputClass}
              placeholder={
                es
                  ? "Servicios, funcionalidades y entregables incluidos..."
                  : "Included services, features and deliverables..."
              }
            />
          </div>

          <div>
            <label
              htmlFor="excluded_scope"
              className={labelClass}
            >
              {es
                ? "Alcance excluido"
                : "Excluded scope"}
            </label>

            <textarea
              id="excluded_scope"
              name="excluded_scope"
              rows={5}
              maxLength={5000}
              className={inputClass}
              placeholder={
                es
                  ? "Servicios y funcionalidades no incluidos..."
                  : "Excluded services and features..."
              }
            />
          </div>
        </div>
      </section>

      {/* FINANCIAL CONFIGURATION */}

      <section className={sectionClass}>
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
            <Wallet className="h-5 w-5" />
          </div>

          <div>
            <h2 className="text-lg font-semibold">
              {es
                ? "3. Configuración financiera"
                : "3. Financial configuration"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Define la moneda y el presupuesto inicial del proyecto."
                : "Define the currency and initial project budget."}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div>
            <label
              htmlFor="currency"
              className={labelClass}
            >
              {es ? "Moneda" : "Currency"} *
            </label>

            <select
              id="currency"
              name="currency"
              value={currency}
              onChange={(event) => {
                const value = event.target.value;

                if (value === "CAD" || value === "COP") {
                  setCurrency(value);
                }
              }}
              className={inputClass}
            >
              <option value="CAD">
                {es
                  ? "Dólar canadiense · CAD"
                  : "Canadian dollar · CAD"}
              </option>

              <option value="COP">
                {es
                  ? "Peso colombiano · COP"
                  : "Colombian peso · COP"}
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="initial_amount"
              className={labelClass}
            >
              {es
                ? "Presupuesto inicial"
                : "Initial budget"}{" "}
              ({currency})
            </label>

            <input
              id="initial_amount"
              name="initial_amount"
              type="number"
              min="0"
              max="9999999999999.99"
              step="0.01"
              inputMode="decimal"
              required
              value={budget}
              onChange={(event) =>
                setBudget(event.target.value)
              }
              className={inputClass}
              placeholder="0.00"
            />
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 p-5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {es
              ? "Presupuesto inicial"
              : "Initial budget"}
          </p>

          <p className="mt-2 break-words text-2xl font-semibold text-emerald-700 dark:text-emerald-300">
            {formattedBudget}
          </p>

          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {es
              ? "Este valor representa el presupuesto inicial, no un pago recibido. Los pagos y servicios adicionales se registrarán desde Finanzas."
              : "This amount represents the initial budget, not a received payment. Payments and additional services will be recorded in Finances."}
          </p>
        </div>
      </section>

      {/* STATUS AND TEAM */}

      <section className={sectionClass}>
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
            <Users className="h-5 w-5" />
          </div>

          <div>
            <h2 className="text-lg font-semibold">
              {es
                ? "4. Estado y equipo"
                : "4. Status and team"}
            </h2>

            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {es
                ? "Configura el estado inicial y el responsable del proyecto."
                : "Configure the initial status and project administrator."}
            </p>
          </div>
        </div>

        <div className="mt-6">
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
            value={status}
            onChange={(event) =>
              setStatus(event.target.value)
            }
            className={inputClass}
          >
            {statuses.map((item) => (
              <option
                key={item.value}
                value={item.value}
              >
                {es ? item.es : item.en}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 p-4 dark:border-white/10">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {es
              ? "Administrador responsable"
              : "Project administrator"}
          </p>

          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
              {administratorAvatarUrl ? <img src={administratorAvatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : administratorName
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part.charAt(0))
                .join("")
                .toUpperCase()}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {administratorName}
              </p>

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {es
                  ? "Administrador del proyecto"
                  : "Project administrator"}
              </p>
            </div>

            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          </div>
          {administrators.map((admin) => (
            <label key={admin.id} className="mt-3 flex cursor-pointer items-center gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">{admin.avatarUrl ? <img src={admin.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : admin.full_name.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase()}</span>
              <span className="flex-1 text-sm font-semibold">{admin.full_name}</span>
              <input type="checkbox" name="administrator_ids" value={admin.id} checked={selectedAdmins.includes(admin.id)} onChange={e => setSelectedAdmins(old => e.target.checked ? [...old, admin.id] : old.filter(id => id !== admin.id))} />
            </label>
          ))}
          <p className="mt-3 text-xs text-slate-500">{selectedAdmins.length + 1} {es ? (selectedAdmins.length === 0 ? "administrador seleccionado" : "administradores seleccionados") : (selectedAdmins.length === 0 ? "selected administrator" : "selected administrators")}</p>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {es
            ? "Tu cuenta quedará asignada automáticamente. Podrás agregar otros administradores y clientes desde el módulo de miembros. Las fechas se configurarán desde Entregas."
            : "Your account will be assigned automatically. You can add other administrators and clients from the members module. Dates will be configured in Deliveries."}
        </p>
      </section>

      {/* PROJECT SUMMARY */}

      <section className={sectionClass}>
        <h2 className="text-lg font-semibold">
          {es
            ? "5. Resumen del proyecto"
            : "5. Project summary"}
        </h2>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {es
            ? "Revisa la información antes de crear el proyecto."
            : "Review the information before creating the project."}
        </p>

        <div className="mt-5 divide-y divide-slate-100 dark:divide-white/10">
          {[
            {
              label: es ? "Empresa" : "Company",
              value:
                companyMode === "new"
                  ? companyName || "—"
                  : selectedCompany?.name || "—",
            },
            {
              label: es ? "Proyecto" : "Project",
              value: projectName || "—",
            },
            {
              label: es ? "Servicio" : "Service",
              value: selectedService
                ? es
                  ? selectedService.es
                  : selectedService.en
                : "—",
            },
            {
              label: es ? "Moneda" : "Currency",
              value: currency,
            },
            {
              label: es
                ? "Presupuesto inicial"
                : "Initial budget",
              value: formattedBudget,
            },
            {
              label: es ? "Estado" : "Status",
              value: selectedStatus
                ? es
                  ? selectedStatus.es
                  : selectedStatus.en
                : "—",
            },
            {
              label: es
                ? "Responsable"
                : "Administrator",
              value: [administratorName, ...administrators.filter(a => selectedAdmins.includes(a.id)).map(a => a.full_name)].join(", "),
            },
          ].map((item) => (
            <div
              key={item.label}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {item.label}
              </p>

              <p className="break-words text-sm font-semibold">
                {item.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-xl bg-slate-50 p-4 dark:bg-white/5">
          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />

          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {es
              ? "Después de crear el proyecto accederás a su espacio de trabajo para gestionar tareas, miembros, reuniones, entregas y finanzas."
              : "After creating the project, you will access its workspace to manage tasks, members, meetings, deliveries and finances."}
          </p>
        </div>
      </section>

      {/* FORM ACTIONS */}

      <div className="flex flex-wrap items-center justify-end gap-3 pb-8">
        <Link
          href={`/${lang}/portal/admin/dashboard#projects`}
          className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-medium transition hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10"
        >
          {es ? "Cancelar" : "Cancel"}
        </Link>

        <SubmitButton es={es} />
      </div>
    </form>
  );
}
