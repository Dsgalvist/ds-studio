import "server-only";

import { createClient } from "@/backend/supabase/server";
import { notFound } from "next/navigation";
import { loadProjectMeetings } from "@/backend/meetings/queries";

type Member = {
  id: string;
  name: string;
  role: "client" | "studio";
};

type MemberRow = {
  id: string;
  name: string | null;
  role: "client" | "studio";
};

export async function loadClientWorkspace(
  projectId: string,
  currentUserId: string,
) {
  const supabase = await createClient();

  // ============================================================
  // AUTHENTICATION
  // ============================================================

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || user.id !== currentUserId) {
    notFound();
  }

  // ============================================================
  // CLIENT PROJECT ACCESS
  // ============================================================

  const access = await supabase
    .from("client_project_access")
    .select("user_id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (access.error || !access.data) {
    notFound();
  }

  // ============================================================
  // PROJECT DATA
  // ============================================================

  const [
    membersResult,
    tasksResult,
    chargesResult,
    businessResult,
    meetingsResult,
  ] = await Promise.all([
    supabase.rpc("ds_client_project_members", {
      p_project_id: projectId,
    }),

    supabase
      .from("tasks")
      .select(
        "id,title,description,status,due_on,assigned_to,completed_at,completed_by",
      )
      .eq("project_id", projectId)
      .order("created_at", {
        ascending: false,
      }),

    supabase
      .from("project_additional_charges")
      .select("id,description,amount,status,created_at,voided_at")
      .eq("project_id", projectId)
      .order("created_at", {
        ascending: false,
      }),

    supabase
      .from("projects")
      .select("client_id,clients(business_name,logo_path)")
      .eq("id", projectId)
      .maybeSingle(),

    loadProjectMeetings(projectId),
  ]);

  // ============================================================
  // PROJECT MEMBERS
  // ============================================================

  if (membersResult.error) {
    console.error(
      "[ClientWorkspace] Unable to load members:",
      membersResult.error.message,
    );
  }

  const members: Member[] = membersResult.error
    ? []
    : ((membersResult.data ?? []) as MemberRow[])
        .filter(
          (row: MemberRow) =>
            typeof row.id === "string" &&
            (row.role === "client" || row.role === "studio"),
        )
        .map((row: MemberRow) => ({
          id: row.id,
          name: row.name?.trim() || "Usuario",
          role: row.role,
        }));

  // ============================================================
  // CLIENT / COMPANY INFORMATION
  // ============================================================

  if (businessResult.error) {
    console.error(
      "[ClientWorkspace] Unable to load business:",
      businessResult.error.message,
    );
  }

  const relation = businessResult.data?.clients as unknown;

  const client = Array.isArray(relation) ? relation[0] : relation;

  const info =
    client && typeof client === "object"
      ? (client as {
          business_name?: string;
          logo_path?: string;
        })
      : null;

  // ============================================================
  // PRIVATE COMPANY LOGO
  // ============================================================

  let logoUrl: string | null = null;

  if (businessResult.data?.client_id && info?.logo_path) {
    const prefix = `clients/${businessResult.data.client_id}/`;

    const validPath =
      info.logo_path.startsWith(prefix) &&
      /^logo\.(png|jpg|jpeg|webp)$/i.test(info.logo_path.slice(prefix.length));

    if (validPath) {
      const signed = await supabase.storage
        .from("ds-client-logos")
        .createSignedUrl(info.logo_path, 1800);

      if (!signed.error) {
        logoUrl = signed.data?.signedUrl ?? null;
      } else {
        console.warn(
          "[ClientWorkspace] Company logo unavailable:",
          signed.error.message,
        );
      }
    }
  }

  // ============================================================
  // TASKS
  // ============================================================

  if (tasksResult.error) {
    console.error(
      "[ClientWorkspace] Unable to load tasks:",
      tasksResult.error.message,
    );
  }

  const tasks = tasksResult.error ? null : (tasksResult.data ?? []);

  const tasksError = tasksResult.error?.message ?? null;

  // ============================================================
  // ADDITIONAL CHARGES
  // ============================================================

  if (chargesResult.error) {
    console.error(
      "[ClientWorkspace] Unable to load charges:",
      chargesResult.error.message,
    );
  }

  const charges = chargesResult.error ? null : (chargesResult.data ?? []);

  // ============================================================
  // HOURS
  // ============================================================

  // Internal time entries remain protected until
  // client visibility permissions are established.
  const reportedHours: number | null = null;

  // ============================================================
  // MEETINGS
  // ============================================================

  const meetings = meetingsResult.ok ? meetingsResult.data : null;

  const meetingError = meetingsResult.ok ? null : meetingsResult.error;

  // ============================================================
  // RETURN
  // ============================================================

  return {
    members,

    tasks,
    tasksError,

    charges,

    businessName: info?.business_name ?? null,

    logoUrl,

    reportedHours,

    meetings,
    meetingError,
  };
}
