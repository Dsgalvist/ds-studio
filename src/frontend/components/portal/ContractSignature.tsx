"use client";

import { useState } from "react";
import type { FrozenReview } from "@/backend/contracts/frozen-review";

// Must match, word for word, the consent_text stored by public.ds_sign_contract.
// If that SQL text ever changes, update this constant too.
const CONSENT_TEXT_ES =
  "Acepto utilizar una firma electrónica para este contrato y manifiesto mi intención de firmar los términos congelados identificados mediante su hash SHA-256.";
const CONSENT_TEXT_EN =
  "I agree to use an electronic signature for this contract and state my intention to sign the frozen terms identified by their SHA-256 hash.";

const stageLabels: Record<string, { es: string; en: string }> = {
  awaiting_first_provider: { es: "Pendiente de primera firma", en: "Awaiting first signature" },
  awaiting_second_provider: { es: "Pendiente de segunda firma", en: "Awaiting second signature" },
  awaiting_client: { es: "Pendiente de firma del cliente", en: "Awaiting client signature" },
  signed: { es: "Contrato firmado", en: "Contract signed" },
};

const jurisdictionLabels = {
  CO: { es: "Colombia", en: "Colombia" },
  "CA-AB": { es: "Alberta, Canadá", en: "Alberta, Canada" },
} as const;

const languageLabels = { es: "Español", en: "English" } as const;

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <p className="text-[11px] text-white/40">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-white/90">{value}</p>
    </div>
  );
}

function TextBlock({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-[11px] text-white/40">{label}</p>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-white/80">
        {value ?? "—"}
      </p>
    </div>
  );
}

export default function ContractSignature({
  lang,
  reviews,
  loadError = false,
}: {
  lang: string;
  reviews: FrozenReview[];
  loadError?: boolean;
}) {
  const es = lang === "es";
  const locale = es ? "es-CO" : "en-CA";
  const [consent, setConsent] = useState<Record<string, boolean>>({});

  if (!reviews.length && !loadError) return null;

  const money = (amount: number, currency: string) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "COP" ? 0 : 2,
    }).format(amount);

  const day = (date: string | null) => {
    if (!date) return "—";
    const parsed = new Date(`${date}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return date;
    return new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(parsed);
  };

  // Manual UTC formatting on purpose: Intl time output differs between
  // Node and browsers (ICU versions, narrow no-break spaces) and breaks hydration.
  const frozenOn = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const p = (n: number) => String(n).padStart(2, "0");
    const date = es
      ? `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`
      : `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
    return `${date} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
  };

  return (
    <section className="mt-4 rounded-[24px] border border-violet-400/20 bg-[#101929] p-5 text-white sm:p-6">
      <h3 className="text-base font-semibold">
        {es ? "Revisión previa a la firma" : "Pre-signature review"}
      </h3>
      <p className="mt-2 text-xs leading-6 text-white/55">
        {es
          ? "Estos son los términos congelados, exactamente como se firmarán. Esta vista es solo de lectura."
          : "These are the frozen terms, exactly as they will be signed. This view is read-only."}
      </p>

      {loadError && (
        <p role="alert" className="mt-3 text-sm text-rose-300">
          {es
            ? "No se pudo cargar la revisión de uno o más contratos. Recarga la página."
            : "Unable to load the review for one or more contracts. Reload the page."}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {reviews.map((review) => {
          const t = review.terms;
          const id = review.contractId;
          const stage = stageLabels[review.stage];
          const canConsent =
            review.isMyTurn && review.integrityValid && !review.alreadySigned;

          const turnText = review.alreadySigned
            ? es ? "Ya firmaste este contrato" : "You already signed this contract"
            : review.isMyTurn
              ? es ? "Es tu turno de firmar" : "It's your turn to sign"
              : es ? "Aún no es tu turno" : "It's not your turn yet";

          return (
            <details
              key={id}
              open={review.isMyTurn}
              className="rounded-xl border border-white/10 bg-white/[0.03]"
            >
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-sm font-medium">
                    {es ? "Contrato" : "Contract"} V{t.version}
                  </p>
                  <p className="mt-1 text-xs text-white/50">
                    {stage ? stage[es ? "es" : "en"] : review.stage}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium ${
                    review.isMyTurn && !review.alreadySigned
                      ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                      : "border-white/15 bg-white/5 text-white/50"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {turnText}
                </span>
              </summary>

              <div className="space-y-4 border-t border-white/10 p-4">
                {!review.integrityValid && (
                  <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-200">
                    {es
                      ? "La verificación de integridad de los términos congelados falló. No se podrá firmar este contrato hasta resolverlo."
                      : "The integrity check of the frozen terms failed. This contract cannot be signed until it is resolved."}
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={es ? "Versión del contrato" : "Contract version"} value={`V${t.version} · ${es ? "revisión" : "revision"} ${review.revision}`} />
                  <Field label={es ? "Importe total" : "Total amount"} value={money(t.totalAmount, t.currency)} />
                  <Field label={es ? "Moneda" : "Currency"} value={t.currency} />
                  <Field label={es ? "Jurisdicción" : "Jurisdiction"} value={jurisdictionLabels[t.jurisdictionCode][es ? "es" : "en"]} />
                  <Field label={es ? "Idioma del documento" : "Document language"} value={languageLabels[t.documentLanguage]} />
                  <Field label={es ? "Fecha de inicio" : "Start date"} value={day(t.startsOn)} />
                  <Field label={es ? "Fecha de entrega" : "Due date"} value={day(t.dueOn)} />
                  <Field label={es ? "Rondas de revisión" : "Revision rounds"} value={String(t.revisionRounds)} />
                  <Field label={es ? "Garantía" : "Warranty"} value={`${t.warrantyDays} ${es ? "días" : "days"}`} />
                  <Field label={es ? "Congelado el" : "Frozen on"} value={frozenOn(review.frozenAt)} />
                </div>

                <TextBlock label={es ? "Alcance del proyecto" : "Project scope"} value={t.scopeOfWork} />
                <TextBlock label={es ? "Servicios incluidos" : "Included services"} value={t.includedServices} />
                <TextBlock label={es ? "Servicios excluidos" : "Excluded services"} value={t.excludedServices} />
                <TextBlock label={es ? "Condiciones y calendario de pagos" : "Payment terms and schedule"} value={t.paymentTerms} />
                <TextBlock label={es ? "Condiciones adicionales" : "Additional terms"} value={t.additionalTerms} />

                <div className="rounded-xl border border-violet-400/20 bg-violet-400/[0.05] p-4">
                  <p className="text-[11px] text-white/40">
                    {es ? "Hash SHA-256 de los términos congelados (lo que se firma)" : "SHA-256 hash of the frozen terms (what is being signed)"}
                  </p>
                  <p className="mt-2 break-all font-mono text-xs leading-5 text-violet-200">
                    {review.termsSha256}
                  </p>
                </div>

                <p className="text-xs leading-5 text-white/50">
                  {es
                    ? "Tu identidad legal se tomará de tu perfil legal confirmado en el momento de la firma. "
                    : "Your legal identity will be taken from your confirmed legal profile at the moment of signing. "}
                  <a href={`/${lang}/portal/legal-profile`} className="text-violet-300 underline">
                    {es ? "Revisar mi perfil legal" : "Review my legal profile"}
                  </a>
                </p>

                <div className="rounded-xl border border-white/10 bg-[#0c1522] p-4">
                  <label className={`flex items-start gap-3 ${canConsent ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
                    <input
                      type="checkbox"
                      checked={consent[id] === true}
                      disabled={!canConsent}
                      onChange={(e) =>
                        setConsent((prev) => ({ ...prev, [id]: e.target.checked }))
                      }
                      className="mt-1 h-4 w-4 accent-violet-500"
                    />
                    <span className="text-sm leading-6 text-white/80">
                      {es ? CONSENT_TEXT_ES : CONSENT_TEXT_EN}
                    </span>
                  </label>
                  {!es && (
                    <p className="mt-3 text-[11px] leading-5 text-white/40">
                      The text recorded with your signature is the Spanish original: “{CONSENT_TEXT_ES}”
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-white/45">
                    {es
                      ? "La firma electrónica aún no está habilitada en el portal."
                      : "Electronic signing is not enabled in the portal yet."}
                  </p>
                  {/* Intentionally disabled. signContract() is not imported anywhere in this file. */}
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="cursor-not-allowed rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white opacity-40"
                  >
                    {es ? "Firmar contrato" : "Sign contract"}
                  </button>
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
