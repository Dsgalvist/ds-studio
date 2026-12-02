"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";

const keys = [
  "legal_name",
  "document_type",
  "document_number",
  "legal_address",
  "contact_email",
  "entity_type",
  "representative_name",
  "representative_capacity",
] as const;

type Key = (typeof keys)[number];

export type LegalValues = Record<Key, string>;

export type Result = {
  ok: boolean;
  message: string;
  confirmedAt?: string | null;
};

type ExistingProfile = LegalValues & {
  confirmed_at: string | null;
  updated_at: string;
};

const limits: Record<Key, number> = {
  legal_name: 200,
  document_type: 80,
  document_number: 100,
  legal_address: 500,
  contact_email: 254,
  entity_type: 20,
  representative_name: 200,
  representative_capacity: 200,
};

const forbidden =
  /[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/u;

const personName = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;

const documentCode = /^[\p{L}\p{N} .\-\/]+$/u;

const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function parse(form: FormData): {
  values?: LegalValues;
  error?: string;
} {
  const allowed = new Set<string>([...keys, "intent"]);

  // Validar los nombres de los campos.
  // No registrar valores de información personal.
  for (const [key, value] of form.entries()) {
    if (key.startsWith("$ACTION_")) {
      continue;
    }

    if (!allowed.has(key) || typeof value !== "string") {
      console.error("[LegalProfile] Campo rechazado:", {
        key,
        type: typeof value === "string" ? "string" : "non-string",
      });

      return {
        error: "Se recibió un campo no permitido.",
      };
    }
  }

  const values = {} as LegalValues;

  for (const key of keys) {
    const raw = form.get(key);

    if (typeof raw !== "string") {
      return {
        error: `Falta el campo ${key}.`,
      };
    }

    const value = raw.trim().normalize("NFC");

    if (value.length > limits[key] || forbidden.test(value)) {
      return {
        error:
          `El campo ${key} contiene caracteres no permitidos ` +
          "o es demasiado largo.",
      };
    }

    values[key] = value;
  }

  if (!["individual", "company"].includes(values.entity_type)) {
    return {
      error: "Tipo de persona inválido.",
    };
  }

  if (values.legal_name && !personName.test(values.legal_name)) {
    return {
      error: "El nombre legal contiene caracteres no permitidos.",
    };
  }

  if (
    values.representative_name &&
    !personName.test(values.representative_name)
  ) {
    return {
      error: "El nombre del representante contiene caracteres no permitidos.",
    };
  }

  if (values.document_number && !documentCode.test(values.document_number)) {
    return {
      error: "Número de documento inválido.",
    };
  }

  if (
    values.document_type &&
    !/^[\p{L}\p{M}\p{N} .()/-]+$/u.test(values.document_type)
  ) {
    return {
      error: "Tipo de documento inválido.",
    };
  }

  if (values.contact_email && !emailPattern.test(values.contact_email)) {
    return {
      error: "Correo electrónico inválido.",
    };
  }

  if (values.entity_type === "individual") {
    values.representative_name = "";
    values.representative_capacity = "";
  }

  return { values };
}

export async function submitLegalProfile(form: FormData): Promise<Result> {
  const intent = form.get("intent");

  if (intent !== "save" && intent !== "confirm") {
    return {
      ok: false,
      message: "Acción inválida.",
    };
  }

  const parsed = parse(form);

  if (!parsed.values) {
    return {
      ok: false,
      message: parsed.error ?? "Datos inválidos.",
    };
  }

  const values = parsed.values;
  const supabase = await createClient();

  // La identidad del titular se obtiene
  // exclusivamente de la sesión autenticada.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      message: "Inicia sesión para continuar.",
    };
  }

  const { data: existing, error: readError } = await supabase
    .from("legal_profiles")
    .select([...keys, "confirmed_at", "updated_at"].join(","))
    .eq("user_id", user.id)
    .maybeSingle()
    .overrideTypes<ExistingProfile | null, { merge: false }>();

  if (readError) {
    console.error("[LegalProfile] Error de lectura:", {
      code: readError.code,
      message: readError.message,
      hint: readError.hint,
    });

    return {
      ok: false,
      message: "No se pudo consultar tu identidad legal.",
    };
  }

  // =====================================
  // GUARDAR DATOS LEGALES
  // =====================================

  if (intent === "save") {
    const changed =
      !existing || keys.some((key) => (existing[key] ?? "") !== values[key]);

    if (!existing) {
      const { error } = await supabase.from("legal_profiles").insert({
        user_id: user.id,
        ...values,
        confirmed_at: null,
      });

      if (error) {
        console.error("[LegalProfile] INSERT diagnóstico:", {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        });

        return {
          ok: false,
          message:
            "No se pudo guardar el perfil legal. " +
            "Revisa los registros del servidor.",
        };
      }
    } else if (changed) {
      // Control de concurrencia:
      // actualizamos solamente la versión
      // que acabamos de consultar.
      const { data: updated, error } = await supabase
        .from("legal_profiles")
        .update({
          ...values,
          confirmed_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id)
        .eq("updated_at", existing.updated_at)
        .select("user_id")
        .maybeSingle();

      if (error || !updated) {
        // Diagnóstico temporal.
        // No registra datos legales ni UUID.
        console.error("[LegalProfile] UPDATE diagnóstico:", {
          code: error?.code ?? null,
          message: error?.message ?? null,
          details: error?.details ?? null,
          hint: error?.hint ?? null,
          returnedRow: Boolean(updated),
          hasExistingTimestamp: Boolean(existing.updated_at),
        });

        return {
          ok: false,
          message:
            "No se pudieron guardar los cambios. " +
            "Revisa el diagnóstico del servidor.",
        };
      }
    }

    revalidatePath("/", "layout");

    return {
      ok: true,
      message: "Datos guardados. Revísalos antes de confirmar.",
      confirmedAt: changed ? null : (existing?.confirmed_at ?? null),
    };
  }

  // =====================================
  // CONFIRMAR IDENTIDAD LEGAL
  // =====================================

  // Solo se puede confirmar una versión
  // previamente guardada por el titular.
  if (!existing || keys.some((key) => (existing[key] ?? "") !== values[key])) {
    return {
      ok: false,
      message:
        "Tus datos cambiaron o aún no están guardados. " +
        "Guarda y revisa nuevamente.",
    };
  }

  const required: Key[] = [
    "legal_name",
    "document_type",
    "document_number",
    "legal_address",
    "contact_email",
  ];

  if (values.entity_type === "company") {
    required.push("representative_name", "representative_capacity");
  }

  if (required.some((key) => !values[key])) {
    return {
      ok: false,
      message: "Completa los campos obligatorios antes de confirmar.",
    };
  }

  const now = new Date().toISOString();

  const { data: confirmed, error } = await supabase
    .from("legal_profiles")
    .update({
      confirmed_at: now,
      updated_at: now,
    })
    .eq("user_id", user.id)
    .eq("updated_at", existing.updated_at)
    .select("confirmed_at")
    .maybeSingle();

  if (error || !confirmed) {
    console.error("[LegalProfile] CONFIRM diagnóstico:", {
      code: error?.code ?? null,
      message: error?.message ?? null,
      details: error?.details ?? null,
      hint: error?.hint ?? null,
      returnedRow: Boolean(confirmed),
      hasExistingTimestamp: Boolean(existing.updated_at),
    });

    return {
      ok: false,
      message: "No se pudo confirmar. " + "Revisa el diagnóstico del servidor.",
    };
  }

  revalidatePath("/", "layout");

  return {
    ok: true,
    message: "Identidad legal confirmada desde tu cuenta.",
    confirmedAt: confirmed.confirmed_at,
  };
}
