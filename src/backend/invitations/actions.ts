"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

export type InvitationActionState = {
  error?: string;
  success?: string;
};

function getFields(formData: FormData) {
  const rawLang = String(formData.get("lang") ?? "en");
  const lang = isLocale(rawLang) ? rawLang : "en";
  const projectId = String(formData.get("projectId") ?? "");

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(projectId)) {
    throw new Error("Invalid project");
  }

  return { lang, projectId };
}

export async function inviteClient(
  _state: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  let fields: ReturnType<typeof getFields>;

  try {
    fields = getFields(formData);
  } catch {
    return {
      error: "Invalid project / Proyecto inválido.",
    };
  }

  const { lang, projectId } = fields;

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return {
      error:
        lang === "es" ? "Introduce un correo válido." : "Enter a valid email.",
    };
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error:
        lang === "es" ? "Inicia sesión de nuevo." : "Please sign in again.",
    };
  }

  const { error } = await supabase.rpc("create_project_invitation", {
    p_project_id: projectId,
    p_email: email,
  });

  if (error) {
    console.error("Invitation creation failed:", error.message);

    return {
      error:
        lang === "es"
          ? "No se pudo crear la invitación. Comprueba los permisos o si ya existe."
          : "Could not create invitation. Check permissions or whether it already exists.",
    };
  }

  revalidatePath(`/${lang}/portal/projects/${projectId}`);

  return {
    success:
      lang === "es"
        ? "Invitación guardada. Todavía no se ha enviado ningún correo."
        : "Invitation saved. No email has been sent yet.",
  };
}

export async function revokeInvitation(
  _state: InvitationActionState,
  formData: FormData,
): Promise<InvitationActionState> {
  let fields: ReturnType<typeof getFields>;

  try {
    fields = getFields(formData);
  } catch {
    return {
      error: "Invalid project / Proyecto inválido.",
    };
  }

  const { lang, projectId } = fields;

  const invitationId = String(formData.get("invitationId") ?? "");

  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(invitationId)) {
    return {
      error: lang === "es" ? "Invitación inválida." : "Invalid invitation.",
    };
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error:
        lang === "es" ? "Inicia sesión de nuevo." : "Please sign in again.",
    };
  }

  const { data: invitations, error: listError } = await supabase.rpc(
    "list_project_invitations",
    {
      p_project_id: projectId,
    },
  );

  if (
    listError ||
    !invitations?.some((item: { id: string }) => item.id === invitationId)
  ) {
    return {
      error:
        lang === "es"
          ? "No tienes permiso para revocar esta invitación."
          : "You cannot revoke this invitation.",
    };
  }

  const { data, error } = await supabase.rpc("revoke_project_invitation", {
    p_invitation_id: invitationId,
  });

  if (error || !data) {
    return {
      error:
        lang === "es"
          ? "No se pudo revocar la invitación."
          : "Could not revoke invitation.",
    };
  }

  revalidatePath(`/${lang}/portal/projects/${projectId}`);

  return {
    success: lang === "es" ? "Invitación revocada." : "Invitation revoked.",
  };
}
