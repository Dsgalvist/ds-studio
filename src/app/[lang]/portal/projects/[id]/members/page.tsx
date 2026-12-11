import { Suspense } from "react";
import { connection } from "next/server";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import MembersView from "@/frontend/components/portal/project/MembersView";

export const instant = false;

async function MembersContent({ params }: Props) {
  await connection();

  const data = await loadProjectWorkspace({ params });

  return <MembersView data={data} />;
}

export default function MembersPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />

            <p className="text-sm text-slate-500 dark:text-slate-400">
              Loading members...
            </p>
          </div>
        </div>
      }
    >
      <MembersContent params={params} />
    </Suspense>
  );
}