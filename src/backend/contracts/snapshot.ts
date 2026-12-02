/**
 * src/backend/contracts/snapshot.ts
 *
 * Pure validation and snapshot assembly.
 *
 * This module does not:
 * - Authenticate users.
 * - Authorize contract issuance.
 * - Retrieve legal identities.
 * - Upload documents.
 * - Calculate SHA-256 hashes.
 * - Change contract or workflow status.
 */

import type { ContractRecord } from "@/backend/contracts/pdf";

type Jurisdiction = "CO" | "CA-AB";
type Language = "es" | "en";
type Currency = "COP" | "CAD";

export type ConfirmedLegalProfile = {
  legal_name: string;
  document_type: string;
  document_number: string;
  legal_address: string;
  contact_email: string;
  confirmed_at: string | null;
};

export type VerifiedClientIdentity = ConfirmedLegalProfile & {
  entity_type: "individual" | "company";
  representative_name: string | null;
  representative_capacity: string | null;
};

export type ContractTermsSnapshot = {
  schema_version: 1;
  contract_id: string;
  project_id: string;
  version: number;
  jurisdiction_code: Jurisdiction;
  document_language: Language;
  currency: Currency;
  total_amount: number;
  starts_on: string | null;
  due_on: string | null;
  scope_of_work: string;
  included_services: string | null;
  excluded_services: string | null;
  payment_terms: string;
  additional_terms: string | null;
  revision_rounds: number;
  warranty_days: number;
};

export type ContractSnapshot = ContractRecord & {
  jurisdiction_code: Jurisdiction;
  document_language: Language;

  provider_diego_name: string;
  provider_diego_document_type: string;
  provider_diego_document_number: string;
  provider_diego_address: string;
  provider_diego_email: string;

  provider_sara_name: string;
  provider_sara_document_type: string;
  provider_sara_document_number: string;
  provider_sara_address: string;
  provider_sara_email: string;

  client_legal_name: string;
  client_entity_type: "individual" | "company";
  client_document_type: string;
  client_document_number: string;
  client_address: string;
  client_email: string;
  client_representative_name: string | null;
  client_representative_capacity: string | null;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const nullableText = (value: unknown): string | null => {
  const result = text(value);
  return result || null;
};

const invalid = (value: unknown): boolean => {
  const valueText = text(value);

  return (
    !valueText ||
    /^\[?pending\]?$/i.test(valueText) ||
    /^\[?pendiente\]?$/i.test(valueText)
  );
};

function requireText(value: unknown, label: string): string {
  if (invalid(value)) {
    throw new Error(`Contract is missing ${label}.`);
  }

  return text(value);
}

function requireInteger(
  value: unknown,
  label: string,
  min: number,
  max: number,
): number {
  if (
    typeof value !== "number" &&
    !(typeof value === "string" && /^\d+$/.test(value))
  ) {
    throw new Error(`Invalid ${label}.`);
  }

  const numberValue = Number(value);

  if (
    !Number.isSafeInteger(numberValue) ||
    numberValue < min ||
    numberValue > max
  ) {
    throw new Error(`Invalid ${label}.`);
  }

  return numberValue;
}

function optionalDate(value: unknown, label: string): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value !== "string" || !DATE.test(value)) {
    throw new Error(`Invalid ${label}.`);
  }

  const date = new Date(`${value}T12:00:00Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error(`Invalid ${label}.`);
  }

  return value;
}

function validateProfile(profile: ConfirmedLegalProfile, label: string) {
  if (!profile.confirmed_at || Number.isNaN(Date.parse(profile.confirmed_at))) {
    throw new Error(`${label}: legal identity has not been confirmed.`);
  }

  for (const key of [
    "legal_name",
    "document_type",
    "document_number",
    "legal_address",
    "contact_email",
  ] as const) {
    if (invalid(profile[key])) {
      throw new Error(`${label}: missing ${key}.`);
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(profile.contact_email))) {
    throw new Error(`${label}: invalid contact email.`);
  }
}

/**
 * Builds the contractual terms that all three
 * signers must agree to.
 *
 * Call only with a contract retrieved by a trusted
 * server-side operation after authorization.
 *
 * The returned object contains no legal identities
 * or signatures.
 */
export function buildContractTermsSnapshot(args: {
  contract: ContractRecord;
  currency: Currency;
}): ContractTermsSnapshot {
  const { contract, currency } = args;

  if (!UUID.test(text(contract.id))) {
    throw new Error("Invalid contract ID.");
  }

  if (!UUID.test(text(contract.project_id))) {
    throw new Error("Invalid project ID.");
  }

  if (
    contract.jurisdiction_code !== "CO" &&
    contract.jurisdiction_code !== "CA-AB"
  ) {
    throw new Error("Unsupported jurisdiction.");
  }

  if (
    contract.document_language !== "es" &&
    contract.document_language !== "en"
  ) {
    throw new Error("Unsupported document language.");
  }

  const expectedCurrency = contract.jurisdiction_code === "CO" ? "COP" : "CAD";

  if (currency !== expectedCurrency) {
    throw new Error("Jurisdiction and currency do not match.");
  }

  const version = requireInteger(
    contract.version,
    "contract version",
    1,
    1000000,
  );

  const amount = requireInteger(
    contract.total_amount,
    "contract amount",
    1,
    999999999999,
  );

  const revisions = requireInteger(
    contract.revision_rounds,
    "revision rounds",
    0,
    100,
  );

  const warranty = requireInteger(
    contract.warranty_days,
    "warranty days",
    0,
    3650,
  );

  const startsOn = optionalDate(contract.starts_on, "start date");

  const dueOn = optionalDate(contract.due_on, "due date");

  if (startsOn && dueOn && dueOn < startsOn) {
    throw new Error("Due date must not precede start date.");
  }

  return {
    schema_version: 1,
    contract_id: text(contract.id),
    project_id: text(contract.project_id),
    version,
    jurisdiction_code: contract.jurisdiction_code as Jurisdiction,
    document_language: contract.document_language as Language,
    currency,
    total_amount: amount,
    starts_on: startsOn,
    due_on: dueOn,
    scope_of_work: requireText(contract.scope_of_work, "scope_of_work"),
    included_services: nullableText(contract.included_services),
    excluded_services: nullableText(contract.excluded_services),
    payment_terms: requireText(contract.payment_terms, "payment_terms"),
    additional_terms: nullableText(contract.additional_terms),
    revision_rounds: revisions,
    warranty_days: warranty,
  };
}

/**
 * Builds the complete contractual snapshot once
 * all legal identities have been confirmed.
 *
 * This remains separate from the immutable terms
 * snapshot used by the sequential signing workflow.
 *
 * Client input must never be passed directly as
 * one of these identities.
 */
export function buildContractSnapshot(args: {
  contract: ContractRecord;
  currency: Currency;
  diego: ConfirmedLegalProfile;
  sara: ConfirmedLegalProfile;
  client: VerifiedClientIdentity;
}): ContractSnapshot {
  const { contract, currency, diego, sara, client } = args;

  // Validate all contractual terms first.
  buildContractTermsSnapshot({
    contract,
    currency,
  });

  validateProfile(diego, "Diego");
  validateProfile(sara, "Sara");
  validateProfile(client, "Client");

  if (client.entity_type !== "individual" && client.entity_type !== "company") {
    throw new Error("Invalid client entity type.");
  }

  if (
    client.entity_type === "company" &&
    (invalid(client.representative_name) ||
      invalid(client.representative_capacity))
  ) {
    throw new Error("Company representative identity is incomplete.");
  }

  // Identity fields from the original contract
  // are always overwritten with confirmed profiles.
  return {
    ...contract,
    jurisdiction_code: contract.jurisdiction_code as Jurisdiction,
    document_language: contract.document_language as Language,

    provider_diego_name: text(diego.legal_name),
    provider_diego_document_type: text(diego.document_type),
    provider_diego_document_number: text(diego.document_number),
    provider_diego_address: text(diego.legal_address),
    provider_diego_email: text(diego.contact_email),

    provider_sara_name: text(sara.legal_name),
    provider_sara_document_type: text(sara.document_type),
    provider_sara_document_number: text(sara.document_number),
    provider_sara_address: text(sara.legal_address),
    provider_sara_email: text(sara.contact_email),

    client_legal_name: text(client.legal_name),
    client_entity_type: client.entity_type,
    client_document_type: text(client.document_type),
    client_document_number: text(client.document_number),
    client_address: text(client.legal_address),
    client_email: text(client.contact_email),

    client_representative_name:
      client.entity_type === "company"
        ? text(client.representative_name)
        : null,

    client_representative_capacity:
      client.entity_type === "company"
        ? text(client.representative_capacity)
        : null,
  };
}
