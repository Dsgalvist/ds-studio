import { createHash, timingSafeEqual } from "node:crypto";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/backend/supabase/server";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SHA256 = /^[a-f0-9]{64}$/i;

const BUCKET = "ds-contract-pdfs";

function respond(message: string, status: number) {
  return Response.json(
    { error: message },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!UUID.test(id)) {
    return respond("Invalid contract ID", 400);
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return respond("Authentication required", 401);
  }

  const { data: contract, error: contractError } = await supabase
    .from("contracts")
    .select("id, project_id, status")
    .eq("id", id)
    .maybeSingle();

  if (contractError || !contract) {
    return respond("Contract not found", 404);
  }

  if (!["sent", "signed"].includes(contract.status)) {
    return respond("Contract has not been issued", 409);
  }

  const [
    { data: profile, error: profileError },
    { data: membership, error: membershipError },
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
      .select("client_id")
      .eq("id", contract.project_id)
      .maybeSingle(),
  ]);

  if (profileError || membershipError || projectError) {
    return respond("Authorization check failed", 500);
  }

  const staff = profile?.role === "admin" && membership?.can_manage === true;

  let client = false;

  if (!staff && profile?.role === "client" && project?.client_id) {
    const { data: link, error: linkError } = await supabase
      .from("client_users")
      .select("user_id")
      .eq("client_id", project.client_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (linkError) {
      return respond("Authorization check failed", 500);
    }

    client = Boolean(link);
  }

  if (!staff && !client) {
    return respond("Forbidden", 403);
  }

  const { data: versions, error: versionError } = await supabase
    .from("contract_versions")
    .select("pdf_storage_path, document_sha256, frozen_at")
    .eq("contract_id", id)
    .not("frozen_at", "is", null)
    .order("revision", { ascending: false })
    .limit(1);

  if (versionError) {
    return respond("Document lookup failed", 500);
  }

  const version = versions?.[0];

  if (
    !version?.pdf_storage_path ||
    !version.document_sha256 ||
    !SHA256.test(version.document_sha256)
  ) {
    return respond("Issued PDF unavailable", 404);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return respond("Server storage is not configured", 500);
  }

  const admin = createAdminClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: file, error: storageError } = await admin.storage
    .from(BUCKET)
    .download(version.pdf_storage_path);

  if (storageError || !file) {
    return respond("PDF file unavailable", 404);
  }

  const bytes = Buffer.from(await file.arrayBuffer());

  const actualHash = createHash("sha256").update(bytes).digest();

  const expectedHash = Buffer.from(version.document_sha256, "hex");

  if (
    expectedHash.length !== actualHash.length ||
    !timingSafeEqual(actualHash, expectedHash)
  ) {
    return respond("PDF integrity verification failed", 409);
  }

  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="DS-Contract-${id}.pdf"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
