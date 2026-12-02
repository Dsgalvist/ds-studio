import "server-only";

import { createClient } from "@/backend/supabase/server";

export type MeetingAccessSide = "studio" | "client";

export type MeetingStatus = "pending" | "confirmed" | "rejected" | "cancelled";

export type MeetingType = "online" | "in_person";

export type ProposalType = "initial" | "reschedule" | "cancel";

export type ProposalStatus = "pending" | "approved" | "rejected";

export type ProjectMeeting = {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  meeting_type: MeetingType;
  location: string | null;
  meeting_url: string | null;
  status: MeetingStatus;
  confirmed_start_at: string | null;
  confirmed_end_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type MeetingProposal = {
  id: string;
  meeting_id: string;
  proposal_type: ProposalType;
  proposed_start_at: string | null;
  proposed_end_at: string | null;
  proposed_by: string;
  proposed_by_side: MeetingAccessSide;
  reason: string | null;
  status: ProposalStatus;
  studio_approved_at: string | null;
  studio_approved_by: string | null;
  client_approved_at: string | null;
  client_approved_by: string | null;
  created_at: string;
  resolved_at: string | null;
};

export type MeetingActivity = {
  id: string;
  meeting_id: string;
  proposal_id: string | null;
  actor_id: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
};

export type MeetingWithDetails = ProjectMeeting & {
  proposals: MeetingProposal[];
  activity: MeetingActivity[];
};

export type ProjectMeetingsData = {
  projectId: string;
  accessSide: MeetingAccessSide;
  meetings: MeetingWithDetails[];
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertValidProjectId(projectId: string) {
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error("Invalid project ID.");
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected server error.";
}

/**
 * Retrieves meetings, proposals and activity for one project.
 *
 * Authorization:
 * - Requires an authenticated user.
 * - Uses ds_meeting_access_side for project access.
 * - All SELECT queries remain subject to Supabase RLS.
 *
 * No service-role key is used.
 */
export async function getProjectMeetings(
  projectId: string,
): Promise<ProjectMeetingsData> {
  assertValidProjectId(projectId);

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required.");
  }

  const { data: accessSide, error: accessError } = await supabase.rpc(
    "ds_meeting_access_side",
    {
      p_project_id: projectId,
    },
  );

  if (accessError) {
    throw new Error(accessError.message);
  }

  if (accessSide !== "studio" && accessSide !== "client") {
    throw new Error("Project access denied.");
  }

  const { data: meetingRows, error: meetingsError } = await supabase
    .from("project_meetings")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (meetingsError) {
    throw new Error(meetingsError.message);
  }

  const meetings = (meetingRows ?? []) as ProjectMeeting[];

  if (meetings.length === 0) {
    return {
      projectId,
      accessSide,
      meetings: [],
    };
  }

  const meetingIds = meetings.map((meeting) => meeting.id);

  const [proposalsResult, activityResult] = await Promise.all([
    supabase
      .from("meeting_proposals")
      .select("*")
      .in("meeting_id", meetingIds)
      .order("created_at", { ascending: false }),

    supabase
      .from("meeting_activity")
      .select("*")
      .in("meeting_id", meetingIds)
      .order("created_at", { ascending: false }),
  ]);

  if (proposalsResult.error) {
    throw new Error(proposalsResult.error.message);
  }

  if (activityResult.error) {
    throw new Error(activityResult.error.message);
  }

  const proposals = (proposalsResult.data ?? []) as MeetingProposal[];

  const activities = (activityResult.data ?? []) as MeetingActivity[];

  const proposalsByMeeting = new Map<string, MeetingProposal[]>();

  const activityByMeeting = new Map<string, MeetingActivity[]>();

  for (const proposal of proposals) {
    const existing = proposalsByMeeting.get(proposal.meeting_id) ?? [];

    existing.push(proposal);

    proposalsByMeeting.set(proposal.meeting_id, existing);
  }

  for (const activity of activities) {
    const existing = activityByMeeting.get(activity.meeting_id) ?? [];

    existing.push(activity);

    activityByMeeting.set(activity.meeting_id, existing);
  }

  const meetingsWithDetails: MeetingWithDetails[] = meetings.map((meeting) => ({
    ...meeting,
    proposals: proposalsByMeeting.get(meeting.id) ?? [],
    activity: activityByMeeting.get(meeting.id) ?? [],
  }));

  return {
    projectId,
    accessSide,
    meetings: meetingsWithDetails,
  };
}

/**
 * Retrieves one meeting within an authorized project.
 *
 * The project ID is required to prevent accidental
 * cross-project access.
 */
export async function getProjectMeetingById(
  projectId: string,
  meetingId: string,
): Promise<MeetingWithDetails | null> {
  assertValidProjectId(projectId);

  if (!UUID_PATTERN.test(meetingId)) {
    throw new Error("Invalid meeting ID.");
  }

  const data = await getProjectMeetings(projectId);

  return data.meetings.find((meeting) => meeting.id === meetingId) ?? null;
}

/**
 * Returns pending proposals requiring a response
 * from the current user's side.
 *
 * The proposing side cannot approve or reject
 * its own proposal.
 */
export function getPendingMeetingProposals(data: ProjectMeetingsData): Array<{
  meeting: MeetingWithDetails;
  proposal: MeetingProposal;
}> {
  const pending: Array<{
    meeting: MeetingWithDetails;
    proposal: MeetingProposal;
  }> = [];

  for (const meeting of data.meetings) {
    for (const proposal of meeting.proposals) {
      if (
        proposal.status === "pending" &&
        proposal.proposed_by_side !== data.accessSide
      ) {
        pending.push({
          meeting,
          proposal,
        });
      }
    }
  }

  return pending.sort(
    (a, b) =>
      new Date(b.proposal.created_at).getTime() -
      new Date(a.proposal.created_at).getTime(),
  );
}

/**
 * Returns the effective display schedule.
 *
 * Confirmed meetings always use confirmed dates.
 * Pending initial meetings use their proposed dates.
 *
 * Pending reschedule proposals do not replace
 * an already confirmed schedule.
 */
export function getMeetingDisplaySchedule(meeting: MeetingWithDetails): {
  startAt: string | null;
  endAt: string | null;
  isConfirmed: boolean;
} {
  if (
    meeting.status === "confirmed" &&
    meeting.confirmed_start_at &&
    meeting.confirmed_end_at
  ) {
    return {
      startAt: meeting.confirmed_start_at,
      endAt: meeting.confirmed_end_at,
      isConfirmed: true,
    };
  }

  if (meeting.status === "pending") {
    const initialProposal = meeting.proposals.find(
      (proposal) =>
        proposal.proposal_type === "initial" && proposal.status === "pending",
    );

    return {
      startAt: initialProposal?.proposed_start_at ?? null,
      endAt: initialProposal?.proposed_end_at ?? null,
      isConfirmed: false,
    };
  }

  return {
    startAt: meeting.confirmed_start_at,
    endAt: meeting.confirmed_end_at,
    isConfirmed: false,
  };
}

/**
 * Safe wrapper for pages that need an error state
 * instead of throwing.
 */
export async function loadProjectMeetings(
  projectId: string,
): Promise<
  { ok: true; data: ProjectMeetingsData } | { ok: false; error: string }
> {
  try {
    const data = await getProjectMeetings(projectId);

    return {
      ok: true,
      data,
    };
  } catch (error) {
    console.error("[meetings:load]", getErrorMessage(error));

    return {
      ok: false,
      error: getErrorMessage(error),
    };
  }
}
