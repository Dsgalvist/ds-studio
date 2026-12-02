"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ActionResult<T extends string> =
  | { ok: true; value: T }
  | { ok: false; error: string };

type MeetingInput = {
  title: string;
  startAt: string;
  endAt: string;
  description?: string | null;
  meetingType: "online" | "in_person";
  location?: string | null;
  meetingUrl?: string | null;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected server error.";
}

function validSchedule(startAt: string, endAt: string): boolean {
  const start = Date.parse(startAt);
  const end = Date.parse(endAt);
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start > Date.now() &&
    end > start &&
    end - start <= 12 * 60 * 60 * 1000
  );
}

async function authorizedProject(projectId: string) {
  if (!UUID.test(projectId)) throw new Error("Invalid project.");
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Authentication required.");
  const { data: side, error } = await supabase.rpc("ds_meeting_access_side", {
    p_project_id: projectId,
  });
  if (error) throw new Error(error.message);
  if (side !== "studio" && side !== "client")
    throw new Error("Project access denied.");
  return supabase;
}

async function authorizedMeeting(meetingId: string) {
  if (!UUID.test(meetingId)) throw new Error("Invalid meeting.");
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Authentication required.");
  const { data: meeting, error } = await supabase
    .from("project_meetings")
    .select("id, project_id")
    .eq("id", meetingId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!meeting) throw new Error("Meeting not found or access denied.");
  const projectId = String(meeting.project_id);
  const { data: side, error: sideError } = await supabase.rpc(
    "ds_meeting_access_side",
    {
      p_project_id: projectId,
    },
  );
  if (sideError) throw new Error(sideError.message);
  if (side !== "studio" && side !== "client")
    throw new Error("Project access denied.");
  return { supabase, projectId };
}

function refreshMeetings(projectId: string) {
  for (const lang of ["es", "en"]) {
    revalidatePath(`/${lang}/portal/projects/${projectId}/meetings`);
    revalidatePath(`/${lang}/portal/projects/${projectId}`);
    revalidatePath(`/${lang}/portal/meetings`);
    revalidatePath(`/${lang}/portal/dashboard`);
  }
}

export async function proposeMeeting(
  projectId: string,
  input: MeetingInput,
): Promise<ActionResult<string>> {
  try {
    const title = input.title.trim();
    const description = input.description?.trim() || null;
    const location = input.location?.trim() || null;
    const meetingUrl = input.meetingUrl?.trim() || null;
    if (
      !title ||
      title.length > 150 ||
      (description?.length ?? 0) > 2000 ||
      !["online", "in_person"].includes(input.meetingType) ||
      (location?.length ?? 0) > 500 ||
      (meetingUrl?.length ?? 0) > 2000 ||
      !validSchedule(input.startAt, input.endAt)
    ) {
      return { ok: false, error: "Invalid meeting details." };
    }
    const supabase = await authorizedProject(projectId);
    const { data, error } = await supabase.rpc("ds_propose_meeting", {
      p_project_id: projectId,
      p_title: title,
      p_start_at: new Date(input.startAt).toISOString(),
      p_end_at: new Date(input.endAt).toISOString(),
      p_description: description,
      p_meeting_type: input.meetingType,
      p_location: location,
      p_meeting_url: meetingUrl,
    });
    if (error) return { ok: false, error: error.message };
    if (typeof data !== "string" || !UUID.test(data))
      return { ok: false, error: "Invalid server response." };
    refreshMeetings(projectId);
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function rescheduleMeeting(
  meetingId: string,
  startAt: string,
  endAt: string,
  reason?: string,
): Promise<ActionResult<string>> {
  try {
    if (!validSchedule(startAt, endAt) || (reason?.length ?? 0) > 1000)
      return { ok: false, error: "Invalid proposed schedule." };
    const { supabase, projectId } = await authorizedMeeting(meetingId);
    const { data, error } = await supabase.rpc("ds_reschedule_meeting", {
      p_meeting_id: meetingId,
      p_start_at: new Date(startAt).toISOString(),
      p_end_at: new Date(endAt).toISOString(),
      p_reason: reason?.trim() || null,
    });
    if (error) return { ok: false, error: error.message };
    if (typeof data !== "string" || !UUID.test(data))
      return { ok: false, error: "Invalid server response." };
    refreshMeetings(projectId);
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function cancelMeeting(
  meetingId: string,
  reason?: string,
): Promise<ActionResult<string>> {
  try {
    if ((reason?.length ?? 0) > 1000)
      return { ok: false, error: "Cancellation reason is too long." };
    const { supabase, projectId } = await authorizedMeeting(meetingId);
    const { data, error } = await supabase.rpc("ds_cancel_meeting", {
      p_meeting_id: meetingId,
      p_reason: reason?.trim() || null,
    });
    if (error) return { ok: false, error: error.message };
    if (typeof data !== "string" || !UUID.test(data))
      return { ok: false, error: "Invalid server response." };
    refreshMeetings(projectId);
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function respondMeetingProposal(
  proposalId: string,
  approve: boolean,
): Promise<ActionResult<string>> {
  try {
    if (!UUID.test(proposalId) || typeof approve !== "boolean")
      return { ok: false, error: "Invalid proposal decision." };
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) throw new Error("Authentication required.");
    const { data: proposal, error: proposalError } = await supabase
      .from("meeting_proposals")
      .select("meeting_id")
      .eq("id", proposalId)
      .maybeSingle();
    if (proposalError) throw new Error(proposalError.message);
    if (!proposal) throw new Error("Proposal not found or access denied.");
    const { projectId } = await authorizedMeeting(String(proposal.meeting_id));
    const { data, error } = await supabase.rpc("ds_respond_meeting_proposal", {
      p_proposal_id: proposalId,
      p_approve: approve,
    });
    if (error) return { ok: false, error: error.message };
    if (typeof data !== "string")
      return { ok: false, error: "Invalid server response." };
    refreshMeetings(projectId);
    return { ok: true, value: data };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
