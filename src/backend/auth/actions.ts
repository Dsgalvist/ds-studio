"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

export async function login(formData: FormData) {
  const requestedLocale = String(formData.get("locale") ?? "en");
  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

  const loginUrl = `/${locale}/portal/login`;

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    redirect(`${loginUrl}?error=invalid`);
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
    redirect(`${loginUrl}?error=${reason}`);
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    await supabase.auth.signOut();
    redirect(`${loginUrl}?error=invalid`);
  }

  const { data: verified, error: verificationError } = await supabase.rpc(
    "ds_is_verified_user",
  );

  if (verificationError || verified !== true) {
    await supabase.auth.signOut();
    redirect(`${loginUrl}?error=access`);
  }

  const { data: role, error: roleError } =
    await supabase.rpc("ds_current_role");

  if (roleError || (role !== "admin" && role !== "client")) {
    await supabase.auth.signOut();
    redirect(`${loginUrl}?error=access`);
  }

  if (role === "admin") {
    redirect(`/${locale}/portal/admin/dashboard`);
  }

  redirect(`/${locale}/portal/client/dashboard`);
}

export async function logout(formData: FormData) {
  const requestedLocale = String(formData.get("locale") ?? "en");
  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

  const supabase = await createClient();

  const { error } = await supabase.auth.signOut({
    scope: "local",
  });

  if (error) {
    throw new Error("Unable to sign out.");
  }

  redirect(`/${locale}/portal/login`);
}
