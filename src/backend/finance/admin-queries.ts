import "server-only";

import { createClient } from "@/backend/supabase/server";
import { calculateProjectFinance } from "./calculations";

import type { AdditionalCharge, FinancePayment, ProjectFinance } from "./types";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function loadAdminProjectFinance(
  projectId: string,
): Promise<ProjectFinance> {
  if (!UUID.test(projectId)) {
    throw new Error("Invalid project ID");
  }

  const supabase = await createClient();

  const { data: auth, error: authError } = await supabase.auth.getUser();

  if (authError || !auth.user) {
    throw new Error("Not authenticated");
  }

  const [profile, membership] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", auth.user.id).single(),

    supabase
      .from("project_members")
      .select("can_manage")
      .eq("project_id", projectId)
      .eq("user_id", auth.user.id)
      .maybeSingle(),
  ]);

  if (
    profile.error ||
    membership.error ||
    profile.data?.role !== "admin" ||
    membership.data?.can_manage !== true
  ) {
    throw new Error("Insufficient project permissions");
  }

  const [project, charges, payments, contracts] = await Promise.all([
    supabase
      .from("projects")
      .select("id,currency,estimated_budget")
      .eq("id", projectId)
      .single(),

    supabase
      .from("project_additional_charges")
      .select(
        "id,project_id,description,amount,status,created_by,created_at,voided_by,voided_at",
      )
      .eq("project_id", projectId)
      .order("created_at", {
        ascending: false,
      }),

    supabase
      .from("payments")
      .select(
        "id,project_id,contract_id,amount,paid_on,method,reference,created_at",
      )
      .eq("project_id", projectId)
      .order("paid_on", {
        ascending: false,
      }),

    supabase
      .from("contracts")
      .select("total_amount,status")
      .eq("project_id", projectId)
      .order("created_at", {
        ascending: false,
      }),
  ]);

  if (
    project.error ||
    !project.data ||
    charges.error ||
    payments.error ||
    contracts.error
  ) {
    throw new Error("Could not load complete financial data");
  }

  const chargeRows = (charges.data ?? []) as AdditionalCharge[];

  const paymentRows = (payments.data ?? []) as FinancePayment[];

  const signedContract = (contracts.data ?? []).find(
    (contract) => contract.status === "signed",
  );

  return {
    projectId,
    currency: project.data.currency,
    charges: chargeRows,
    payments: paymentRows,

    summary: calculateProjectFinance({
      initialBudget: project.data.estimated_budget,

      charges: chargeRows,
      payments: paymentRows,

      contractTotal: signedContract?.total_amount ?? null,
    }),
  };
}
