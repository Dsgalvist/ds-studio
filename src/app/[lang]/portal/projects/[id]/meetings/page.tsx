
import { Suspense } from "react";
import { connection } from "next/server";

import { getProjectMeetings } from "@/backend/meetings/queries";
import MeetingsWorkspace from "./MeetingsWorkspace";

type Props = {
  params: Promise<{
    lang: string;
    id: string;
  }>;
};

type Locale = "es" | "en";

async function MeetingsContent({
  params,
}: Props) {
  // Todo el contenido dinámico queda dentro de Suspense.
  await connection();

  const { lang, id } = await params;
  const locale: Locale = lang === "en" ? "en" : "es";

  const data = await getProjectMeetings(id);

  return (
    <MeetingsWorkspace
      projectId={id}
      lang={locale}
      data={data}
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

export default function MeetingsPage({ params }: Props) {
  return (
    <Suspense fallback={<MeetingsLoading />}>
      <MeetingsContent params={params} />
    </Suspense>
  );
}
