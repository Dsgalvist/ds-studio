"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

import type { Database, Json } from "@/shared/types/database.types";

type ProjectStatus = Database["public"]["Enums"]["project_status"];

type ProjectCurrency = Database["public"]["Enums"]["project_currency"];

type CreateCompanyArgs =
  Database["public"]["Functions"]["ds_create_company_with_team"]["Args"];

type CreateProjectArgs =
  Database["public"]["Functions"]["ds_create_project_with_team"]["Args"];

const validStatuses: readonly ProjectStatus[] = [
  "lead",
  "pending",
  "active",
  "on_hold",
  "completed",
  "cancelled",
];

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const amountPattern = /^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/;

const MAX_AMOUNT = 9999999999999.99;

// ============================================================
// VALIDATION HELPERS
// ============================================================

function isProjectStatus(value: string): value is ProjectStatus {
  return validStatuses.some((status) => status === value);
}

function isProjectCurrency(value: string): value is ProjectCurrency {
  return value === "CAD" || value === "COP";
}

function readText(formData: FormData, field: string): string {
  const value = formData.get(field);

  return typeof value === "string" ? value.trim() : "";
}

function getCreatedProjectId(value: Json | null): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const projectId = value.project_id;

  if (typeof projectId !== "string" || !uuidPattern.test(projectId)) {
    return null;
  }

  return projectId;
}

// ============================================================
// CACHE INVALIDATION
// ============================================================

function revalidateProjectPages(projectId: string) {
  for (const locale of ["en", "es"]) {
    revalidatePath(`/${locale}/portal/dashboard`);

    revalidatePath(`/${locale}/portal/admin/dashboard`);

    revalidatePath(`/${locale}/portal/client/dashboard`);

    revalidatePath(`/${locale}/portal/projects/new`);

    revalidatePath(`/${locale}/portal/projects/${projectId}`, "layout");
  }
}

// ============================================================
// CREATE PROJECT
// ============================================================

export async function createProject(formData: FormData): Promise<void> {
  const requestedLocale = readText(formData, "locale");

  const locale = isLocale(requestedLocale) ? requestedLocale : "en";

  const basePath = `/${locale}/portal/projects/new`;

  const fail = (reason: string): never =>
    redirect(`${basePath}?error=${encodeURIComponent(reason)}`);

  const supabase = await createClient();

  // ========================================================
  // AUTHENTICATION
  // ========================================================

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect(`/${locale}/portal/login`);
  }

  // ========================================================
  // ADMIN AUTHORIZATION
  // ========================================================

  const [verificationResult, roleResult] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),
    supabase.rpc("ds_current_role"),
  ]);

  if (
    verificationResult.error ||
    verificationResult.data !== true ||
    roleResult.error ||
    roleResult.data !== "admin"
  ) {
    fail("unauthorized");
  }

  // ========================================================
  // FORM DATA
  // ========================================================

  const companyMode = readText(formData, "company_mode");

  const companyId = readText(formData, "company_id");

  const companyName = readText(formData, "company_name");

  const companyCity = readText(formData, "company_city");

  const companyAddress = readText(formData, "company_address");

  const projectName = readText(formData, "project_name");

  const serviceType = readText(formData, "service_type");

  const description = readText(formData, "description");

  const includedScope = readText(formData, "included_scope");

  const excludedScope = readText(formData, "excluded_scope");

  const currency = readText(formData, "currency");

  const status = readText(formData, "status");

  const budgetInput = readText(formData, "initial_amount");

  // ========================================================
  // GENERAL VALIDATION
  // ========================================================

  if (
    !projectName ||
    projectName.length > 200 ||
    !serviceType ||
    serviceType.length > 80 ||
    description.length > 5000 ||
    includedScope.length > 5000 ||
    excludedScope.length > 5000
  ) {
    return fail("invalid_fields");
  }

  if (companyMode !== "new" && companyMode !== "existing") {
    return fail("invalid_company_mode");
  }

  if (!isProjectCurrency(currency)) {
    return fail("invalid_currency");
  }

  if (!isProjectStatus(status)) {
    return fail("invalid_status");
  }

  // ========================================================
  // BUDGET VALIDATION
  // ========================================================

  if (!amountPattern.test(budgetInput)) {
    return fail("invalid_budget");
  }

  const initialAmount = Number(budgetInput);

  if (
    !Number.isFinite(initialAmount) ||
    initialAmount < 0 ||
    initialAmount > MAX_AMOUNT
  ) {
    return fail("invalid_budget");
  }

  // ========================================================
  // COMPANY VALIDATION
  // ========================================================

  if (companyMode === "new") {
    if (
      !companyName ||
      companyName.length > 200 ||
      companyCity.length > 150 ||
      companyAddress.length > 500
    ) {
      return fail("invalid_fields");
    }
  } else {
    if (!uuidPattern.test(companyId)) {
      return fail("invalid_company");
    }

    const companyAccess = await supabase.rpc("ds_is_company_admin", {
      p_company_id: companyId,
    });

    if (companyAccess.error || companyAccess.data !== true) {
      return fail("unauthorized");
    }
  }

  // ========================================================
  // SHARED RPC PARAMETERS
  // ========================================================

  const administratorIds = [
    ...new Set(formData.getAll("administrator_ids").map(String)),
  ];
  if (administratorIds.some((id) => !uuidPattern.test(id)))
    return fail("invalid_fields");
  const sharedParameters = {
    p_administrator_ids: administratorIds,
    p_service_type: serviceType,
    p_currency: currency,
    p_initial_amount: initialAmount,
    p_status: status,

    ...(includedScope
      ? {
          p_included_scope: includedScope,
        }
      : {}),

    ...(excludedScope
      ? {
          p_excluded_scope: excludedScope,
        }
      : {}),
  };

  // ========================================================
  // NEW COMPANY RPC PARAMETERS
  // ========================================================

  const companyParameters: CreateCompanyArgs = {
    ...sharedParameters,

    p_company_name: companyName,
    p_project_name: projectName,

    ...(description
      ? {
          p_project_description: description,
        }
      : {}),

    ...(companyAddress
      ? {
          p_company_address: companyAddress,
        }
      : {}),

    ...(companyCity
      ? {
          p_company_city: companyCity,
        }
      : {}),
  };

  // ========================================================
  // EXISTING COMPANY RPC PARAMETERS
  // ========================================================

  const projectParameters: CreateProjectArgs = {
    ...sharedParameters,

    p_company_id: companyId,
    p_name: projectName,

    ...(description
      ? {
          p_description: description,
        }
      : {}),
  };

  // ========================================================
  // CREATE COMPANY AND PROJECT
  // OR ADD PROJECT TO EXISTING COMPANY
  // ========================================================

  const result =
    companyMode === "new"
      ? await supabase.rpc("ds_create_company_with_team", companyParameters)
      : await supabase.rpc("ds_create_project_with_team", projectParameters);

  // ========================================================
  // HANDLE DATABASE ERRORS
  // ========================================================

  if (result.error) {
    console.error("[Projects] Creation failed:", {
      companyMode,
      code: result.error.code,
      message: result.error.message,
    });

    if (result.error.code === "42501") {
      return fail("unauthorized");
    }

    return fail("creation_failed");
  }

  // ========================================================
  // VALIDATE CREATED PROJECT
  // ========================================================

  const projectId = getCreatedProjectId(result.data);

  if (!projectId) {
    console.error("[Projects] Unexpected creation response.");

    return fail("creation_unconfirmed");
  }

  // ========================================================
  // REVALIDATE AND REDIRECT
  // ========================================================

  revalidateProjectPages(projectId);

  redirect(`/${locale}/portal/projects/${projectId}`);
}

// ============================================================
// UPDATE PROJECT STATUS
// ============================================================

type UpdateStatusResult =
  | {
      success: true;
      status: ProjectStatus;
    }
  | {
      success: false;
      error: string;
    };

export async function updateProjectStatus(
  projectId: string,
  newStatus: string,
): Promise<UpdateStatusResult> {
  if (!uuidPattern.test(projectId)) {
    return {
      success: false,
      error: "invalid_project",
    };
  }

  if (!isProjectStatus(newStatus)) {
    return {
      success: false,
      error: "invalid_status",
    };
  }

  const supabase = await createClient();

  // ========================================================
  // AUTHENTICATION
  // ========================================================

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

  // ========================================================
  // AUTHORIZATION
  // ========================================================

  const [verificationResult, roleResult, projectAccessResult] =
    await Promise.all([
      supabase.rpc("ds_is_verified_user"),

      supabase.rpc("ds_current_role"),

      supabase.rpc("ds_is_project_admin", {
        p_project_id: projectId,
      }),
    ]);

  if (
    verificationResult.error ||
    verificationResult.data !== true ||
    roleResult.error ||
    roleResult.data !== "admin" ||
    projectAccessResult.error ||
    projectAccessResult.data !== true
  ) {
    return {
      success: false,
      error: "unauthorized",
    };
  }

  // ========================================================
  // UPDATE STATUS THROUGH RPC
  // ========================================================

  const result = await supabase.rpc("ds_update_project_status", {
    p_project_id: projectId,
    p_status: newStatus,
  });

  if (result.error) {
    console.error("[Projects] Status update failed:", {
      projectId,
      newStatus,
      code: result.error.code,
      message: result.error.message,
    });

    return {
      success: false,
      error: result.error.code === "42501" ? "unauthorized" : "update_failed",
    };
  }

  // ========================================================
  // VERIFY PERSISTED STATUS
  // ========================================================

  const updatedProject = await supabase
    .from("projects")
    .select("id, status")
    .eq("id", projectId)
    .single();

  if (updatedProject.error || !updatedProject.data) {
    revalidateProjectPages(projectId);

    return {
      success: false,
      error: "update_unconfirmed",
    };
  }

  revalidateProjectPages(projectId);

  return {
    success: true,
    status: updatedProject.data.status,
  };
}
