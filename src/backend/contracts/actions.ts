"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";

type ActionResult = { ok: boolean; error?: string };

type ContractDetails = {
  total_amount: number;
  starts_on: string | null;
  due_on: string | null;
  scope_of_work: string | null;
  included_services: string | null;
  excluded_services: string | null;
  payment_terms: string | null;
  additional_terms: string | null;
  jurisdiction_code: "CO" | "CA-AB";
  document_language: "es" | "en";
  revision_rounds: number;
  warranty_days: number;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const fail = (error: string): ActionResult => ({
  ok: false,
  error,
});

const read = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

const nullable = (value: string) => value || null;

function validDate(value: string) {
  if (!DATE.test(value)) return false;

  const date = new Date(`${value}T12:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function parseBase(form: FormData) {
  const lang = read(form, "lang");
  const projectId = read(form, "project_id");

  return (lang === "es" || lang === "en") && UUID.test(projectId)
    ? { lang, projectId }
    : null;
}

async function getManager(projectId: string) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { supabase, authorized: false };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || profile?.role !== "admin") {
    return { supabase, authorized: false };
  }

  const { data: membership, error: memberError } = await supabase
    .from("project_members")
    .select("can_manage")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  return {
    supabase,
    authorized: !memberError && membership?.can_manage === true,
  };
}

function parseDetails(
  form: FormData,
): { data: ContractDetails; error?: never } | { data?: never; error: string } {
  const allowedKeys = new Set([
    "lang",
    "project_id",
    "contract_id",
    "total_amount",
    "starts_on",
    "due_on",
    "scope_of_work",
    "included_services",
    "excluded_services",
    "payment_terms",
    "additional_terms",
    "jurisdiction_code",
    "document_language",
    "revision_rounds",
    "warranty_days",
  ]);

  for (const key of form.keys()) {
    if (!allowedKeys.has(key)) {
      return {
        error: `Unexpected contract field: ${key}.`,
      };
    }
  }

  const amountString = read(form, "total_amount");

  if (!/^\d+$/.test(amountString)) {
    return { error: "Invalid contract amount." };
  }

  const amount = Number(amountString);

  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 999999999999) {
    return {
      error: "Contract amount must be a positive whole number.",
    };
  }

  const jurisdiction = read(form, "jurisdiction_code");

  if (jurisdiction !== "CO" && jurisdiction !== "CA-AB") {
    return {
      error: "Select a supported contract jurisdiction.",
    };
  }

  const language = read(form, "document_language");

  if (language !== "es" && language !== "en") {
    return {
      error: "Select a document language.",
    };
  }

  const startsOn = read(form, "starts_on");
  const dueOn = read(form, "due_on");

  if ((startsOn && !validDate(startsOn)) || (dueOn && !validDate(dueOn))) {
    return {
      error: "Invalid project dates.",
    };
  }

  if (startsOn && dueOn && dueOn < startsOn) {
    return {
      error: "Due date must not precede start date.",
    };
  }

  const revisionsText = read(form, "revision_rounds");

  const warrantyText = read(form, "warranty_days");

  const revisions = revisionsText === "" ? 2 : Number(revisionsText);

  const warranty = warrantyText === "" ? 30 : Number(warrantyText);

  if (!Number.isInteger(revisions) || revisions < 0 || revisions > 100) {
    return {
      error: "Revision rounds must be between 0 and 100.",
    };
  }

  if (!Number.isInteger(warranty) || warranty < 0 || warranty > 3650) {
    return {
      error: "Warranty days must be between 0 and 3650.",
    };
  }

  const fields = [
    "scope_of_work",
    "included_services",
    "excluded_services",
    "payment_terms",
    "additional_terms",
  ] as const;

  for (const field of fields) {
    const value = read(form, field);

    if (value.length > 20000) {
      return {
        error: `${field} is too long.`,
      };
    }

    if (
      /[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(
        value,
      )
    ) {
      return {
        error: `${field} contains unsupported characters.`,
      };
    }
  }

  if (!read(form, "scope_of_work")) {
    return {
      error: "Project scope is required.",
    };
  }

  if (!read(form, "payment_terms")) {
    return {
      error: "Payment terms are required.",
    };
  }

  const forbiddenIdentityKeys = [
    "provider_diego_name",
    "provider_diego_document_type",
    "provider_diego_document_number",
    "provider_diego_address",
    "provider_diego_email",
    "provider_sara_name",
    "provider_sara_document_type",
    "provider_sara_document_number",
    "provider_sara_address",
    "provider_sara_email",
    "client_legal_name",
    "client_entity_type",
    "client_document_type",
    "client_document_number",
    "client_address",
    "client_email",
    "client_representative_name",
    "client_representative_capacity",
  ];

  if (forbiddenIdentityKeys.some((key) => form.has(key))) {
    return {
      error: "Legal identity fields cannot be edited from a contract.",
    };
  }

  return {
    data: {
      total_amount: amount,
      starts_on: nullable(startsOn),
      due_on: nullable(dueOn),
      scope_of_work: nullable(read(form, "scope_of_work")),
      included_services: nullable(read(form, "included_services")),
      excluded_services: nullable(read(form, "excluded_services")),
      payment_terms: nullable(read(form, "payment_terms")),
      additional_terms: nullable(read(form, "additional_terms")),
      jurisdiction_code: jurisdiction,
      document_language: language,
      revision_rounds: revisions,
      warranty_days: warranty,
    },
  };
}

function refresh(lang: string, projectId: string) {
  revalidatePath(`/${lang}/portal/projects/${projectId}`);
}

export async function createContract(form: FormData): Promise<ActionResult> {
  const base = parseBase(form);

  if (!base) {
    return fail("Invalid project or language.");
  }

  const { supabase, authorized } = await getManager(base.projectId);

  if (!authorized) {
    return fail("You cannot manage this project.");
  }

  const parsed = parseDetails(form);

  if (!parsed.data) {
    return fail(parsed.error ?? "Invalid contract details.");
  }

  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("currency, country")
    .eq("id", base.projectId)
    .maybeSingle();

  if (projectError || !project) {
    return fail("Project not found.");
  }

  const expectedCurrency =
    parsed.data.jurisdiction_code === "CO" ? "COP" : "CAD";

  if (project.currency !== expectedCurrency) {
    return fail(
      `Project currency must be ${expectedCurrency} for this contract template.`,
    );
  }

  const { data: latest, error: latestError } = await supabase
    .from("contracts")
    .select("version")
    .eq("project_id", base.projectId)
    .order("version", {
      ascending: false,
    })
    .limit(1);

  if (latestError) {
    return fail(latestError.message);
  }

  const version = (latest?.[0]?.version ?? 0) + 1;

  const { error } = await supabase.from("contracts").insert({
    project_id: base.projectId,
    version,
    status: "draft",
    signed_on: null,
    ...parsed.data,
  });

  if (error) {
    return fail(error.message);
  }

  refresh(base.lang, base.projectId);

  return { ok: true };
}

export async function updateContract(form: FormData): Promise<ActionResult> {
  const base = parseBase(form);

  if (!base) {
    return fail("Invalid project or language.");
  }

  const contractId = read(form, "contract_id");

  if (!UUID.test(contractId)) {
    return fail("Invalid contract.");
  }

  const { supabase, authorized } = await getManager(base.projectId);

  if (!authorized) {
    return fail("You cannot manage this project.");
  }

  const parsed = parseDetails(form);

  if (!parsed.data) {
    return fail(parsed.error ?? "Invalid contract details.");
  }

  const { data: project } = await supabase
    .from("projects")
    .select("currency")
    .eq("id", base.projectId)
    .maybeSingle();

  if (
    project?.currency !==
    (parsed.data.jurisdiction_code === "CO" ? "COP" : "CAD")
  ) {
    return fail("Contract jurisdiction and project currency do not match.");
  }

  const { data, error } = await supabase
    .from("contracts")
    .update(parsed.data)
    .eq("id", contractId)
    .eq("project_id", base.projectId)
    .eq("status", "draft")
    .select("id");

  if (error) {
    return fail(error.message);
  }

  if (!data?.length) {
    return fail("Only draft contracts can be edited.");
  }

  refresh(base.lang, base.projectId);

  return { ok: true };
}

/**
 * Disabled until reviewed templates,
 * generated documents, and signing
 * flow exist.
 */
export async function changeContractStatus(
  _form: FormData,
): Promise<ActionResult> {
  return fail("Contract delivery and electronic signing are not enabled yet.");
}

/**
 * Creates the workflow record for
 * a draft contract.
 *
 * The database verifies:
 * - Creator ownership.
 * - Project permissions.
 * - Contract draft status.
 * - Diego/Sara provider identity.
 * - Workflow uniqueness.
 */
export async function startContractWorkflow(
  form: FormData,
): Promise<ActionResult> {
  const base = parseBase(form);

  if (!base) {
    return fail("Invalid project or language.");
  }

  const contractId = read(form, "contract_id");

  if (!UUID.test(contractId)) {
    return fail("Invalid contract.");
  }

  const { supabase, authorized } = await getManager(base.projectId);

  if (!authorized) {
    return fail("You cannot manage this project.");
  }

  const { data: contract, error: contractError } = await supabase
    .from("contracts")
    .select("id, project_id, status")
    .eq("id", contractId)
    .eq("project_id", base.projectId)
    .maybeSingle();

  if (contractError || !contract) {
    return fail("Contract not found.");
  }

  if (contract.status !== "draft") {
    return fail("Only draft contracts can start a workflow.");
  }

  const { error } = await supabase.rpc("ds_start_contract_workflow", {
    p_contract_id: contractId,
  });

  if (error) {
    console.error("Failed to start contract workflow:", {
      code: error.code,
      message: error.message,
    });

    return fail(
      "Could not start the contract workflow. " +
        "Verify that you created this contract " +
        "and that a workflow does not already exist.",
    );
  }

  refresh(base.lang, base.projectId);

  return { ok: true };
}

/**
 * Freezes contractual terms and
 * advances the workflow to the
 * first provider's signing stage.
 *
 * PostgreSQL performs authorization,
 * snapshot storage, hashing and the
 * workflow transition atomically.
 *
 * This action does not record
 * an electronic signature.
 */
export async function freezeContractTerms(
  form: FormData,
): Promise<ActionResult> {
  const base = parseBase(form);

  if (!base) {
    return fail("Invalid project or language.");
  }

  const contractId = read(form, "contract_id");

  if (!UUID.test(contractId)) {
    return fail("Invalid contract.");
  }

  const { supabase, authorized } = await getManager(base.projectId);

  if (!authorized) {
    return fail("You cannot manage this project.");
  }

  const { data: contract, error: contractError } = await supabase
    .from("contracts")
    .select("id, project_id, status")
    .eq("id", contractId)
    .eq("project_id", base.projectId)
    .maybeSingle();

  if (contractError || !contract) {
    return fail("Contract not found.");
  }

  if (contract.status !== "draft") {
    return fail("Only draft contracts can be frozen.");
  }

  const { error } = await supabase.rpc("ds_freeze_contract_terms", {
    p_contract_id: contractId,
  });

  if (error) {
    console.error("Failed to freeze contract terms:", {
      code: error.code,
      message: error.message,
    });

    return fail(error.message);
  }

  refresh(base.lang, base.projectId);

  return { ok: true };
}

/**
 * Registers the authenticated signer's consent through the protected
 * PostgreSQL workflow. Do not expose a signing control until the frozen
 * terms and signer identity can be reviewed in the UI.
 */
export async function signContract(form: FormData): Promise<ActionResult> {
  const base = parseBase(form);

  if (!base) {
    return fail("Invalid project or language.");
  }

  const contractId = read(form, "contract_id");

  if (!UUID.test(contractId)) {
    return fail("Invalid contract.");
  }

  if (read(form, "consent") !== "true") {
    return fail("Explicit signing consent is required.");
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return fail("Authentication required.");
  }

  const { data: contract, error: contractError } = await supabase
    .from("contracts")
    .select("id")
    .eq("id", contractId)
    .eq("project_id", base.projectId)
    .maybeSingle();

  if (contractError || !contract) {
    return fail("Contract not found.");
  }

  // The database verifies signer authorization, signature order,
  // legal identity, terms integrity, and duplicate prevention.
  const { error } = await supabase.rpc("ds_sign_contract", {
    p_contract_id: contractId,
    p_consent: true,
  });

  if (error) {
    console.error("Contract signing failed:", {
      code: error.code,
      message: error.message,
    });
    return fail(error.message);
  }

  refresh(base.lang, base.projectId);
  return { ok: true };
}
