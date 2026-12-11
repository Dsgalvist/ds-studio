import { Suspense } from "react";

import { connection } from "next/server";

import {
  notFound,
  redirect,
} from "next/navigation";

import { createClient } from "@/backend/supabase/server";

import { isLocale } from "@/shared/i18n/config";

import PortalShell from "@/frontend/components/portal/PortalShell";

import ProfileForm from "./ProfileForm";

export const instant = false;

type Props = {
  params: Promise<{
    lang: string;
  }>;
};

function ProfileLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div
        role="status"
        aria-label="Loading"
        className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-violet-600"
      />
    </div>
  );
}

async function ProfileContent({
  params,
}: Props) {
  await connection();

  const { lang } = await params;

  if (!isLocale(lang)) {
    notFound();
  }

  const es = lang === "es";

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect(`/${lang}/portal/login`);
  }

  const [verified, role] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),
    supabase.rpc("ds_current_role"),
  ]);

  if (
    verified.error ||
    verified.data !== true ||
    role.error ||
    (
      role.data !== "admin" &&
      role.data !== "client"
    )
  ) {
    notFound();
  }

  const sync = await supabase.rpc("ds_sync_profile_language", { p_language: lang });
  if (sync.error) console.error("Profile language sync failed", sync.error.code);

  const { data: profile, error } =
    await supabase
      .from("profiles")
      .select(
        "id,full_name,role,phone,address,city,avatar_url,created_at,updated_at,preferred_language,preferred_language_manual,email_notifications_enabled,email_preferences",
      )
      .eq("id", user.id)
      .single();

  if (error || !profile) {
    return (
      <PortalShell
        lang={lang}
        name={user.email ?? "User"}
        role={role.data}
      >
        <main className="mx-auto max-w-5xl p-6">
          <section
            role="alert"
            className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 text-rose-700 dark:text-rose-300"
          >
            {es
              ? "No se pudo cargar tu perfil."
              : "Unable to load your profile."}
          </section>
        </main>
      </PortalShell>
    );
  }

  let avatarUrl: string | null = null;

  let avatarError = false;

  const validAvatarPath =
    profile.avatar_url &&
    profile.avatar_url.startsWith(
      `${user.id}/`,
    ) &&
    /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(
      profile.avatar_url,
    );

  if (
    validAvatarPath &&
    profile.avatar_url
  ) {
    const { data, error: storageError } =
      await supabase.storage
        .from("ds-profile-avatars")
        .createSignedUrl(
          profile.avatar_url,
          300,
        );

    avatarUrl = data?.signedUrl ?? null;

    avatarError =
      Boolean(storageError) || !avatarUrl;
  } else if (profile.avatar_url) {
    avatarError = true;
  }

  return (
    <PortalShell
      lang={lang}
      name={profile.full_name}
      role={role.data}
      showNotifications={true}
    >
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-400">
            D/S STUDIO
          </p>

          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            {es ? "Mi perfil" : "My profile"}
          </h1>

          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {es
              ? "Administra tu información personal y la seguridad de tu cuenta."
              : "Manage your personal information and account security."}
          </p>
        </header>

        <ProfileForm
          lang={lang}
          communication={{
            language: profile.preferred_language_manual ? (profile.preferred_language === "es" ? "es" : "en") : lang,
            manual: profile.preferred_language_manual,
            enabled: profile.email_notifications_enabled,
            preferences: profile.email_preferences,
          }}
          accountEmail={user.email ?? ""}
          avatarUrl={avatarUrl}
          avatarError={avatarError}
          profile={{
            full_name: profile.full_name,
            phone: profile.phone ?? "",
            address: profile.address ?? "",
            city: profile.city ?? "",
            role: role.data,
            hasAvatar: Boolean(
              profile.avatar_url,
            ),
            created_at: profile.created_at,
          }}
        />
      </main>
    </PortalShell>
  );
}

export default function ProfilePage(
  props: Props,
) {
  return (
    <Suspense fallback={<ProfileLoading />}>
      <ProfileContent {...props} />
    </Suspense>
  );
}
