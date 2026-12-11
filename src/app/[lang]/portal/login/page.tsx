import { redirect } from "next/navigation";
import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";
import { connection } from "next/server";
import PortalLoginExperience from "./PortalLoginExperience";

export const instant = false;

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ error?: string; reason?: string; registered?: string }>;
};

export default async function LoginPage({ params, searchParams }: Props) {
  await connection();
  const { lang } = await params;
  const { error, reason, registered } = await searchParams;
  if (!isLocale(lang)) redirect("/en/portal/login");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect(`/${lang}/portal/dashboard`);

  return (
    <PortalLoginExperience
      lang={lang}
      errorCode={error}
      errorReason={reason}
      registered={registered === "1"}
    />
  );
}
