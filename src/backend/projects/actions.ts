"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

const validStatuses = [
  "lead",
  "pending",
  "active",
  "on_hold",
  "completed",
  "cancelled",
] as const;

type ProjectStatus = (typeof validStatuses)[number];

const manageableStatuses = [
  "pending",
  "active",
  "on_hold",
  "completed",
] as const;

type ManageableProjectStatus = (typeof manageableStatuses)[number];

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string) {
  if (!datePattern.test(value)) return false;

  const d = new Date(`${value}T12:00:00Z`);

  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// ============================================================
// CREATE PROJECT
// ============================================================

export async function createProject(formData: FormData) {
  const requestedLocale = String(formData.get("locale") ?? "en");

  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

  const basePath = `/${locale}/portal/projects/new`;

  const fail = (reason: string): never =>
    redirect(`${basePath}?error=${encodeURIComponent(reason)}`);

  const supabase = await createClient();

  // AUTHENTICATION

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect(`/${locale}/portal/login`);
  }

  // ADMIN AUTHORIZATION

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    fail("unauthorized");
  }

  // FORM DATA

  const businessName = String(formData.get("business_name") ?? "").trim();

  const projectName = String(formData.get("project_name") ?? "").trim();

  const description = String(formData.get("description") ?? "").trim();

  const country = String(formData.get("country") ?? "");
  const status = String(formData.get("status") ?? "");

  const startsOn = String(formData.get("starts_on") ?? "");

  const dueOn = String(formData.get("due_on") ?? "");

  const projectType = String(formData.get("project_type") ?? "").trim();

  const budgetInput = String(formData.get("estimated_budget") ?? "").trim();

  const weeksInput = String(formData.get("estimated_weeks") ?? "").trim();

  const memberIds = [...new Set(formData.getAll("member_ids").map(String))];

  const clientAccess = String(formData.get("client_access") ?? "later");

  const clientEmail = String(formData.get("client_email") ?? "")
    .trim()
    .toLowerCase();

  // GENERAL VALIDATION

  if (
    !businessName ||
    !projectName ||
    businessName.length > 200 ||
    projectName.length > 200 ||
    description.length > 5000 ||
    projectType.length > 80
  ) {
    fail("invalid_fields");
  }

  // COUNTRY

  if (country !== "CA" && country !== "CO") {
    fail("invalid_country");
  }

  // STATUS

  if (!validStatuses.includes(status as ProjectStatus)) {
    fail("invalid_status");
  }

  // MEMBERS

  if (memberIds.length === 0 || memberIds.some((id) => !uuidPattern.test(id))) {
    fail("missing_members");
  }

  // CLIENT ACCESS

  if (clientAccess !== "later" && clientAccess !== "invite") {
    fail("invalid_client_access");
  }

  if (
    clientAccess === "invite" &&
    (clientEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail))
  ) {
    fail("invalid_client_email");
  }

  // DATES

  if (
    (startsOn && !validDate(startsOn)) ||
    (dueOn && !validDate(dueOn)) ||
    (startsOn && dueOn && dueOn < startsOn)
  ) {
    fail("invalid_dates");
  }

  // ESTIMATED BUDGET

  const budgetPattern = /^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/;

  if (budgetInput && !budgetPattern.test(budgetInput)) {
    fail("invalid_budget");
  }

  // ESTIMATED WEEKS

  if (
    weeksInput &&
    (!/^\d+$/.test(weeksInput) ||
      Number(weeksInput) < 1 ||
      Number(weeksInput) > 520)
  ) {
    fail("invalid_weeks");
  }

  const currency = country === "CA" ? "CAD" : "COP";

  // CREATE PROJECT USING V2 RPC

  const { data: projectId, error } = await supabase.rpc(
    "create_studio_project_v2",
    {
      p_business_name: businessName,
      p_project_name: projectName,
      p_description: description,
      p_country: country,
      p_currency: currency,
      p_status: status,
      p_starts_on: startsOn || null,
      p_due_on: dueOn || null,
      p_member_ids: memberIds,
      p_estimated_budget: budgetInput || null,
      p_project_type: projectType || null,
      p_estimated_weeks: weeksInput ? Number(weeksInput) : null,
    },
  );

  if (error || typeof projectId !== "string" || !uuidPattern.test(projectId)) {
    console.error("[Projects] Creation failed:", {
      code: error?.code,
      message: error?.message,
    });

    fail("creation_failed");
  }

  // INITIAL CLIENT INVITATION
  // Runs only after successful project creation.

  let invitationStatus = "";

  if (clientAccess === "invite") {
    const { error: invitationError } = await supabase.rpc(
      "create_project_invitation",
      {
        p_project_id: projectId,
        p_email: clientEmail,
      },
    );

    if (invitationError) {
      console.error("[Projects] Initial invitation failed:", {
        projectId,
        code: invitationError.code,
        message: invitationError.message,
      });

      invitationStatus = "?invitation=failed";
    } else {
      invitationStatus = "?invitation=created";
    }
  }

  revalidatePath(`/${locale}/portal/dashboard`);

  revalidatePath(`/${locale}/portal/projects/${projectId}`);

  redirect(`/${locale}/portal/projects/${projectId}${invitationStatus}`);
}

// ============================================================
// UPDATE PROJECT STATUS
// ============================================================

export async function updateProjectStatus(
  projectId: string,
  newStatus: string,
): Promise<
  | {
      success: true;
      status: string;
    }
  | {
      success: false;
      error: string;
    }
> {
  if (!manageableStatuses.includes(newStatus as ManageableProjectStatus)) {
    return {
      success: false,
      error: "invalid_status",
    };
  }

  if (!uuidPattern.test(projectId)) {
    return {
      success: false,
      error: "invalid_project",
    };
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      error: "unauthenticated",
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    return {
      success: false,
      error: "unauthorized",
    };
  }

  const { data: updatedProject, error: updateError } = await supabase
    .from("projects")
    .update({
      status: newStatus,
    })
    .eq("id", projectId)
    .select("id, status")
    .single();

  if (updateError || !updatedProject) {
    console.error("[Projects] STATUS UPDATE DIAGNOSTIC", {
      projectId,
      newStatus,
      authenticatedUserId: user.id,
      code: updateError?.code ?? null,
      message: updateError?.message ?? null,
      details: updateError?.details ?? null,
      hint: updateError?.hint ?? null,
      updatedProject,
    });

    return {
      success: false,
      error: "update_failed",
    };
  }

  return {
    success: true,
    status: updatedProject.status,
  };
}
