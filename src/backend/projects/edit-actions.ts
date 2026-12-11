"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";

export type EditState = { error?: string; success?: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bucket = "ds-company-logos";
const read = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

export async function editProjectDetails(
  _: EditState,
  form: FormData,
): Promise<EditState> {
  const lang = read(form, "lang");
  const t = (es: string, en: string) => (lang === "es" ? es : en);
  const fail = (es: string, en: string): EditState => ({ error: t(es, en) });
  const projectId = read(form, "projectId");
  const operation = read(form, "operation");
  if (
    !uuid.test(projectId) ||
    !["es", "en"].includes(lang) ||
    !["project", "company"].includes(operation)
  )
    return fail("Solicitud inválida.", "Invalid request.");
  const name = read(form, "name");
  if (!name || name.length > 150)
    return fail("Nombre inválido.", "Invalid name.");
  try {
    const db = await createClient();
    const auth = await db.auth.getUser();
    if (auth.error || !auth.data.user)
      return fail("Inicia sesión nuevamente.", "Sign in again.");
    const [verified, role, access] = await Promise.all([
      db.rpc("ds_is_verified_user"),
      db.rpc("ds_current_role"),
      db.rpc("ds_is_project_admin", { p_project_id: projectId }),
    ]);
    if (
      verified.error ||
      role.error ||
      access.error ||
      verified.data !== true ||
      role.data !== "admin" ||
      access.data !== true
    )
      return fail("Acceso denegado.", "Access denied.");
    const project = await db
      .from("projects")
      .select("id, company_id, currency")
      .eq("id", projectId)
      .single();
    if (project.error || !project.data)
      return fail("Proyecto no disponible.", "Project unavailable.");
    if (operation === "project") {
      const service = read(form, "serviceType");
      const description = read(form, "description");
      const included = read(form, "includedScope");
      const excluded = read(form, "excludedScope");
      if (
        !service ||
        service.length > 150 ||
        [description, included, excluded].some((v) => v.length > 5000)
      )
        return fail("Revisa los campos del proyecto.", "Check project fields.");
      const result = await db.rpc("ds_update_project", {
        p_project_id: projectId,
        p_name: name,
        p_service_type: service,
        p_description: description,
        p_included_scope: included,
        p_excluded_scope: excluded,
        p_currency: project.data.currency,
      });
      if (result.error)
        return fail(
          "No se pudo actualizar el proyecto.",
          "Unable to update project.",
        );
    } else {
      const companyId = project.data.company_id;
      const permission = await db.rpc("ds_can_manage_company_logo", {
        p_company_id: companyId,
      });
      if (permission.error || permission.data !== true)
        return fail("Acceso denegado.", "Access denied.");
      const company = await db
        .from("companies")
        .select("logo_url")
        .eq("id", companyId)
        .single();
      if (company.error || !company.data)
        return fail("Empresa no disponible.", "Company unavailable.");
      const address = read(form, "address"),
        city = read(form, "city");
      if (address.length > 500 || city.length > 150)
        return fail("Revisa la dirección y ciudad.", "Check address and city.");
      let logo = company.data.logo_url ?? "";
      const file = form.get("logo");
      const remove = read(form, "removeLogo") === "yes";
      if (file instanceof File && file.size > 0) {
        if (remove || file.size > 5 * 1024 * 1024)
          return fail(
            "Selecciona un logo de hasta 5 MB sin marcar eliminar.",
            "Choose a logo up to 5 MB without selecting remove.",
          );
        const bytes = new Uint8Array(await file.arrayBuffer());
        const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
        const png = [137, 80, 78, 71, 13, 10, 26, 10].every(
          (v, i) => bytes[i] === v,
        );
        const webp =
          String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
          String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
        const ext =
          jpeg && file.type === "image/jpeg"
            ? "jpg"
            : png && file.type === "image/png"
              ? "png"
              : webp && file.type === "image/webp"
                ? "webp"
                : null;
        if (!ext)
          return fail("Formato de imagen inválido.", "Invalid image format.");
        logo = `${companyId}/${randomUUID()}.${ext}`;
        const upload = await db.storage
          .from(bucket)
          .upload(logo, bytes, { contentType: file.type, upsert: false });
        if (upload.error)
          return fail("No se pudo subir el logo.", "Unable to upload logo.");
      } else if (remove) logo = "";
      const result = await db.rpc("ds_update_company", {
        p_company_id: companyId,
        p_name: name,
        p_logo_url: logo,
        p_address: address,
        p_city: city,
      });
      // Retain previous objects: deleting them here could race another update.
      if (result.error)
        return fail(
          "No se pudo actualizar la empresa.",
          "Unable to update company.",
        );
    }
    for (const locale of ["es", "en"])
      revalidatePath(`/${locale}/portal`, "layout");
    return { success: t("Cambios guardados.", "Changes saved.") };
  } catch {
    return fail(
      "No se pudo confirmar la operación. Actualiza la página.",
      "Unable to confirm operation. Refresh the page.",
    );
  }
}
