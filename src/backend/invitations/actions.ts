"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/backend/supabase/admin";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

export type InvitationActionState = {
  error?: string;
  success?: string;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type MemberOperation = "assign" | "revoke" | "reactivate";

function readText(formData: FormData, field: string): string {
  const value = formData.get(field);

  return typeof value === "string" ? value.trim() : "";
}

function getFields(formData: FormData) {
  const requestedLang = readText(formData, "lang");

  const lang = isLocale(requestedLang) ? requestedLang : "en";

  return {
    lang,
    es: lang === "es",
    projectId: readText(formData, "projectId"),
    userId: readText(formData, "userId"),
  };
}

function refreshProject(projectId: string) {
  for (const lang of ["en", "es"]) {
    revalidatePath(`/${lang}/portal/admin/dashboard`);

    revalidatePath(`/${lang}/portal/client/dashboard`);

    revalidatePath(`/${lang}/portal/projects/${projectId}`, "layout");
  }
}

// ============================================================
// MEMBER MANAGEMENT
// ============================================================

async function manageMember(
  formData: FormData,
  operation: MemberOperation,
): Promise<InvitationActionState> {
  const { es, projectId, userId } = getFields(formData);

  if (!uuidPattern.test(projectId) || !uuidPattern.test(userId)) {
    return {
      error: es
        ? "El proyecto o usuario no es válido."
        : "Invalid project or user.",
    };
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: es ? "Inicia sesión nuevamente." : "Please sign in again.",
    };
  }

  const [verification, role, access] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),

    supabase.rpc("ds_current_role"),

    supabase.rpc("ds_is_project_admin", {
      p_project_id: projectId,
    }),
  ]);

  if (
    verification.error ||
    verification.data !== true ||
    role.error ||
    role.data !== "admin" ||
    access.error ||
    access.data !== true
  ) {
    return {
      error: es
        ? "No tienes permiso para gestionar este equipo."
        : "You do not have permission to manage this team.",
    };
  }

  // Prevent accidental removal of the current administrator.

  if (operation === "revoke" && userId === user.id) {
    return {
      error: es
        ? "No puedes revocar tu propio acceso desde este módulo."
        : "You cannot revoke your own access from this module.",
    };
  }

  const parameters = {
    p_project_id: projectId,
    p_user_id: userId,
  };

  const result =
    operation === "assign"
      ? await supabase.rpc("ds_assign_project_member", parameters)
      : operation === "revoke"
        ? await supabase.rpc("ds_revoke_project_member", parameters)
        : await supabase.rpc("ds_reactivate_project_member", parameters);

  if (result.error) {
    console.error("[Members] Operation failed:", {
      operation,
      projectId,
      code: result.error.code,
      message: result.error.message,
    });

    if (result.error.code === "42501") {
      return {
        error: es
          ? "No tienes permiso para realizar esta operación."
          : "You do not have permission to perform this operation.",
      };
    }

    return {
      error: es
        ? "No se pudo actualizar el acceso. Comprueba el usuario y las restricciones del proyecto."
        : "Unable to update access. Check the user and project restrictions.",
    };
  }

  refreshProject(projectId);

  const messages = {
    assign: {
      es: "Miembro asignado correctamente.",
      en: "Member assigned successfully.",
    },
    revoke: {
      es: "Acceso revocado correctamente.",
      en: "Access revoked successfully.",
    },
    reactivate: {
      es: "Acceso reactivado correctamente.",
      en: "Access reactivated successfully.",
    },
  };

  return {
    success: es ? messages[operation].es : messages[operation].en,
  };
}

// ============================================================
// ASSIGN MEMBER
// ============================================================

export async function assignProjectMember(
  _state: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  return manageMember(formData, "assign");
}

// ============================================================
// REVOKE MEMBER
// ============================================================

export async function revokeProjectMember(
  _state: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  return manageMember(formData, "revoke");
}

// ============================================================
// REACTIVATE MEMBER
// ============================================================

export async function reactivateProjectMember(
  _state: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  return manageMember(formData, "reactivate");
}

// ============================================================
// LEGACY INVITATION COMPATIBILITY
// ============================================================

export async function inviteClient(
  _state: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  const { es, lang, projectId } = getFields(formData);
  const email = readText(formData, "email").toLowerCase();
  const fullName = readText(formData, "fullName");
  const fail = (spanish: string, english: string): InvitationActionState => ({
    error: es ? spanish : english,
  });
  if (
    !uuidPattern.test(projectId) ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    fullName.length > 200
  ) {
    return fail("Revisa el correo y el nombre.", "Check the email and name.");
  }
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user)
    return fail("Inicia sesión nuevamente.", "Please sign in again.");
  const [verified, role, access] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),
    supabase.rpc("ds_current_role"),
    supabase.rpc("ds_is_project_admin", { p_project_id: projectId }),
  ]);
  if (
    verified.error ||
    verified.data !== true ||
    role.error ||
    role.data !== "admin" ||
    access.error ||
    access.data !== true
  ) {
    return fail("No tienes permiso.", "Permission denied.");
  }
  let invited = false;
  try {
    const admin = createAdminClient();
    let targetId: string | undefined;
    let confirmed = false;
    let exhausted = false;
    for (let page = 1; page <= 100; page++) {
      const result = await admin.auth.admin.listUsers({ page, perPage: 100 });
      if (result.error) throw result.error;
      const match = result.data.users.find(
        (u) => u.email?.toLowerCase() === email,
      );
      if (match) {
        targetId = match.id;
        confirmed = Boolean(match.email_confirmed_at);
        break;
      }
      if (result.data.users.length < 100) {
        exhausted = true;
        break;
      }
    }
    if (!targetId) {
      if (!exhausted)
        return fail(
          "No se pudo completar la búsqueda.",
          "Unable to complete user lookup.",
        );
      if (fullName.length < 2)
        return fail(
          "Introduce el nombre del nuevo usuario.",
          "Enter the new user's name.",
        );
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
      if (!siteUrl) throw new Error("Missing site URL");
      const redirectTo = new URL(`/${lang}/auth/confirm`, siteUrl).toString();
      const result = await admin.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName },
        redirectTo,
      });
      if (result.error || !result.data.user)
        return fail(
          "No se pudo enviar la invitación. Revisa el correo o vuelve a intentar.",
          "Unable to send invitation. Check the email or retry.",
        );
      targetId = result.data.user.id;
      invited = true;
    }
    const assignment = new FormData();
    assignment.set("lang", lang);
    assignment.set("projectId", projectId);
    assignment.set("userId", targetId);
    const result = await manageMember(assignment, "assign");
    if (result.error)
      return invited
        ? fail(
            "Invitación enviada, pero no se asignó el acceso. Reintenta con el mismo correo.",
            "Invitation sent, but access was not assigned. Retry with the same email.",
          )
        : result;
    return {
      success: invited
        ? es
          ? "Invitación enviada y acceso asignado. Pendiente de activación."
          : "Invitation sent and access assigned. Activation pending."
        : confirmed
          ? es
            ? "Usuario existente asignado correctamente."
            : "Existing user assigned successfully."
          : es
            ? "Acceso asignado. El usuario debe confirmar su cuenta; no se ha enviado otro correo."
            : "Access assigned. The user must confirm their account; no new email was sent.",
    };
  } catch {
    return invited
      ? fail(
          "Invitación enviada; verifica la asignación.",
          "Invitation sent; verify assignment.",
        )
      : fail(
          "No se pudo completar la operación.",
          "Unable to complete the operation.",
        );
  }
}

export async function revokeInvitation(
  _state: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  const { es } = getFields(formData);

  return {
    error: es
      ? "El sistema anterior de invitaciones ya no está disponible."
      : "The previous invitation system is no longer available.",
  };
}
