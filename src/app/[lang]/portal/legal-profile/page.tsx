import { connection } from "next/server";
import { createClient } from "@/backend/supabase/server";
import LegalProfileForm from "./LegalProfileForm";
import type { LegalValues } from "./actions";

export const instant = false;

type LegalProfileRow = LegalValues & {
  confirmed_at: string | null;
};

export default async function LegalProfilePage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  await connection();
  const { lang } = await params;
  const es = lang !== "en";

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        {es
          ? "Inicia sesión para gestionar tu identidad legal."
          : "Sign in to manage your legal identity."}
      </main>
    );
  }

  const { data, error } = await supabase
    .from("legal_profiles")
    .select(
      [
        "legal_name",
        "document_type",
        "document_number",
        "legal_address",
        "contact_email",
        "entity_type",
        "representative_name",
        "representative_capacity",
        "confirmed_at",
      ].join(","),
    )
    .eq("user_id", user.id)
    .maybeSingle()
    .overrideTypes<LegalProfileRow | null, { merge: false }>();

  if (error) {
    console.error("Error loading legal profile:", error);

    return (
      <main className="mx-auto max-w-3xl p-8">
        {es
          ? "No se pudo cargar tu perfil legal."
          : "Unable to load your legal profile."}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <LegalProfileForm
        lang={lang}
        accountEmail={user.email ?? ""}
        profile={{
          legal_name: data?.legal_name ?? "",
          document_type: data?.document_type ?? "",
          document_number: data?.document_number ?? "",
          legal_address: data?.legal_address ?? "",
          contact_email:
            data?.contact_email ?? user.email ?? "",
          entity_type: data?.entity_type ?? "individual",
          representative_name:
            data?.representative_name ?? "",
          representative_capacity:
            data?.representative_capacity ?? "",
          confirmed_at: data?.confirmed_at ?? null,
        }}
      />
    </main>
  );
}
