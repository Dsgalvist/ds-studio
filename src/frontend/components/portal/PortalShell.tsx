
import type { ReactNode } from "react";
import PortalSidebar from "./PortalSidebar";
import type { Notification } from "./NotificationBell";

type Props = {
  lang: string;
  name: string;
  role: "admin" | "client";
  notifications?: Notification[];
  showNotifications?: boolean;
  children: ReactNode;
};

export default function PortalShell({
  lang,
  name,
  role,
  notifications = [],
  showNotifications = true,
  children,
}: Props) {
  return (
    <div className="flex min-h-dvh min-w-0 bg-[#F3F5F7] text-[#171B24] dark:bg-[#0B1018] dark:text-[#F4F7FB]">
      <PortalSidebar
        lang={lang}
        name={name}
        role={role}
        notifications={notifications}
        showNotifications={showNotifications}
      />

      <div className="min-w-0 flex-1 pt-16 pb-[calc(76px+env(safe-area-inset-bottom))] md:pt-0 md:pb-0">
        {children}
      </div>
    </div>
  );
}
