import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

export const instant = false;

async function AccessContent({
  params,
}: Props): Promise<never> {
  await connection();

  const data = await loadProjectWorkspace({
    params,
  });

  if (!data.canManage) {
    return notFound();
  }

  return redirect(
    `/${data.lang}/portal/projects/${data.id}/members`,
  );
}

export default function AccessPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />

            <p className="text-sm text-slate-500 dark:text-slate-400">
              Loading project members...
            </p>
          </div>
        </div>
      }
    >
      <AccessContent params={params} />
    </Suspense>
  );
}