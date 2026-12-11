import type { ReactNode } from "react";
import PortalSidebar from "./PortalSidebar";
import type { Notification } from "./NotificationBell";
import { createClient } from "@/backend/supabase/server";

type Props = {
  lang: string;
  name: string;
  role: "admin" | "client";
  notifications?: Notification[];
  showNotifications?: boolean;
  children: ReactNode;
};

export default async function PortalShell({ lang, name, role, notifications = [], showNotifications = true, children }: Props) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let avatarUrl: string | null = null;
  if (user) {
    const { data: profile } = await supabase.from("profiles").select("avatar_url").eq("id", user.id).single();
    const path = profile?.avatar_url;
    if (path && path.startsWith(`${user.id}/`) && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(path)) {
      const { data } = await supabase.storage.from("ds-profile-avatars").createSignedUrl(path, 300);
      avatarUrl = data?.signedUrl ?? null;
    }
  }
  return (
    <div className="flex min-h-dvh min-w-0 bg-[#F3F5F7] text-[#171B24] dark:bg-[#0B1018] dark:text-[#F4F7FB]">
      <PortalSidebar lang={lang} name={name} role={role} avatarUrl={avatarUrl} notifications={notifications} showNotifications={showNotifications} />
      <div className="min-w-0 flex-1 pt-16 pb-[calc(76px+env(safe-area-inset-bottom))] md:pt-0 md:pb-0">{children}</div>
    </div>
  );
}
