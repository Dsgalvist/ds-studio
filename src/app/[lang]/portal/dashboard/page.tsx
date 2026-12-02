import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

export const instant = false;
type Props = { params: Promise<{ lang: string }> };

export default async function DashboardPage({ params }: Props) {
  await connection();
  const { lang } = await params;
  if (!isLocale(lang)) redirect("/en/portal/login");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect(`/${lang}/portal/login`);
  const { data: profile, error } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (error || !profile) redirect(`/${lang}/portal/pending`);
  if (profile.role === "admin") redirect(`/${lang}/portal/admin/dashboard`);
  if (profile.role === "client") redirect(`/${lang}/portal/client/dashboard`);
  redirect(`/${lang}/portal/pending`);
}