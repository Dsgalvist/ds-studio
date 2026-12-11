import "server-only";
import { createClient } from "@/backend/supabase/server";
import type { Database } from "@/shared/types/database.types";
export type MeetingAccessSide = "studio" | "client";
export type MeetingStatus = Database["public"]["Enums"]["meeting_status"];
export type MeetingChangeStatus =
  Database["public"]["Enums"]["meeting_change_status"];
export type ProjectMeeting =
  Database["public"]["Functions"]["ds_get_project_meetings_v2"]["Returns"][number];
export type MeetingChangeRequest =
  Database["public"]["Functions"]["ds_get_meeting_change_requests"]["Returns"][number];
export type MeetingWithDetails = ProjectMeeting & {
  changes: MeetingChangeRequest[];
};
export type ProjectMeetingsData = {
  projectId: string;
  userId: string;
  accessSide: MeetingAccessSide;
  meetings: MeetingWithDetails[];
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function getProjectMeetings(
  projectId: string,
): Promise<ProjectMeetingsData> {
  if (!UUID.test(projectId)) throw new Error("Invalid project.");
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Authentication required.");
  const [verification, role, membership] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),
    supabase.rpc("ds_current_role"),
    supabase.rpc("ds_is_project_member", { p_project_id: projectId }),
  ]);
  if (
    verification.error ||
    verification.data !== true ||
    role.error ||
    membership.error ||
    membership.data !== true ||
    (role.data !== "admin" && role.data !== "client")
  )
    throw new Error("Project access denied.");
  const accessSide: MeetingAccessSide =
    role.data === "admin" ? "studio" : "client";
  const { data: meetings, error } = await supabase.rpc(
    "ds_get_project_meetings_v2",
    { p_project_id: projectId },
  );
  if (error) {
    console.error("[meetings:list]", error.message);
    throw new Error("Unable to load project meetings.");
  }
  const meetingsWithDetails = await Promise.all(
    (meetings ?? []).map(async (meeting) => {
      const { data: changes, error: changesError } = await supabase.rpc(
        "ds_get_meeting_change_requests",
        { p_meeting_id: meeting.meeting_id },
      );
      if (changesError) {
        console.error("[meetings:changes]", changesError.message);
        throw new Error("Unable to load meeting change requests.");
      }
      return {
        ...meeting,
        notes: accessSide === "studio" ? meeting.notes : "",
        changes: changes ?? [],
      };
    }),
  );
  return {
    projectId,
    userId: user.id,
    accessSide,
    meetings: meetingsWithDetails,
  };
}
export async function getProjectMeetingById(
  projectId: string,
  meetingId: string,
): Promise<MeetingWithDetails | null> {
  if (!UUID.test(meetingId)) throw new Error("Invalid meeting.");
  const data = await getProjectMeetings(projectId);
  return (
    data.meetings.find((meeting) => meeting.meeting_id === meetingId) ?? null
  );
}
export function getPendingMeetingProposals(data: ProjectMeetingsData) {
  const role = data.accessSide === "studio" ? "admin" : "client";
  const initial = data.meetings.filter(
    (meeting) => meeting.status === "pending" && meeting.creator_role !== role,
  );
  const changes = data.meetings.flatMap((meeting) =>
    meeting.changes
      .filter(
        (change) =>
          change.status === "pending" && change.requester_role !== role,
      )
      .map((change) => ({ meeting, change })),
  );
  return { initial, changes };
}
export function getMeetingDisplaySchedule(meeting: MeetingWithDetails) {
  return {
    startAt: meeting.scheduled_at,
    endAt: new Date(
      new Date(meeting.scheduled_at).getTime() +
        meeting.duration_minutes * 60_000,
    ).toISOString(),
    isConfirmed: meeting.status === "confirmed",
  };
}
export async function loadProjectMeetings(
  projectId: string,
): Promise<
  { ok: true; data: ProjectMeetingsData } | { ok: false; error: string }
> {
  try {
    return { ok: true, data: await getProjectMeetings(projectId) };
  } catch (error) {
    console.error("[meetings:load]", error);
    return { ok: false, error: "Unable to load project meetings." };
  }
}
