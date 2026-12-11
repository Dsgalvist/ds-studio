import { Suspense } from "react";
import { connection } from "next/server";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import { loadProjectMeetings } from "@/backend/meetings/queries";

import MeetingsWorkspace from "./MeetingsWorkspace";

export const instant = false;

async function MeetingsContent({ params }: Props) {
  await connection();

  const workspace = await loadProjectWorkspace({
    params,
  });

  const result = await loadProjectMeetings(
    workspace.project.id,
  );

  if (!result.ok) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-6">
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          {workspace.es
            ? "No se pudieron cargar las reuniones del proyecto. Intenta nuevamente."
            : "Unable to load project meetings. Please try again."}
        </div>
      </div>
    );
  }

  return (
    <MeetingsWorkspace
      projectId={workspace.project.id}
      lang={workspace.es ? "es" : "en"}
      data={result.data}
    />
  );
}

function MeetingsLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6">
      <div className="space-y-3">
        <div className="h-4 w-24 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />

        <div className="h-9 w-48 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />

        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          Loading meetings...
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-28 animate-pulse rounded-2xl bg-neutral-100 dark:bg-neutral-900"
          />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {[1, 2].map((item) => (
          <div
            key={item}
            className="h-52 animate-pulse rounded-2xl bg-neutral-100 dark:bg-neutral-900"
          />
        ))}
      </div>
    </div>
  );
}

export default function MeetingsPage({
  params,
}: Props) {
  return (
    <Suspense fallback={<MeetingsLoading />}>
      <MeetingsContent params={params} />
    </Suspense>
  );
}