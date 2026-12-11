"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import { createClient } from "@/backend/supabase/server";

export type ProfileLanguage = "es" | "en";

export type ProfileResult = {
  ok: boolean;
  message: string;
};

const AVATAR_BUCKET = "ds-profile-avatars";

const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

const forbidden = /[<>\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/u;

function language(form: FormData): ProfileLanguage {
  return form.get("lang") === "es" ? "es" : "en";
}

function result(
  lang: ProfileLanguage,
  ok: boolean,
  spanish: string,
  english: string,
): ProfileResult {
  return {
    ok,
    message: lang === "es" ? spanish : english,
  };
}

function readText(form: FormData, key: string, maxLength: number): string {
  const raw = form.get(key);

  if (typeof raw !== "string") {
    throw new Error("Invalid field.");
  }

  const value = raw.trim().normalize("NFC");

  if (value.length > maxLength || forbidden.test(value)) {
    throw new Error("Invalid field.");
  }

  return value;
}

async function getProfileSession() {
  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("Authentication required.");
  }

  const [verified, role] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),
    supabase.rpc("ds_current_role"),
  ]);

  if (
    verified.error ||
    verified.data !== true ||
    role.error ||
    (role.data !== "admin" && role.data !== "client")
  ) {
    throw new Error("Access denied.");
  }

  return {
    supabase,
    user,
    role: role.data,
  };
}

function refreshProfile() {
  revalidatePath("/es/portal", "layout");
  revalidatePath("/en/portal", "layout");
}

// =====================================
// UPDATE PERSONAL INFORMATION
// =====================================

export async function updateProfile(form: FormData): Promise<ProfileResult> {
  const lang = language(form);

  try {
    const fullName = readText(form, "full_name", 200);

    const phone = readText(form, "phone", 50);

    const address = readText(form, "address", 500);

    const city = readText(form, "city", 150);

    if (
      fullName.length < 2 ||
      !/^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u.test(fullName)
    ) {
      return result(
        lang,
        false,
        "Ingresa un nombre válido.",
        "Enter a valid name.",
      );
    }

    if (phone && !/^[+0-9().\s-]+$/.test(phone)) {
      return result(
        lang,
        false,
        "Ingresa un teléfono válido.",
        "Enter a valid phone number.",
      );
    }

    const { supabase, user } = await getProfileSession();

    const { data, error } = await supabase
      .from("profiles")
      .update({
        full_name: fullName,
        phone: phone || null,
        address: address || null,
        city: city || null,
      })
      .eq("id", user.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      throw new Error("Profile update failed.");
    }

    refreshProfile();

    return result(
      lang,
      true,
      "Tu perfil se actualizó correctamente.",
      "Your profile was updated successfully.",
    );
  } catch {
    return result(
      lang,
      false,
      "No se pudo actualizar tu perfil. Revisa los datos e intenta nuevamente.",
      "Unable to update your profile. Check your information and try again.",
    );
  }
}

// =====================================
// AVATAR VALIDATION
// =====================================

function detectImageExtension(
  bytes: Uint8Array,
): "jpg" | "png" | "webp" | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "jpg";
  }

  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];

  if (
    bytes.length >= 8 &&
    pngSignature.every((value, index) => bytes[index] === value)
  ) {
    return "png";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 82 &&
    bytes[1] === 73 &&
    bytes[2] === 70 &&
    bytes[3] === 70 &&
    bytes[8] === 87 &&
    bytes[9] === 69 &&
    bytes[10] === 66 &&
    bytes[11] === 80
  ) {
    return "webp";
  }

  return null;
}

// =====================================
// UPLOAD AVATAR
// =====================================

export async function uploadProfileAvatar(
  form: FormData,
): Promise<ProfileResult> {
  const lang = language(form);

  try {
    const { supabase, user } = await getProfileSession();

    const file = form.get("avatar");

    if (
      !(file instanceof File) ||
      file.size === 0 ||
      file.size > MAX_AVATAR_SIZE
    ) {
      return result(
        lang,
        false,
        "Selecciona una imagen de máximo 2 MB.",
        "Select an image no larger than 2 MB.",
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());

    const extension = detectImageExtension(bytes);

    if (!extension) {
      return result(
        lang,
        false,
        "Solo se permiten imágenes JPEG, PNG y WebP.",
        "Only JPEG, PNG and WebP images are allowed.",
      );
    }

    const mimeTypes = {
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };

    const contentType = mimeTypes[extension];

    if (file.type !== contentType) {
      return result(
        lang,
        false,
        "El formato de la imagen no es válido.",
        "The image format is invalid.",
      );
    }

    const path = `${user.id}/${randomUUID()}.${extension}`;

    const { data: existing, error: readError } = await supabase
      .from("profiles")
      .select("avatar_url")
      .eq("id", user.id)
      .single();

    if (readError || !existing) {
      throw new Error("Profile unavailable.");
    }

    const { error: uploadError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(path, bytes, {
        contentType,
        upsert: false,
        cacheControl: "300",
      });

    if (uploadError) {
      throw new Error("Upload failed.");
    }

    const updateQuery = supabase
      .from("profiles")
      .update({
        avatar_url: path,
      })
      .eq("id", user.id);

    const guardedQuery =
      existing.avatar_url === null
        ? updateQuery.is("avatar_url", null)
        : updateQuery.eq("avatar_url", existing.avatar_url);

    const { data: updated, error: updateError } = await guardedQuery
      .select("id")
      .maybeSingle();

    if (updateError || !updated) {
      // Verify that the uploaded image is not
      // referenced before attempting cleanup.

      const current = await supabase
        .from("profiles")
        .select("avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      if (!current.error && current.data && current.data.avatar_url !== path) {
        await supabase.storage.from(AVATAR_BUCKET).remove([path]);
      }

      return result(
        lang,
        false,
        "No se pudo guardar la nueva foto. Actualiza la página e intenta nuevamente.",
        "Unable to save the new photo. Refresh the page and try again.",
      );
    }

    // Previous images are retained temporarily.
    // Storage cleanup is handled separately.

    refreshProfile();

    return result(
      lang,
      true,
      "Foto de perfil actualizada.",
      "Profile photo updated.",
    );
  } catch {
    return result(
      lang,
      false,
      "No se pudo cargar la foto de perfil.",
      "Unable to upload the profile photo.",
    );
  }
}

// =====================================
// REMOVE AVATAR REFERENCE
// =====================================

export async function removeProfileAvatar(
  form: FormData,
): Promise<ProfileResult> {
  const lang = language(form);

  try {
    const { supabase, user } = await getProfileSession();

    const { data, error } = await supabase
      .from("profiles")
      .update({
        avatar_url: null,
      })
      .eq("id", user.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      throw new Error("Avatar removal failed.");
    }

    refreshProfile();

    return result(
      lang,
      true,
      "La foto se retiró de tu perfil.",
      "The photo was removed from your profile.",
    );
  } catch {
    return result(
      lang,
      false,
      "No se pudo retirar la foto.",
      "Unable to remove the profile photo.",
    );
  }
}

// =====================================
// VERIFY CURRENT PASSWORD
// =====================================

async function verifyCurrentPassword(
  session: Awaited<ReturnType<typeof getProfileSession>>,
  password: string,
) {
  if (!session.user.email || !password || password.length > 1024) {
    return false;
  }

  const { data, error } = await session.supabase.auth.signInWithPassword({
    email: session.user.email,
    password,
  });

  return !error && data.user?.id === session.user.id;
}

// =====================================
// CHANGE EMAIL
// =====================================

export async function updateProfileEmail(
  form: FormData,
): Promise<ProfileResult> {
  const lang = language(form);

  try {
    const email = readText(form, "email", 254).toLowerCase();

    const currentPassword = form.get("current_password");

    if (
      !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ||
      typeof currentPassword !== "string"
    ) {
      return result(
        lang,
        false,
        "Revisa el correo y la contraseña.",
        "Check your email and password.",
      );
    }

    const session = await getProfileSession();

    if (email === session.user.email?.toLowerCase()) {
      return result(
        lang,
        false,
        "El nuevo correo debe ser diferente al actual.",
        "The new email must differ from your current email.",
      );
    }

    if (!(await verifyCurrentPassword(session, currentPassword))) {
      return result(
        lang,
        false,
        "No se pudo verificar tu contraseña actual.",
        "Unable to verify your current password.",
      );
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
    if (!siteUrl) throw new Error("Missing site configuration.");

    const { error } = await session.supabase.auth.updateUser(
      { email },
      { emailRedirectTo: `${siteUrl}/${lang}/portal/profile` },
    );

    if (error) {
      throw new Error("Email update failed.");
    }

    refreshProfile();

    return result(
      lang,
      true,
      "Solicitud enviada. Confirma el cambio desde tu correo actual y el nuevo. Hasta completar ambas confirmaciones, utiliza tu correo actual.",
      "Request sent. Confirm the change from your current and new email addresses. Until both confirmations are complete, use your current email.",
    );
  } catch {
    return result(
      lang,
      false,
      "No se pudo cambiar el correo electrónico.",
      "Unable to change the email address.",
    );
  }
}

// =====================================
// CHANGE PASSWORD
// =====================================

export async function updateProfilePassword(
  form: FormData,
): Promise<ProfileResult> {
  const lang = language(form);

  try {
    const currentPassword = form.get("current_password");

    const password = form.get("password");

    const confirmation = form.get("confirm_password");

    if (
      typeof currentPassword !== "string" ||
      typeof password !== "string" ||
      typeof confirmation !== "string"
    ) {
      throw new Error("Invalid credentials.");
    }

    if (
      password.length < 8 ||
      password.length > 72 ||
      new TextEncoder().encode(password).length > 72 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9\s]/.test(password)
    ) {
      return result(
        lang,
        false,
        "Usa entre 8 y 72 caracteres, incluyendo mayúsculas, minúsculas, números y símbolos.",
        "Use 8–72 characters, including uppercase, lowercase, numbers and symbols.",
      );
    }

    if (password !== confirmation) {
      return result(
        lang,
        false,
        "Las contraseñas no coinciden.",
        "Passwords do not match.",
      );
    }

    if (password === currentPassword) {
      return result(
        lang,
        false,
        "La nueva contraseña debe ser diferente.",
        "The new password must be different.",
      );
    }

    const session = await getProfileSession();

    if (!(await verifyCurrentPassword(session, currentPassword))) {
      return result(
        lang,
        false,
        "No se pudo verificar tu contraseña actual.",
        "Unable to verify your current password.",
      );
    }

    const { error } = await session.supabase.auth.updateUser({
      password,
      current_password: currentPassword,
    });

    if (error) {
      throw new Error("Password update failed.");
    }

    return result(
      lang,
      true,
      "Tu contraseña se actualizó correctamente.",
      "Your password was updated successfully.",
    );
  } catch {
    return result(
      lang,
      false,
      "No se pudo actualizar la contraseña.",
      "Unable to update your password.",
    );
  }
}

export async function updateCommunicationPreferences(
  form: FormData,
): Promise<ProfileResult> {
  const lang = language(form);
  try {
    const preferred = form.get("preferred_language");
    const enabled = form.get("email_notifications_enabled");
    const manual = form.get("preferred_language_manual");
    if (manual !== "true" && manual !== "false")
      throw new Error("Invalid language mode");
    if (
      (preferred !== "es" && preferred !== "en") ||
      (enabled !== "true" && enabled !== "false")
    )
      throw new Error("Invalid preferences");
    const categories = [
      "projects",
      "tasks",
      "deliveries",
      "meetings",
      "reminders",
      "services",
      "finance",
    ] as const;
    const preferences: Record<string, boolean> = {};
    for (const category of categories) {
      const value = form.get(category);
      if (value !== "true" && value !== "false")
        throw new Error("Invalid category");
      preferences[category] = value === "true";
    }
    const { supabase } = await getProfileSession();
    const { data, error } = await supabase.rpc(
      "ds_save_communication_preferences",
      {
        p_language: manual === "true" ? preferred : lang,
        p_manual: manual === "true",
        p_enabled: enabled === "true",
        p_preferences: preferences,
      },
    );
    if (error || data !== true) {
      console.error(
        "Communication preferences save failed",
        error?.code,
        error?.message,
      );
      throw new Error("Save failed");
    }
    refreshProfile();
    return result(lang, true, "Preferencias guardadas.", "Preferences saved.");
  } catch {
    return result(
      lang,
      false,
      "No se pudieron guardar las preferencias.",
      "Unable to save preferences.",
    );
  }
}
