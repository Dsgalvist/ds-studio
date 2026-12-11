"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";
import type { InvitationActionState } from "@/backend/invitations/actions";

export async function assignProjectAdmin(
  _previous: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  const lang = formData.get("lang") === "es" ? "es" : "en";
  const es = lang === "es";
  const projectId = String(formData.get("projectId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(projectId) || !uuid.test(userId))
    return {
      error: es ? "Identificadores inválidos." : "Invalid identifiers.",
    };
  const supabase = await createClient();
  const { error } = await supabase.rpc("ds_assign_project_admin", {
    p_project_id: projectId,
    p_user_id: userId,
  });
  if (error)
    return {
      error: es
        ? "No se pudo asignar el administrador. Verifica los permisos y la membresía."
        : "Unable to assign administrator. Check permissions and membership.",
    };
  revalidatePath(`/${lang}/portal/projects/${projectId}`, "layout");
  revalidatePath(`/${lang}/portal/admin/dashboard`);
  return {
    success: es ? "Administrador asignado." : "Administrator assigned.",
  };
}
