"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

type AuthResult =
  | { ok: true; destination: string }
  | { ok: false; error: string };

export async function loginResult(formData: FormData): Promise<AuthResult> {
  const requestedLocale = String(formData.get("locale") ?? "en");
  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { ok: false, error: "invalid" };
  }

  const supabase = await createClient();

  const { error: loginError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (loginError) {
    const reason =
      loginError.code === "email_not_confirmed"
        ? "unverified"
        : loginError.status === 429
          ? "rate_limit"
          : loginError.code === "invalid_credentials"
            ? "invalid"
            : "auth";
    return { ok: false, error: reason };
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    await supabase.auth.signOut();
    return { ok: false, error: "invalid" };
  }

  const { data: verified, error: verificationError } = await supabase.rpc(
    "ds_is_verified_user",
  );

  if (verificationError || verified !== true) {
    await supabase.auth.signOut();
    return { ok: false, error: "access" };
  }

  const { data: role, error: roleError } =
    await supabase.rpc("ds_current_role");

  if (roleError || (role !== "admin" && role !== "client")) {
    await supabase.auth.signOut();
    return { ok: false, error: "access" };
  }

  if (role === "admin") {
    return { ok: true, destination: `/${locale}/portal/admin/dashboard` };
  }

  return { ok: true, destination: `/${locale}/portal/client/dashboard` };
}

export async function logoutResult(formData: FormData): Promise<AuthResult> {
  const requestedLocale = String(formData.get("locale") ?? "en");
  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

  const supabase = await createClient();

  const { error } = await supabase.auth.signOut({
    scope: "local",
  });

  if (error) {
    return { ok: false, error: "auth" };
  }

  return { ok: true, destination: `/${locale}/portal/login` };
}

// Preserve the original server-action entry points for existing callers.
export async function login(formData: FormData) {
  const result = await loginResult(formData);
  const locale = isLocale(String(formData.get("locale")))
    ? String(formData.get("locale"))
    : "en";
  if (!result.ok)
    redirect(
      `/${locale}/portal/login?error=${encodeURIComponent(result.error)}`,
    );
  redirect(result.destination);
}

export async function logout(formData: FormData) {
  const result = await logoutResult(formData);
  if (!result.ok) throw new Error("Unable to sign out.");
  redirect(result.destination);
}
