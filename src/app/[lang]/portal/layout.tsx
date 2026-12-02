import type { ReactNode } from "react";
import PortalThemeProvider from "@/frontend/components/portal/PortalThemeProvider";

export default function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <PortalThemeProvider>
      {children}
    </PortalThemeProvider>
  );
}