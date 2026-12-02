import { createClient } from "@/backend/supabase/server";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!UUID.test(id)) {
    return Response.json({ error: "Invalid contract ID" }, { status: 400 });
  }

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return Response.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data, error } = await supabase.rpc("ds_get_provider_identities", {
    p_contract_id: id,
  });

  if (error) {
    return Response.json(
      { ok: false, error: error.message },
      {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  // Never return legal document numbers or addresses
  // from a diagnostic endpoint.
  return Response.json(
    {
      ok: true,
      diegoReady: Boolean(data?.diego),
      saraReady: Boolean(data?.sara),
    },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}
