"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/backend/supabase/server";
import type { Database } from "@/shared/types/database.types";

type MeetingStatus = Database["public"]["Enums"]["meeting_status"];

type ActionResult = { ok: true; value: string } | { ok: false; error: string };

type MeetingInput = {
  title: string;
  description: string;
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string;
  meetingMode: "online" | "in_person";
  meetingLocation: string;
};

type ScheduleInput = {
  scheduledAt: string;
  durationMinutes: number;
  meetingUrl: string;
  meetingMode: "online" | "in_person";
  meetingLocation: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUUID(value: string) {
  if (!UUID.test(value)) {
    throw new Error("Invalid identifier.");
  }
}

function validateSchedule(input: ScheduleInput) {
  const timestamp = Date.parse(input.scheduledAt);

  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
    throw new Error("Select a valid future meeting date.");
  }

  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 15 ||
    input.durationMinutes > 480
  ) {
    throw new Error("Meeting duration must be between 15 and 480 minutes.");
  }

  const meetingUrl = input.meetingUrl.trim();
  const meetingLocation = input.meetingLocation.trim();
  if (input.meetingMode !== "online" && input.meetingMode !== "in_person")
    throw new Error("Invalid meeting modality or location");
  if (
    input.meetingMode === "online"
      ? !meetingUrl || !!meetingLocation
      : !meetingLocation || !!meetingUrl || meetingLocation.length > 500
  )
    throw new Error("Invalid meeting modality or location");

  if (meetingUrl) {
    let parsed: URL;

    try {
      parsed = new URL(meetingUrl);
    } catch {
      throw new Error("Invalid meeting URL.");
    }

    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      meetingUrl.length > 2000
    ) {
      throw new Error("Use a valid HTTPS meeting URL.");
    }
  }

  return {
    scheduledAt: new Date(timestamp).toISOString(),
    durationMinutes: input.durationMinutes,
    meetingUrl,
    meetingMode: input.meetingMode,
    meetingLocation,
  };
}

function validateMeeting(input: MeetingInput) {
  const title = input.title.trim();
  const description = input.description.trim();

  if (!title || title.length > 150) {
    throw new Error("Invalid meeting title.");
  }

  if (description.length > 2000) {
    throw new Error("Meeting description is too long.");
  }

  return {
    ...validateSchedule(input),
    title,
    description,
  };
}

function validateReason(reason: string) {
  const value = reason.trim();

  if (value.length > 1000) {
    throw new Error("The reason is too long.");
  }

  return value;
}

async function authorizedProject(projectId: string) {
  assertUUID(projectId);

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required.");
  }

  const [verification, role, membership] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),

    supabase.rpc("ds_current_role"),

    supabase.rpc("ds_is_project_member", {
      p_project_id: projectId,
    }),
  ]);

  if (
    verification.error ||
    verification.data !== true ||
    role.error ||
    membership.error ||
    membership.data !== true ||
    (role.data !== "admin" && role.data !== "client")
  ) {
    throw new Error("Project access denied.");
  }

  return {
    supabase,
    user,
    role: role.data,
  };
}

async function authorizedMeeting(projectId: string, meetingId: string) {
  assertUUID(meetingId);

  const context = await authorizedProject(projectId);

  const { data: meeting, error } = await context.supabase
    .from("meetings")
    .select("id, project_id, status, created_by, updated_at")
    .eq("id", meetingId)
    .eq("project_id", projectId)
    .maybeSingle();

  if (error || !meeting) {
    throw new Error("Meeting not found or access denied.");
  }

  return {
    ...context,
    meeting,
  };
}

async function authorizedChange(
  projectId: string,
  meetingId: string,
  requestId: string,
) {
  assertUUID(requestId);

  const context = await authorizedMeeting(projectId, meetingId);

  const { data, error } = await context.supabase.rpc(
    "ds_get_meeting_change_requests",
    {
      p_meeting_id: meetingId,
    },
  );

  const change = data?.find((item) => item.request_id === requestId);

  if (error || !change) {
    throw new Error("Meeting request not found.");
  }

  return {
    ...context,
    change,
  };
}

function refreshMeetings(projectId: string) {
  for (const lang of ["es", "en"]) {
    const base = `/${lang}/portal/projects/${projectId}`;

    revalidatePath(base, "layout");
    revalidatePath(`${base}/meetings`);

    revalidatePath(`/${lang}/portal/dashboard`);
    revalidatePath(`/${lang}/portal/admin/dashboard`);
    revalidatePath(`/${lang}/portal/client/dashboard`);
  }
}

function complete(
  projectId: string,
  data: string | null,
  error: { message: string } | null,
): ActionResult {
  if (error || !data) {
    console.error("[meetings:mutation]", error?.message);

    return {
      ok: false,
      error:
        error?.message &&
        /^(Meeting has not (started|ended) yet|Resolve pending meeting changes before recording the outcome|Reschedule request contains no changes|Invalid meeting modality or location)$/.test(
          error.message,
        )
          ? error.message
          : "Unable to complete the meeting operation. Check its current status and permissions.",
    };
  }

  refreshMeetings(projectId);

  return {
    ok: true,
    value: data,
  };
}

function failure(error: unknown): ActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : "Unexpected meeting error.",
  };
}

// ============================================================
// CREATE MEETING
// ============================================================

export async function proposeMeeting(
  projectId: string,
  input: MeetingInput,
): Promise<ActionResult> {
  try {
    const fields = validateMeeting(input);

    const { supabase } = await authorizedProject(projectId);

    const { data, error } = await supabase.rpc("ds_create_meeting_v2", {
      p_project_id: projectId,
      p_title: fields.title,
      p_scheduled_at: fields.scheduledAt,
      p_duration_minutes: fields.durationMinutes,
      p_mode: fields.meetingMode,
      p_location: fields.meetingLocation,

      ...(fields.description ? { p_description: fields.description } : {}),

      ...(fields.meetingUrl ? { p_meeting_url: fields.meetingUrl } : {}),
    });

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// EDIT PENDING MEETING
// ============================================================

export async function editPendingMeeting(
  projectId: string,
  meetingId: string,
  input: MeetingInput,
): Promise<ActionResult> {
  try {
    const fields = validateMeeting(input);

    const { supabase, meeting } = await authorizedMeeting(projectId, meetingId);

    if (meeting.status !== "pending") {
      throw new Error("The meeting is no longer pending.");
    }

    const { data, error } = await supabase.rpc("ds_update_pending_meeting_v2", {
      p_meeting_id: meetingId,
      p_title: fields.title,
      p_description: fields.description,
      p_scheduled_at: fields.scheduledAt,
      p_duration_minutes: fields.durationMinutes,
      p_mode: fields.meetingMode,
      p_location: fields.meetingLocation,
      p_meeting_url: fields.meetingUrl,
    });

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// RESPOND TO INITIAL MEETING
// ============================================================

export async function respondMeeting(
  projectId: string,
  meetingId: string,
  approve: boolean,
  expectedUpdatedAt: string,
): Promise<ActionResult> {
  try {
    if (
      typeof approve !== "boolean" ||
      !Number.isFinite(Date.parse(expectedUpdatedAt))
    ) {
      throw new Error("Invalid meeting response.");
    }

    const { supabase, meeting } = await authorizedMeeting(projectId, meetingId);

    if (meeting.status !== "pending") {
      throw new Error("The meeting is no longer pending.");
    }

    const { data, error } = await supabase.rpc("ds_respond_meeting", {
      p_meeting_id: meetingId,
      p_approve: approve,
      p_expected_updated_at: expectedUpdatedAt,
    });

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// CANCEL PENDING MEETING
// ============================================================

export async function cancelPendingMeeting(
  projectId: string,
  meetingId: string,
): Promise<ActionResult> {
  try {
    const { supabase, meeting } = await authorizedMeeting(projectId, meetingId);

    if (meeting.status !== "pending") {
      throw new Error("The meeting is no longer pending.");
    }

    const { data, error } = await supabase.rpc("ds_cancel_pending_meeting", {
      p_meeting_id: meetingId,
    });

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// REQUEST RESCHEDULE
// ============================================================

export async function rescheduleMeeting(
  projectId: string,
  meetingId: string,
  input: ScheduleInput,
  reason = "",
): Promise<ActionResult> {
  try {
    const fields = validateSchedule(input);
    const cleanReason = validateReason(reason);

    const { supabase, meeting } = await authorizedMeeting(projectId, meetingId);

    if (meeting.status !== "confirmed") {
      throw new Error("The meeting is not confirmed.");
    }

    const { data, error } = await supabase.rpc(
      "ds_request_meeting_reschedule_v2",
      {
        p_meeting_id: meetingId,
        p_scheduled_at: fields.scheduledAt,
        p_duration_minutes: fields.durationMinutes,
        p_mode: fields.meetingMode,
        p_location: fields.meetingLocation,
        p_meeting_url: fields.meetingUrl,

        ...(cleanReason ? { p_reason: cleanReason } : {}),
      },
    );

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// REQUEST CANCELLATION
// ============================================================

export async function cancelMeeting(
  projectId: string,
  meetingId: string,
  reason = "",
): Promise<ActionResult> {
  try {
    const cleanReason = validateReason(reason);

    const { supabase, meeting } = await authorizedMeeting(projectId, meetingId);

    if (meeting.status !== "confirmed") {
      throw new Error("The meeting is not confirmed.");
    }

    const { data, error } = await supabase.rpc(
      "ds_request_meeting_cancellation",
      {
        p_meeting_id: meetingId,

        ...(cleanReason ? { p_reason: cleanReason } : {}),
      },
    );

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// RESPOND TO CHANGE REQUEST
// ============================================================

export async function respondMeetingProposal(
  projectId: string,
  meetingId: string,
  requestId: string,
  approve: boolean,
): Promise<ActionResult> {
  try {
    if (typeof approve !== "boolean") {
      throw new Error("Invalid decision.");
    }

    const { supabase, change, role } = await authorizedChange(
      projectId,
      meetingId,
      requestId,
    );

    if (change.status !== "pending" || change.requester_role === role) {
      throw new Error("You cannot respond to this request.");
    }

    const { data, error } = await supabase.rpc("ds_respond_meeting_change", {
      p_request_id: requestId,
      p_approve: approve,
    });

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// WITHDRAW CHANGE REQUEST
// ============================================================

export async function withdrawMeetingChange(
  projectId: string,
  meetingId: string,
  requestId: string,
): Promise<ActionResult> {
  try {
    const { supabase, change } = await authorizedChange(
      projectId,
      meetingId,
      requestId,
    );

    if (change.status !== "pending") {
      throw new Error("The request is no longer pending.");
    }

    const { data, error } = await supabase.rpc("ds_withdraw_meeting_change", {
      p_request_id: requestId,
    });

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// UPDATE MEETING OUTCOME
// ============================================================

export async function updateMeetingOutcome(
  projectId: string,
  meetingId: string,
  status: MeetingStatus,
): Promise<ActionResult> {
  try {
    if (status !== "completed" && status !== "no_show") {
      throw new Error("Invalid meeting outcome.");
    }

    const { supabase, role } = await authorizedMeeting(projectId, meetingId);

    if (role !== "admin") {
      throw new Error("Administrator access required.");
    }

    const { data, error } = await supabase.rpc("ds_update_meeting_outcome", {
      p_meeting_id: meetingId,
      p_status: status,
    });

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}

// ============================================================
// PRIVATE STUDIO NOTES
// ============================================================

export async function updateMeetingNotes(
  projectId: string,
  meetingId: string,
  notes: string,
): Promise<ActionResult> {
  try {
    const cleanNotes = notes.trim();

    if (cleanNotes.length > 5000) {
      throw new Error("Meeting notes are too long.");
    }

    const { supabase, role } = await authorizedMeeting(projectId, meetingId);

    if (role !== "admin") {
      throw new Error("Administrator access required.");
    }

    const { data, error } = await supabase.rpc("ds_update_meeting_notes", {
      p_meeting_id: meetingId,
      p_notes: cleanNotes,
    });

    return complete(projectId, data, error);
  } catch (error) {
    return failure(error);
  }
}
