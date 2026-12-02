"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

export async function login(formData: FormData) {
  const requestedLocale = String(formData.get("locale") ?? "en");

  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    redirect(`/${locale}/portal/login?error=invalid`);
  }

  const supabase = await createClient();

  // 1. Authenticate with Supabase.
  const { error: loginError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (loginError) {
    redirect(`/${locale}/portal/login?error=invalid`);
  }

  // 2. Retrieve authenticated user.
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect(`/${locale}/portal/login?error=invalid`);
  }

  // 3. Read the user's role.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    console.error(
      "D/S Studio profile lookup failed:",
      profileError?.message ?? "Profile not found",
    );

    redirect(`/${locale}/portal/pending`);
  }

  // 4. Studio administrators always enter
  //    the existing dashboard.
  if (profile.role === "admin") {
    redirect(`/${locale}/portal/dashboard`);
  }

  // 5. Only client accounts can claim invitations.
  if (profile.role !== "client") {
    redirect(`/${locale}/portal/pending`);
  }

  // 6. Attempt to claim pending invitations.
  if (user.email_confirmed_at) {
    const { error: claimError } = await supabase.rpc(
      "claim_my_project_invitations",
    );

    if (claimError) {
      console.error("D/S Studio invitation claim failed:", claimError.message);
    }
  }

  // 7. Check whether the client has project access.
  const { data: projectAccess, error: accessError } = await supabase
    .from("client_project_access")
    .select("project_id")
    .eq("user_id", user.id)
    .limit(1);

  if (accessError) {
    console.error("D/S Studio access lookup failed:", accessError.message);

    redirect(`/${locale}/portal/pending`);
  }

  // 8. Authorized client enters dashboard.
  if (projectAccess && projectAccess.length > 0) {
    redirect(`/${locale}/portal/dashboard`);
  }

  // 9. Client without projects enters waiting page.
  redirect(`/${locale}/portal/pending`);
}

export async function logout(formData: FormData) {
  const requestedLocale = String(formData.get("locale") ?? "en");

  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

  const supabase = await createClient();

  await supabase.auth.signOut();

  redirect(`/${locale}/portal/login`);
}
