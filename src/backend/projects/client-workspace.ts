import "server-only";

import { notFound } from "next/navigation";

import { loadProjectWorkspace, type Props } from "@/backend/projects/workspace";

// ============================================================
// CLIENT PROJECT WORKSPACE
// ============================================================

export async function loadClientWorkspace(props: Props) {
  const workspace = await loadProjectWorkspace(props);

  if (workspace.role !== "client") {
    notFound();
  }

  return workspace;
}

export type ClientWorkspace = Awaited<ReturnType<typeof loadClientWorkspace>>;
