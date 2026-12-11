"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";
export type DeliveryActionState = { error?: string; success?: string };
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}
export async function mutateDelivery(
  _previous: DeliveryActionState,
  formData: FormData,
): Promise<DeliveryActionState> {
  const lang = readText(formData, "lang");
  const t = (es: string, en: string) => (lang === "es" ? es : en);
  const fail = (es: string, en: string) => ({ error: t(es, en) });
  const projectId = readText(formData, "projectId"),
    deliveryId = readText(formData, "deliveryId"),
    operation = readText(formData, "operation");
  if (
    !["es", "en"].includes(lang) ||
    !UUID_RE.test(projectId) ||
    ![
      "create",
      "update",
      "schedule",
      "deliver",
      "cancel",
      "reopen",
      "delete",
    ].includes(operation)
  )
    return fail("Solicitud inválida.", "Invalid request.");
  if (operation !== "create" && !UUID_RE.test(deliveryId))
    return fail("Entrega inválida.", "Invalid delivery.");
  const title = readText(formData, "title"),
    description = readText(formData, "description"),
    scheduledAt = readText(formData, "scheduledAt");
  const expectedStatus = readText(formData, "expectedStatus"),
    newStatus = readText(formData, "newStatus");
  if (
    ["create", "update"].includes(operation) &&
    (!title || title.length > 150 || description.length > 2000)
  )
    return fail(
      "Revisa el título y la descripción.",
      "Check the title and description.",
    );
  let scheduleISO = "";
  if (
    operation === "schedule" ||
    (operation === "create" && scheduledAt) ||
    (operation === "reopen" && newStatus === "scheduled")
  ) {
    const date = new Date(scheduledAt);
    if (
      !scheduledAt.endsWith("Z") ||
      !Number.isFinite(date.getTime()) ||
      date.getTime() <= Date.now()
    )
      return fail(
        "Selecciona una fecha futura válida.",
        "Select a valid future date.",
      );
    scheduleISO = date.toISOString();
  }
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user)
      return fail("Inicia sesión nuevamente.", "Please sign in again.");
    const [verified, role, permission] = await Promise.all([
      supabase.rpc("ds_is_verified_user"),
      supabase.rpc("ds_current_role"),
      supabase.rpc("ds_is_project_admin", { p_project_id: projectId }),
    ]);
    if (
      verified.error ||
      role.error ||
      permission.error ||
      verified.data !== true ||
      role.data !== "admin" ||
      permission.data !== true
    )
      return fail(
        "No tienes permisos para gestionar entregas.",
        "You do not have permission to manage deliveries.",
      );
    if (operation !== "create") {
      const { data: delivery, error } = await supabase
        .from("deliveries")
        .select("id, project_id, status")
        .eq("id", deliveryId)
        .eq("project_id", projectId)
        .maybeSingle();
      if (error || !delivery)
        return fail("No se encontró la entrega.", "Delivery not found.");
      const closed =
        delivery.status === "delivered" || delivery.status === "cancelled";
      if (operation === "delete") {
        if (delivery.status !== "cancelled")
          return fail(
            "Solo puedes eliminar entregas canceladas.",
            "Only cancelled deliveries can be deleted.",
          );
      } else if (operation === "reopen") {
        if (!closed || delivery.status !== expectedStatus)
          return fail(
            "El estado de la entrega cambió. Actualiza la página.",
            "The delivery status changed. Refresh the page.",
          );
      } else if (closed)
        return fail(
          "Esta entrega ya está cerrada.",
          "This delivery is already closed.",
        );
      if (operation === "deliver" && delivery.status !== "scheduled")
        return fail(
          "Primero debes programar la entrega.",
          "Schedule the delivery first.",
        );
    }
    if (
      operation === "reopen" &&
      ((expectedStatus !== "cancelled" && expectedStatus !== "delivered") ||
        (newStatus !== "pending" &&
          newStatus !== "scheduled" &&
          !(expectedStatus === "delivered" && newStatus === "cancelled")))
    )
      return fail("Cambio de estado inválido.", "Invalid status change.");
    const result = await (async () => {
      switch (operation) {
        case "create":
          return supabase.rpc("ds_create_delivery", {
            p_project_id: projectId,
            p_title: title,
            ...(scheduleISO ? { p_scheduled_at: scheduleISO } : {}),
            ...(description ? { p_description: description } : {}),
          });
        case "update":
          return supabase.rpc("ds_update_delivery", {
            p_delivery_id: deliveryId,
            p_title: title,
            p_description: description,
          });
        case "schedule":
          return supabase.rpc("ds_schedule_delivery", {
            p_delivery_id: deliveryId,
            p_scheduled_at: scheduleISO,
          });
        case "deliver":
          return supabase.rpc("ds_mark_delivery_delivered", {
            p_delivery_id: deliveryId,
          });
        case "cancel":
          return supabase.rpc("ds_cancel_delivery", {
            p_delivery_id: deliveryId,
          });
        case "delete":
          return supabase.rpc("ds_delete_delivery", {
            p_project_id: projectId,
            p_delivery_id: deliveryId,
          });
        case "reopen": {
          if (
            (expectedStatus !== "cancelled" &&
              expectedStatus !== "delivered") ||
            (newStatus !== "pending" &&
              newStatus !== "scheduled" &&
              newStatus !== "cancelled")
          )
            throw new Error("Invalid status");
          return supabase.rpc("ds_reopen_delivery", {
            p_project_id: projectId,
            p_delivery_id: deliveryId,
            p_expected_status: expectedStatus,
            p_new_status: newStatus,
            ...(scheduleISO ? { p_scheduled_at: scheduleISO } : {}),
          });
        }
        default:
          throw new Error("Invalid operation");
      }
    })();
    if (result.error || !result.data) {
      console.error("[deliveries]", operation, result.error?.code);
      return fail(
        "No fue posible completar la operación. Verifica el estado de la entrega.",
        "Unable to complete the operation. Check the delivery status.",
      );
    }
    for (const locale of ["es", "en"]) {
      revalidatePath(`/${locale}/portal/projects/${projectId}`, "layout");
      revalidatePath(`/${locale}/portal/admin/dashboard`);
      revalidatePath(`/${locale}/portal/client/dashboard`);
    }
    return {
      success:
        operation === "delete"
          ? t(
              "Entrega eliminada correctamente.",
              "Delivery deleted successfully.",
            )
          : t(
              "Entrega actualizada correctamente.",
              "Delivery updated successfully.",
            ),
    };
  } catch {
    return fail(
      "Ocurrió un error inesperado.",
      "An unexpected error occurred.",
    );
  }
}
