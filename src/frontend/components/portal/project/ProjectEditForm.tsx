"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Building2 } from "lucide-react";
import { editProjectDetails, type EditState } from "@/backend/projects/edit-actions";
import type { Database } from "@/shared/types/database.types";

type Project = Database["public"]["Tables"]["projects"]["Row"];
type Company = Database["public"]["Tables"]["companies"]["Row"];
type Props = { lang: string; project: Project; company: Company | null; logoUrl: string | null };
const field = "w-full rounded-xl border border-slate-200 bg-transparent px-3 py-3 text-sm dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-blue-500";
const button = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10";

function Editor({ lang, project, company, logoUrl, mode, close }: Props & { mode: "project" | "company"; close: () => void }) {
  const router = useRouter();
  const t = (es: string, en: string) => lang === "es" ? es : en;
  const [state, action, pending] = useActionState(async (previous: EditState, form: FormData) => {
    const result = await editProjectDetails(previous, form);
    if (result.success) router.refresh();
    return result;
  }, {});
  const input = (label: string, name: string, value: string | null, maxLength: number, required = false) => <label className="block space-y-2"><span className="text-sm font-medium">{label}</span><input className={field} name={name} defaultValue={value ?? ""} maxLength={maxLength} required={required} /></label>;
  const area = (label: string, name: string, value: string | null) => <label className="block space-y-2"><span className="text-sm font-medium">{label}</span><textarea className={field} name={name} defaultValue={value ?? ""} rows={3} maxLength={5000}/></label>;
  return <section className="mt-5 rounded-2xl border border-slate-200 p-4 sm:p-6 dark:border-white/10" aria-label={mode === "project" ? t("Editar proyecto", "Edit project") : t("Editar empresa", "Edit company")}>
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang}/><input type="hidden" name="projectId" value={project.id}/><input type="hidden" name="operation" value={mode}/>
      <fieldset disabled={pending} className="space-y-4 disabled:opacity-60">
      {mode === "project" ? <>
        {input(t("Nombre del proyecto", "Project name"), "name", project.name, 150, true)}
        {input(t("Servicio", "Service"), "serviceType", project.service_type, 150, true)}
        {area(t("Descripción", "Description"), "description", project.description)}
        {area(t("Alcance incluido", "Included scope"), "includedScope", project.included_scope)}
        {area(t("Alcance excluido", "Excluded scope"), "excludedScope", project.excluded_scope)}
        <label className="block space-y-2"><span className="text-sm font-medium">{t("Moneda", "Currency")}</span><input readOnly value={project.currency} className={`${field} bg-slate-100 text-slate-500 dark:bg-white/5`}/></label>
        <p className="text-xs text-slate-500">{t("La moneda se conserva para proteger el historial financiero.", "Currency is preserved to protect financial history.")}</p>
      </> : company && <>
        {input(t("Nombre empresarial", "Company name"), "name", company.name, 150, true)}
        {input(t("Dirección", "Address"), "address", company.address, 500)}
        {input(t("Ciudad", "City"), "city", company.city, 150)}
        {logoUrl && <img src={logoUrl} alt={company.name} className="h-20 w-20 rounded-xl border border-slate-200 object-contain dark:border-white/10"/>}
        <label className="block space-y-2"><span className="text-sm font-medium">Logo (JPEG, PNG, WebP · 5 MB)</span><input className={field} type="file" name="logo" accept="image/jpeg,image/png,image/webp"/></label>
        {company.logo_url && <label className="flex items-center gap-2 text-sm text-rose-600"><input type="checkbox" name="removeLogo" value="yes"/>{t("Eliminar logo actual", "Remove current logo")}</label>}
        <p className="text-xs text-slate-500">{t("Los cambios de empresa se reflejan en todos sus proyectos.", "Company changes apply to all its projects.")}</p>
      </>}
      </fieldset>
      {state.error && <p role="alert" className="text-sm text-rose-600">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-emerald-600">{state.success}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={pending} onClick={close} className={button}>{t("Cerrar", "Close")}</button><button disabled={pending} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending ? t("Guardando...", "Saving...") : t("Guardar cambios", "Save changes")}</button></div>
    </form>
  </section>;
}

export default function ProjectEditForm(props: Props) {
  const [mode, setMode] = useState<"project" | "company" | null>(null);
  const es = props.lang === "es";
  return <div className="mt-5"><div className="flex flex-wrap gap-3">
    <button type="button" disabled={mode !== null} onClick={() => setMode("project")} className={button}><Pencil size={16}/>{es ? "Editar proyecto" : "Edit project"}</button>
    {props.company && <button type="button" disabled={mode !== null} onClick={() => setMode("company")} className={button}><Building2 size={16}/>{es ? "Editar empresa" : "Edit company"}</button>}
  </div>{mode && <Editor {...props} mode={mode} close={() => setMode(null)}/>}</div>;
}
