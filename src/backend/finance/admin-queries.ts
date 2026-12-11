import "server-only";

import { createClient } from "@/backend/supabase/server";

import type { ProjectFinance } from "./types";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadAdminProjectFinance(
  projectId: string,
): Promise<ProjectFinance> {
  if (!UUID.test(projectId)) {
    throw new Error("Invalid project ID.");
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required.");
  }

  const [verification, role, access] =
    await Promise.all([
      supabase.rpc("ds_is_verified_user"),

      supabase.rpc("ds_current_role"),

      supabase.rpc("ds_is_project_admin", {
        p_project_id: projectId,
      }),
    ]);

  if (
    verification.error ||
    verification.data !== true ||
    role.error ||
    role.data !== "admin" ||
    access.error ||
    access.data !== true
  ) {
    throw new Error(
      "Insufficient project permissions.",
    );
  }

  const [summaryResult, servicesResult, paymentsResult] =
    await Promise.all([
      supabase.rpc(
        "ds_get_project_finance_summary",
        {
          p_project_id: projectId,
        },
      ),

      supabase.rpc(
        "ds_get_project_services",
        {
          p_project_id: projectId,
        },
      ),

      supabase.rpc(
        "ds_get_project_payments",
        {
          p_project_id: projectId,
        },
      ),
    ]);

  if (
    summaryResult.error ||
    servicesResult.error ||
    paymentsResult.error
  ) {
    console.error("[finance:admin]", {
      projectId,
      summary: summaryResult.error?.code,
      services: servicesResult.error?.code,
      payments: paymentsResult.error?.code,
    });

    throw new Error(
      "Unable to load complete project financial data.",
    );
  }

  const summary = summaryResult.data?.[0];

  if (!summary) {
    throw new Error(
      "Project financial summary not found.",
    );
  }

  return {
    projectId,
    currency: summary.currency,
    canManage: true,
    services: servicesResult.data ?? [],
    payments: paymentsResult.data ?? [],
    summary,
  };
}