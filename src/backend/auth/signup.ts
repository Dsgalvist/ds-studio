"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

const NAME_RE = /^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u;

const PHONE_RE = /^\+?[0-9]{7,15}$/;

const EMAIL_RE =
  /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i;

function getSignupErrorUrl(locale: string, reason: string) {
  return `/${locale}/portal/login?error=signup&reason=${encodeURIComponent(reason)}`;
}

export async function signup(formData: FormData) {
  const requestedLocale = String(formData.get("locale") ?? "en");
  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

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
    new TextEncoder().encode(password).length <= 72 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9\s]/.test(password);

  if (!validName(firstName)) {
    redirect(getSignupErrorUrl(locale, "first_name"));
  }

  if (!validName(lastName)) {
    redirect(getSignupErrorUrl(locale, "last_name"));
  }

  if (!PHONE_RE.test(phone)) {
    redirect(getSignupErrorUrl(locale, "phone"));
  }

  if (email.length > 254 || !EMAIL_RE.test(email)) {
    redirect(getSignupErrorUrl(locale, "email"));
  }

  if (!validPassword) {
    redirect(getSignupErrorUrl(locale, "password"));
  }

  if (password !== confirmation) {
    redirect(getSignupErrorUrl(locale, "confirmation"));
  }

  const supabase = await createClient();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");

  if (!siteUrl) {
    redirect(getSignupErrorUrl(locale, "auth"));
  }

  const fullName = `${firstName} ${lastName}`;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        first_name: firstName,
        last_name: lastName,
        phone,
      },
      emailRedirectTo: `${siteUrl}/${locale}/auth/confirm`,
    },
  });

  if (error || !data.user) {
    console.error("[SIGNUP] Registration failed", {
      code: error?.code,
      status: error?.status,
    });

    redirect(getSignupErrorUrl(locale, "auth"));
  }

  if (data.session) {
    redirect(`/${locale}/portal/dashboard`);
  }

  redirect(`/${locale}/portal/login?registered=1`);
}
