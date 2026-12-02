import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/backend/supabase/server";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const required = [
  "scope_of_work",
  "payment_terms",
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
  "client_document_type",
  "client_document_number",
  "client_address",
  "client_email",
];
const error = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID.test(id)) return error("Invalid contract ID", 400);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return error("Authentication required", 401);
  const { data: contract, error: readError } = await supabase
    .from("contracts")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (readError || !contract) return error("Contract unavailable", 404);
  const [{ data: profile }, { data: membership }, { data: project }] =
    await Promise.all([
      supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      supabase
        .from("project_members")
        .select("can_manage")
        .eq("project_id", contract.project_id)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("projects")
        .select("currency")
        .eq("id", contract.project_id)
        .maybeSingle(),
    ]);
  if (profile?.role !== "admin" || membership?.can_manage !== true)
    return error("Forbidden", 403);
  if (contract.status !== "draft")
    return error("Only draft contracts can be issued", 409);
  if (required.some((key) => !String(contract[key] ?? "").trim()))
    return error("Complete all legal identities, scope and payment terms", 422);
  if (
    contract.client_entity_type === "company" &&
    (!contract.client_representative_name ||
      !contract.client_representative_capacity)
  )
    return error("Company representative required", 422);
  if (
    !(
      ["CO", "CA-AB"].includes(contract.jurisdiction_code) &&
      ["es", "en"].includes(contract.document_language)
    )
  )
    return error("Invalid jurisdiction or language", 422);
  if (
    !project ||
    (contract.jurisdiction_code === "CO"
      ? project.currency !== "COP"
      : project.currency !== "CAD")
  )
    return error("Currency mismatch", 422);
  // Legal-review gate: this is a draft template and must not be issued for signing yet.
  return error(
    "Legal templates are pending counsel approval. PDF issuance is intentionally disabled; use the private draft preview endpoint when implemented.",
    423,
  );
}
