import { Suspense } from "react";

import { connection } from "next/server";
import { notFound } from "next/navigation";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import AccessView from "@/frontend/components/portal/project/AccessView";

export const instant = false;

async function AccessContent({
  params,
}: Props) {
  await connection();

  const data =
    await loadProjectWorkspace({
      params,
    });

  if (!data.canManage) {
    notFound();
  }

  return <AccessView data={data} />;
}

function AccessLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div
        role="status"
        aria-label="Loading"
        className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600"
      />
    </div>
  );
}

export default function AccessPage(
  props: Props,
) {
  return (
    <Suspense fallback={<AccessLoading />}>
      <AccessContent {...props} />
    </Suspense>
  );
}