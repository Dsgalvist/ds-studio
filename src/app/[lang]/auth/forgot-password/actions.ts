"use server";

import { createClient } from "@/backend/supabase/server";

export type RecoveryState = { error?: string; success?: string };

export async function requestPasswordRecovery(
  _previous: RecoveryState,
  formData: FormData,
): Promise<RecoveryState> {
  const lang = formData.get("lang") === "es" ? "es" : "en";
  const es = lang === "es";
  const raw = formData.get("email");
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      error: es
        ? "Introduce un correo válido."
        : "Enter a valid email address.",
    };
  }
  const success = es
    ? "Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña. Revisa también el correo no deseado."
    : "If an account exists for that email, you will receive a password reset link. Check your spam folder as well.";
  const base = process.env.NEXT_PUBLIC_SITE_URL;
  if (!base)
    return {
      error: es
        ? "Servicio temporalmente no disponible."
        : "Service temporarily unavailable.",
    };
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: new URL(`/${lang}/auth/confirm`, base).toString(),
    });
    if (error)
      console.error("[Recovery] Request failed", {
        code: error.code,
        status: error.status,
      });
  } catch {
    console.error("[Recovery] Request failed unexpectedly");
  }
  // Identical public response for existing and unknown accounts.
  return { success };
}
