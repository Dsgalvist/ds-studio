"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { grantCookie, validPasswordGrant } from "@/backend/auth/password-grant";

export type PasswordState = { error?: string };
export async function setupPassword(
  _previous: PasswordState,
  form: FormData,
): Promise<PasswordState> {
  const lang = form.get("lang") === "es" ? "es" : "en";
  const es = lang === "es";
  const password = form.get("password");
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72 ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-z0-9\s]/.test(password) ||
    password !== form.get("confirmation")
  ) {
    return {
      error: es
        ? "Comprueba los requisitos y la confirmación de contraseña."
        : "Check the password requirements and confirmation.",
    };
  }
  const supabase = await createClient();
  const jar = await cookies();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  const claims = await supabase.auth.getClaims();
  const sessionId = claims.data?.claims.session_id;
  if (
    error ||
    !user ||
    claims.error ||
    typeof sessionId !== "string" ||
    !validPasswordGrant(jar.get(grantCookie)?.value, user.id, sessionId)
  )
    return {
      error: es
        ? "El enlace ha expirado. Solicita uno nuevo."
        : "The link has expired. Request a new one.",
    };
  const result = await supabase.auth.updateUser({ password });
  if (result.error)
    return {
      error: es
        ? "No se pudo establecer la contraseña. Inténtalo nuevamente."
        : "Unable to set your password. Try again.",
    };
  jar.delete(grantCookie);
  redirect(`/${lang}/portal/dashboard`);
}
