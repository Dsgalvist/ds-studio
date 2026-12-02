
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";

import {
  loadProjectWorkspace,
  type Props,
} from "@/backend/projects/workspace";

import AccessView from "@/frontend/components/portal/project/AccessView";

async function AccessContent({ params }: Props) {
  // Establecer el contexto dinámico de la solicitud.
  await connection();

  // Cargar los datos y permisos desde Supabase.
  const data = await loadProjectWorkspace({ params });

  // Seguridad: solo usuarios autorizados.
  if (!data.canManage) {
    notFound();
  }

  // Renderizar la interfaz de accesos.
  return <AccessView data={data} />;
}

export default function AccessPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" />

            <p className="text-sm text-slate-500 dark:text-slate-400">
              Loading project access...
            </p>
          </div>
        </div>
      }
    >
      <AccessContent params={params} />
    </Suspense>
  );
}
