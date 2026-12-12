import { Suspense } from "react";
import { connection } from "next/server";
import { loadProjectWorkspace, type Props } from "@/backend/projects/workspace";
import { createAdminClient } from "@/backend/supabase/admin";
import MembersView from "@/frontend/components/portal/project/MembersView";

export const instant = false;

async function MembersContent({ params }: Props) {
  await connection();
  const data = await loadProjectWorkspace({ params });
  const lastSignIns: Record<string, string | null> = {};
  if (data.isAdmin && data.canManage && !data.errors.members) {
    try {
      const admin = createAdminClient();
      const ids = [...new Set(data.members.map(member => member.user_id))];
      for (let i = 0; i < ids.length; i += 5) {
        await Promise.all(ids.slice(i, i + 5).map(async id => {
          try {
            const result = await admin.auth.admin.getUserById(id);
            if (!result.error && result.data.user?.id === id) {
              lastSignIns[id] = result.data.user.last_sign_in_at ?? null;
            }
          } catch { /* Leave unavailable; do not block member management. */ }
        }));
      }
    } catch { /* Leave unavailable; do not block member management. */ }
  }
  return <MembersView data={data} lastSignIns={lastSignIns} />;
}

export default function MembersPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center"><div className="flex flex-col items-center gap-3"><div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-600/20 border-t-blue-600" /><p className="text-sm text-slate-500 dark:text-slate-400">Loading members...</p></div></div>}>
      <MembersContent params={params} />
    </Suspense>
  );
}
