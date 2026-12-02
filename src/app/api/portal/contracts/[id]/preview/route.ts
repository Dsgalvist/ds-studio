import { createClient } from "@/backend/supabase/server";
import {
  renderContractPdf,
  type ContractRecord,
} from "@/backend/contracts/pdf";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type ProviderIdentity = {
  name: string;
  document_type: string;
  document_number: string;
  address: string;
  email: string;
};

type ProviderIdentities = {
  diego: ProviderIdentity;
  sara: ProviderIdentity;
};

const jsonError = (message: string, status: number) =>
  Response.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );

function validIdentity(value: unknown): value is ProviderIdentity {
  if (!value || typeof value !== "object") return false;

  const identity = value as Record<string, unknown>;

  return ["name", "document_type", "document_number", "address", "email"].every(
    (key) =>
      typeof identity[key] === "string" && identity[key].trim().length > 0,
  );
}

function validProviders(value: unknown): value is ProviderIdentities {
  if (!value || typeof value !== "object") return false;

  const providers = value as Record<string, unknown>;

  return validIdentity(providers.diego) && validIdentity(providers.sara);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!UUID.test(id)) {
    return jsonError("Invalid contract ID", 400);
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonError("Authentication required", 401);
  }

  const { data: contract, error: contractError } = await supabase
    .from("contracts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (contractError || !contract) {
    return jsonError("Contract not found", 404);
  }

  const [
    { data: profile, error: profileError },
    { data: member, error: memberError },
    { data: project, error: projectError },
  ] = await Promise.all([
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

  if (profileError || memberError || projectError) {
    return jsonError("Authorization check failed", 500);
  }

  if (profile?.role !== "admin" || member?.can_manage !== true) {
    return jsonError("Forbidden", 403);
  }

  if (contract.status !== "draft") {
    return jsonError("Only draft previews are available", 409);
  }

  if (!project || !["COP", "CAD"].includes(project.currency)) {
    return jsonError("Project currency unavailable", 422);
  }

  if (
    !(
      (contract.jurisdiction_code === "CO" && project.currency === "COP") ||
      (contract.jurisdiction_code === "CA-AB" && project.currency === "CAD")
    )
  ) {
    return jsonError(
      "Contract jurisdiction and project currency do not match",
      422,
    );
  }

  const { data: providers, error: providersError } = await supabase.rpc(
    "ds_get_provider_identities",
    {
      p_contract_id: id,
    },
  );

  if (providersError) {
    console.error("Provider identity lookup failed:", providersError.code);

    return jsonError("Confirmed provider identities are unavailable", 422);
  }

  if (!validProviders(providers)) {
    return jsonError("Provider identity data is incomplete", 422);
  }

  // Create a PDF-only copy. Never write these identities
  // back to the editable contracts table.
  const pdfContract: ContractRecord = {
    ...contract,

    provider_diego_name: providers.diego.name,
    provider_diego_document_type: providers.diego.document_type,
    provider_diego_document_number: providers.diego.document_number,
    provider_diego_address: providers.diego.address,
    provider_diego_email: providers.diego.email,

    provider_sara_name: providers.sara.name,
    provider_sara_document_type: providers.sara.document_type,
    provider_sara_document_number: providers.sara.document_number,
    provider_sara_address: providers.sara.address,
    provider_sara_email: providers.sara.email,

    // The client is not yet linked to a verified
    // representative. Never reuse placeholder data.
    client_legal_name: null,
    client_entity_type: null,
    client_document_type: null,
    client_document_number: null,
    client_address: null,
    client_email: null,
    client_representative_name: null,
    client_representative_capacity: null,
  };

  try {
    const pdf = await renderContractPdf(pdfContract, project.currency, "draft");

    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="DS-Contract-V${contract.version}-DRAFT.pdf"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (error) {
    console.error("Failed to render contract draft PDF", error);

    return jsonError("Could not generate PDF preview", 500);
  }
}
