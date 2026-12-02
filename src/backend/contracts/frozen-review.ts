import type { createClient } from "@/backend/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type FrozenReview = {
  contractId: string;
  stage: string;
  signerRole: "first_provider" | "second_provider";
  isMyTurn: boolean;
  alreadySigned: boolean;
  revision: number;
  frozenAt: string;
  termsSha256: string;
  integrityValid: boolean;
  terms: {
    version: number;
    jurisdictionCode: "CO" | "CA-AB";
    documentLanguage: "es" | "en";
    currency: "COP" | "CAD";
    totalAmount: number;
    startsOn: string | null;
    dueOn: string | null;
    scopeOfWork: string;
    includedServices: string | null;
    excludedServices: string | null;
    paymentTerms: string;
    additionalTerms: string | null;
    revisionRounds: number;
    warrantyDays: number;
  };
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isOptText = (v: unknown): v is string | null =>
  v === null || typeof v === "string";

const isOptDate = (v: unknown): v is string | null =>
  v === null || (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v));

function parseReview(
  contractId: string,
  projectId: string,
  raw: unknown,
): FrozenReview | null {
  if (!isRecord(raw) || !isRecord(raw.snapshot)) return null;
  const s = raw.snapshot;

  // The snapshot must belong to the requested contract and to this project.
  if (raw.contract_id !== contractId || s.contract_id !== contractId)
    return null;
  if (s.project_id !== projectId) return null;
  if (s.schema_version !== 1) return null;

  const {
    stage,
    signer_role: role,
    terms_sha256: hash,
    frozen_at: frozenAt,
  } = raw;
  if (typeof stage !== "string") return null;
  if (role !== "first_provider" && role !== "second_provider") return null;
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) return null;
  if (typeof frozenAt !== "string" || Number.isNaN(Date.parse(frozenAt)))
    return null;
  if (!Number.isInteger(raw.revision)) return null;

  const { jurisdiction_code: jur, document_language: lang, currency } = s;
  if (jur !== "CO" && jur !== "CA-AB") return null;
  if (lang !== "es" && lang !== "en") return null;
  if (currency !== "COP" && currency !== "CAD") return null;

  if (typeof s.total_amount !== "number" || !Number.isFinite(s.total_amount))
    return null;
  if (!Number.isInteger(s.version)) return null;
  if (
    !Number.isInteger(s.revision_rounds) ||
    !Number.isInteger(s.warranty_days)
  )
    return null;
  if (
    typeof s.scope_of_work !== "string" ||
    typeof s.payment_terms !== "string"
  )
    return null;
  if (!isOptDate(s.starts_on) || !isOptDate(s.due_on)) return null;
  if (
    !isOptText(s.included_services) ||
    !isOptText(s.excluded_services) ||
    !isOptText(s.additional_terms)
  )
    return null;

  return {
    contractId,
    stage,
    signerRole: role,
    isMyTurn: raw.is_my_turn === true,
    alreadySigned: raw.already_signed === true,
    revision: raw.revision as number,
    frozenAt,
    termsSha256: hash,
    integrityValid: raw.integrity_valid === true,
    terms: {
      version: s.version as number,
      jurisdictionCode: jur,
      documentLanguage: lang,
      currency,
      totalAmount: s.total_amount,
      startsOn: s.starts_on,
      dueOn: s.due_on,
      scopeOfWork: s.scope_of_work,
      includedServices: s.included_services,
      excludedServices: s.excluded_services,
      paymentTerms: s.payment_terms,
      additionalTerms: s.additional_terms,
      revisionRounds: s.revision_rounds as number,
      warrantyDays: s.warranty_days as number,
    },
  };
}

/**
 * Read-only. Uses the signer's own session and the restricted RPC
 * ds_get_frozen_contract_for_signing. Never reads mutable contract fields
 * and never calls signContract().
 */
export async function loadFrozenReviews(
  supabase: Supabase,
  projectId: string,
  contractIds: string[],
): Promise<{ reviews: Record<string, FrozenReview>; failed: boolean }> {
  const reviews: Record<string, FrozenReview> = {};
  let failed = false;

  await Promise.all(
    contractIds.map(async (id) => {
      const { data, error } = await supabase.rpc(
        "ds_get_frozen_contract_for_signing",
        { p_contract_id: id },
      );

      if (error) {
        console.error("Frozen contract review failed:", { code: error.code });
        failed = true;
        return;
      }
      if (data === null) return; // not a signer, or nothing frozen yet

      const review = parseReview(id, projectId, data);
      if (review) reviews[id] = review;
      else failed = true;
    }),
  );

  return { reviews, failed };
}
