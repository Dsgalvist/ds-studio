import { Suspense } from "react";

import { connection } from "next/server";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import DeliveriesView from "@/frontend/components/portal/project/DeliveriesView";

export const instant = false;

async function DeliveriesContent({
  params,
}: Props) {
  await connection();

  const data = await loadProjectWorkspace({
    params,
  });

  if (
    data.errors.deliveries ||
    data.errors.deliverySummary ||
    !data.deliverySummary
  ) {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 text-sm text-rose-600 dark:text-rose-400"
      >
        {data.es
          ? "No fue posible cargar las entregas del proyecto."
          : "Unable to load project deliveries."}
      </section>
    );
  }

  return (
    <DeliveriesView
      lang={data.lang}
      projectId={data.id}
      canManage={data.canManage}
      deliveries={data.deliveries}
      summary={data.deliverySummary}
    />
  );
}

function DeliveriesLoading() {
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

export default function DeliveriesPage(
  props: Props,
) {
  return (
    <Suspense
      fallback={<DeliveriesLoading />}
    >
      <DeliveriesContent {...props} />
    </Suspense>
  );
}