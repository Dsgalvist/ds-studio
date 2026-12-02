"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/backend/supabase/server";
import { isLocale } from "@/shared/i18n/config";

export type AdditionalChargeActionState = {
  error?: string;
  success?: string;
};

type ActionFields = {
  lang: "es" | "en";
  projectId: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const AMOUNT_PATTERN = /^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/;

const MAX_AMOUNT = 9999999999999.99;

function getLanguage(formData: FormData): "es" | "en" {
  const value = String(formData.get("lang") ?? "en");

  return isLocale(value) && value === "es" ? "es" : "en";
}

function getFields(formData: FormData): ActionFields | null {
  const lang = getLanguage(formData);

  const projectId = String(formData.get("projectId") ?? "").trim();

  if (!UUID_PATTERN.test(projectId)) {
    return null;
  }

  return { lang, projectId };
}

function actionError(
  lang: "es" | "en",
  spanish: string,
  english: string,
): AdditionalChargeActionState {
  return {
    error: lang === "es" ? spanish : english,
  };
}

function actionSuccess(
  lang: "es" | "en",
  spanish: string,
  english: string,
): AdditionalChargeActionState {
  return {
    success: lang === "es" ? spanish : english,
  };
}

async function getAuthorizedClient(lang: "es" | "en") {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      supabase: null,
      error: actionError(
        lang,
        "Inicia sesión nuevamente.",
        "Please sign in again.",
      ),
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    return {
      supabase: null,
      error: actionError(
        lang,
        "No tienes permisos para administrar servicios adicionales.",
        "You do not have permission to manage additional services.",
      ),
    };
  }

  return {
    supabase,
    error: null,
  };
}

function revalidateProject(lang: "es" | "en", projectId: string) {
  revalidatePath(`/${lang}/portal/projects/${projectId}`);
}

export async function addProjectCharge(
  _previousState: AdditionalChargeActionState,
  formData: FormData,
): Promise<AdditionalChargeActionState> {
  const lang = getLanguage(formData);
  const fields = getFields(formData);

  if (!fields) {
    return actionError(lang, "Proyecto inválido.", "Invalid project.");
  }

  const { projectId } = fields;

  const description = String(formData.get("description") ?? "").trim();

  const amountInput = String(formData.get("amount") ?? "").trim();

  if (description.length < 3 || description.length > 250) {
    return actionError(
      lang,
      "La descripción debe tener entre 3 y 250 caracteres.",
      "Description must contain between 3 and 250 characters.",
    );
  }

  if (!AMOUNT_PATTERN.test(amountInput)) {
    return actionError(
      lang,
      "Introduce un importe válido con máximo dos decimales.",
      "Enter a valid amount with at most two decimal places.",
    );
  }

  const amount = Number(amountInput);

  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return actionError(
      lang,
      "El importe debe ser mayor que cero y estar dentro del rango permitido.",
      "The amount must be greater than zero and within the permitted range.",
    );
  }

  const { supabase, error: permissionError } = await getAuthorizedClient(lang);

  if (!supabase) {
    return (
      permissionError ??
      actionError(
        lang,
        "No se pudo verificar tu autorización.",
        "Could not verify your authorization.",
      )
    );
  }

  const { error } = await supabase.rpc("ds_add_project_charge", {
    p_project_id: projectId,
    p_description: description,
    p_amount: amountInput,
  });

  if (error) {
    console.error("[Finance] Failed to add additional charge", {
      projectId,
      code: error.code,
      message: error.message,
    });

    return actionError(
      lang,
      "No se pudo registrar el servicio adicional.",
      "Could not register the additional service.",
    );
  }

  revalidateProject(lang, projectId);

  return actionSuccess(
    lang,
    "Servicio adicional registrado correctamente.",
    "Additional service registered successfully.",
  );
}

export async function voidProjectCharge(
  _previousState: AdditionalChargeActionState,
  formData: FormData,
): Promise<AdditionalChargeActionState> {
  const lang = getLanguage(formData);
  const fields = getFields(formData);

  if (!fields) {
    return actionError(lang, "Proyecto inválido.", "Invalid project.");
  }

  const { projectId } = fields;

  const chargeId = String(formData.get("chargeId") ?? "").trim();

  if (!UUID_PATTERN.test(chargeId)) {
    return actionError(
      lang,
      "Servicio adicional inválido.",
      "Invalid additional service.",
    );
  }

  const { supabase, error: permissionError } = await getAuthorizedClient(lang);

  if (!supabase) {
    return (
      permissionError ??
      actionError(
        lang,
        "No se pudo verificar tu autorización.",
        "Could not verify your authorization.",
      )
    );
  }

  const { data, error } = await supabase.rpc("ds_void_project_charge", {
    p_project_id: projectId,
    p_charge_id: chargeId,
  });

  if (error || data !== true) {
    if (error) {
      console.error("[Finance] Failed to void additional charge", {
        projectId,
        chargeId,
        code: error.code,
        message: error.message,
      });
    }

    return actionError(
      lang,
      "No se pudo anular el servicio. Es posible que ya esté anulado.",
      "Could not void the service. It may already be voided.",
    );
  }

  revalidateProject(lang, projectId);

  return actionSuccess(
    lang,
    "Servicio adicional anulado. Se conserva en el historial.",
    "Additional service voided. It remains in the history.",
  );
}
