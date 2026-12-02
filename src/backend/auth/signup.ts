"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";

const NAME_RE = /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u;

const PHONE_RE = /^\+?[0-9]{7,15}$/;

const EMAIL_RE =
  /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i;

function getSignupErrorUrl(locale: string, reason: string) {
  return `/${locale}/portal/login?error=signup&reason=${encodeURIComponent(reason)}`;
}

export async function signup(formData: FormData) {
  const locale = formData.get("locale") === "es" ? "es" : "en";

  const firstName = String(formData.get("first_name") ?? "").trim();

  const lastName = String(formData.get("last_name") ?? "").trim();

  const phone = String(formData.get("phone") ?? "").trim();

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  const password = String(formData.get("password") ?? "");

  const confirmation = String(formData.get("confirm_password") ?? "");

  const validName = (value: string) =>
    value.length >= 3 && value.length <= 80 && NAME_RE.test(value);

  const validPassword =
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9\s]/.test(password);

  // Validate fields without exposing passwords.
  if (!validName(firstName)) {
    console.error("[SIGNUP] Invalid first name");

    redirect(getSignupErrorUrl(locale, "first_name"));
  }

  if (!validName(lastName)) {
    console.error("[SIGNUP] Invalid last name");

    redirect(getSignupErrorUrl(locale, "last_name"));
  }

  if (!PHONE_RE.test(phone)) {
    console.error("[SIGNUP] Invalid phone");

    redirect(getSignupErrorUrl(locale, "phone"));
  }

  if (email.length > 254 || !EMAIL_RE.test(email)) {
    console.error("[SIGNUP] Invalid email format");

    redirect(getSignupErrorUrl(locale, "email"));
  }

  if (!validPassword) {
    console.error("[SIGNUP] Password requirements not met");

    redirect(getSignupErrorUrl(locale, "password"));
  }

  if (password !== confirmation) {
    console.error("[SIGNUP] Password confirmation mismatch");

    redirect(getSignupErrorUrl(locale, "confirmation"));
  }

  const supabase = await createClient();

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
  ).replace(/\/$/, "");

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        first_name: firstName,
        last_name: lastName,
        phone,
      },
      emailRedirectTo: `${siteUrl}/${locale}/auth/confirm`,
    },
  });

  if (error) {
    // Detailed server-side diagnostics.
    // Do not expose raw auth errors to users.
    console.error("[SIGNUP] Supabase Auth error:", {
      code: error.code,
      status: error.status,
      message: error.message,
    });

    redirect(getSignupErrorUrl(locale, "auth"));
  }

  if (!data.user) {
    console.error("[SIGNUP] No user returned by Supabase");

    redirect(getSignupErrorUrl(locale, "no_user"));
  }

  console.info("[SIGNUP] Registration request completed", {
    requiresEmailConfirmation: data.session === null,
  });

  redirect(`/${locale}/portal/login?registered=1`);
}
