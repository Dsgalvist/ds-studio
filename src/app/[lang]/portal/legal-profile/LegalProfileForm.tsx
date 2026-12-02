
"use client";

import { useState, useTransition } from "react";
import {
  submitLegalProfile,
  type LegalValues,
} from "./actions";

type Profile = LegalValues & {
  confirmed_at: string | null;
};

const fields: {
  key: keyof LegalValues;
  es: string;
  en: string;
  max: number;
}[] = [
  {
    key: "legal_name",
    es: "Nombre legal o razón social",
    en: "Legal name or company name",
    max: 200,
  },
  {
    key: "document_type",
    es: "Tipo de documento / registro",
    en: "ID / registration type",
    max: 80,
  },
  {
    key: "document_number",
    es: "Número de documento / registro",
    en: "ID / registration number",
    max: 100,
  },
  {
    key: "legal_address",
    es: "Dirección legal",
    en: "Legal address",
    max: 500,
  },
  {
    key: "contact_email",
    es: "Correo de contacto",
    en: "Contact email",
    max: 254,
  },
  {
    key: "representative_name",
    es: "Representante autorizado",
    en: "Authorized representative",
    max: 200,
  },
  {
    key: "representative_capacity",
    es: "Cargo / facultades para firmar",
    en: "Signing authority / position",
    max: 200,
  },
];

const control =
  "mt-2 w-full rounded-xl border border-white/15 " +
  "bg-[#0b1423] px-4 py-3 text-sm text-white " +
  "outline-none focus:border-violet-400/60";

const editableKeys: (keyof LegalValues)[] = [
  "legal_name",
  "document_type",
  "document_number",
  "legal_address",
  "contact_email",
  "entity_type",
  "representative_name",
  "representative_capacity",
];

export default function LegalProfileForm({
  profile,
  lang,
  accountEmail,
}: {
  profile: Profile;
  lang: string;
  accountEmail: string;
}) {
  const es = lang !== "en";

  // Solo almacenamos campos editables.
  // confirmed_at queda fuera de values.
  const [values, setValues] = useState<LegalValues>(
    () => ({
      legal_name: profile.legal_name,
      document_type: profile.document_type,
      document_number: profile.document_number,
      legal_address: profile.legal_address,
      contact_email: profile.contact_email,
      entity_type: profile.entity_type,
      representative_name: profile.representative_name,
      representative_capacity:
        profile.representative_capacity,
    }),
  );

  const [stage, setStage] = useState<
    "edit" | "review"
  >("edit");

  const [agreed, setAgreed] = useState(false);

  const [confirmedAt, setConfirmedAt] = useState<
    string | null
  >(profile.confirmed_at);

  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const [pending, startTransition] = useTransition();

  const t = (spanish: string, english: string) =>
    es ? spanish : english;

  const change = (
    key: keyof LegalValues,
    value: string,
  ) => {
    setValues((prev) => ({
      ...prev,
      [key]: value,
    }));

    // El estado visual queda pendiente cuando
    // se modifica un campo. El servidor invalida
    // la confirmación al guardar el cambio.
    setConfirmedAt(null);
    setAgreed(false);
    setMessage("");
  };

  const payload = (
    intent: "save" | "confirm",
  ): FormData => {
    const form = new FormData();

    // Lista explícita para impedir que campos
    // adicionales, como confirmed_at, se envíen.
    for (const key of editableKeys) {
      const value =
        values.entity_type === "individual" &&
        (key === "representative_name" ||
          key === "representative_capacity")
          ? ""
          : values[key];

      form.set(key, value);
    }

    form.set("intent", intent);

    return form;
  };

  const submit = (
    intent: "save" | "confirm",
  ) => {
    startTransition(async () => {
      try {
        const result = await submitLegalProfile(
          payload(intent),
        );

        setMessage(result.message);
        setError(!result.ok);

        if (result.ok) {
          setConfirmedAt(
            result.confirmedAt ?? null,
          );

          if (intent === "save") {
            setStage("review");
            setAgreed(false);
          } else {
            setStage("edit");
            setAgreed(false);
          }
        } else if (intent === "confirm") {
          setStage("edit");
          setAgreed(false);
        }
      } catch {
        setMessage(
          t(
            "No se pudo completar la operación.",
            "Could not complete the operation.",
          ),
        );

        setError(true);
      }
    });
  };

  const visibleFields = fields.filter(
    (field) =>
      values.entity_type === "company" ||
      ![
        "representative_name",
        "representative_capacity",
      ].includes(field.key),
  );

  return (
    <section className="mt-7 space-y-6 rounded-3xl border border-violet-400/20 bg-[#101929] p-5 text-white shadow-xl sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-violet-300">
            D/S STUDIO /{" "}
            {t(
              "IDENTIDAD LEGAL",
              "LEGAL IDENTITY",
            )}
          </p>

          <h2 className="mt-2 text-xl font-semibold">
            {t(
              "Mis datos legales",
              "My legal details",
            )}
          </h2>
        </div>

        <span
          className={
            "rounded-full border px-3 py-1 text-xs " +
            (confirmedAt
              ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
              : "border-amber-400/30 bg-amber-400/10 text-amber-200")
          }
        >
          {confirmedAt
            ? t("Confirmado", "Confirmed")
            : t(
                "Sin confirmar",
                "Unconfirmed",
              )}
        </span>
      </div>

      <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-4 text-sm text-white/75">
        <p className="font-semibold text-emerald-200">
          ✓{" "}
          {t(
            "Estás editando tu propia identidad",
            "You are editing your own identity",
          )}
        </p>

        <p className="mt-2">
          {t(
            "Sesión autenticada:",
            "Signed-in account:",
          )}{" "}
          <strong className="break-all text-white">
            {accountEmail}
          </strong>
        </p>

        <p className="mt-2 text-xs">
          {t(
            "Solo tu cuenta puede consultar y modificar este perfil. Confirmar tu identidad no significa firmar un contrato.",
            "Only your account can view and edit this profile. Confirming your identity does not sign a contract.",
          )}
        </p>
      </div>

      <div className="flex items-center gap-2 text-xs text-white/60">
        <span
          className={
            stage === "edit"
              ? "text-violet-200"
              : ""
          }
        >
          1. {t("Completar", "Complete")}
        </span>

        <span>→</span>

        <span
          className={
            stage === "review"
              ? "text-violet-200"
              : ""
          }
        >
          2. {t("Revisar", "Review")}
        </span>

        <span>→</span>

        <span>
          3. {t("Confirmar", "Confirm")}
        </span>
      </div>

      {stage === "edit" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit("save");
          }}
          className="space-y-4"
        >
          <label className="block text-sm text-white/80">
            {t(
              "Tipo de persona",
              "Entity type",
            )}

            <select
              className={control}
              value={values.entity_type}
              onChange={(e) =>
                change(
                  "entity_type",
                  e.target.value,
                )
              }
            >
              <option value="individual">
                {t(
                  "Persona natural",
                  "Individual",
                )}
              </option>

              <option value="company">
                {t(
                  "Empresa",
                  "Company",
                )}
              </option>
            </select>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            {visibleFields.map((field) => (
              <label
                key={field.key}
                className={
                  "block text-sm text-white/80 " +
                  (field.key ===
                  "legal_address"
                    ? "sm:col-span-2"
                    : "")
                }
              >
                {es
                  ? field.es
                  : field.en}

                <input
                  className={control}
                  type={
                    field.key ===
                    "contact_email"
                      ? "email"
                      : "text"
                  }
                  autoComplete="off"
                  maxLength={field.max}
                  value={values[field.key]}
                  onChange={(e) =>
                    change(
                      field.key,
                      e.target.value,
                    )
                  }
                />
              </label>
            ))}
          </div>

          <p className="text-xs text-white/45">
            {t(
              "Al cambiar datos confirmados, tendrás que revisarlos y confirmarlos de nuevo.",
              "Changing confirmed details requires a new review and confirmation.",
            )}
          </p>

          <button
            disabled={pending}
            type="submit"
            className="w-full rounded-xl bg-violet-500 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending
              ? "…"
              : t(
                  "Guardar y revisar mis datos →",
                  "Save and review my details →",
                )}
          </button>
        </form>
      ) : (
        <div className="space-y-5">
          <h3 className="text-lg font-semibold">
            {t(
              "Revisa antes de confirmar",
              "Review before confirming",
            )}
          </h3>

          <p className="text-sm text-white/60">
            {t(
              "Estos son los datos que declaras como propios. Verifica cada campo.",
              "These are the details you declare as yours. Verify every field.",
            )}
          </p>

          <dl className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/[0.03] px-4">
            <div className="py-3">
              <dt className="text-xs text-white/50">
                {t(
                  "Tipo de persona",
                  "Entity type",
                )}
              </dt>

              <dd className="mt-1 break-words text-sm">
                {values.entity_type ===
                "company"
                  ? t(
                      "Empresa",
                      "Company",
                    )
                  : t(
                      "Persona natural",
                      "Individual",
                    )}
              </dd>
            </div>

            {visibleFields.map(
              (field) => (
                <div
                  key={field.key}
                  className="py-3"
                >
                  <dt className="text-xs text-white/50">
                    {es
                      ? field.es
                      : field.en}
                  </dt>

                  <dd className="mt-1 break-words text-sm">
                    {values[field.key] ||
                      "—"}
                  </dd>
                </div>
              ),
            )}
          </dl>

          <label className="flex items-start gap-3 text-sm leading-relaxed text-white/75">
            <input
              type="checkbox"
              className="mt-1 accent-violet-400"
              checked={agreed}
              onChange={(e) =>
                setAgreed(
                  e.target.checked,
                )
              }
            />

            {t(
              "Confirmo que estos datos me pertenecen, son correctos y autorizo su uso en los contratos donde participe.",
              "I confirm these details belong to me, are accurate, and may be used in contracts in which I participate.",
            )}
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setStage("edit");
                setAgreed(false);
              }}
              className="flex-1 rounded-xl border border-white/20 px-4 py-3 text-sm"
            >
              {t(
                "Corregir",
                "Edit",
              )}
            </button>

            <button
              type="button"
              disabled={
                pending || !agreed
              }
              onClick={() =>
                submit("confirm")
              }
              className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold disabled:opacity-40"
            >
              {t(
                "Confirmar mis datos",
                "Confirm my details",
              )}
            </button>
          </div>
        </div>
      )}

      {message && (
        <p
          role="status"
          className={
            "rounded-xl border p-3 text-sm " +
            (error
              ? "border-rose-400/20 bg-rose-400/10 text-rose-200"
              : "border-emerald-400/20 bg-emerald-400/10 text-emerald-200")
          }
        >
          {message}
        </p>
      )}
    </section>
  );
}
