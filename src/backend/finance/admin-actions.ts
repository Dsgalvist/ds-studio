"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/backend/supabase/server";

import type { FinanceActionState } from "./types";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const AMOUNT = /^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/;

export async function recordManualPayment(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  const projectId = String(formData.get("projectId") ?? "").trim();

  const lang = formData.get("lang") === "es" ? "es" : "en";

  const amount = String(formData.get("amount") ?? "").trim();

  const paidOn = String(formData.get("paidOn") ?? "").trim();

  const method = String(formData.get("method") ?? "").trim();

  const reference = String(formData.get("reference") ?? "").trim();

  const error = (es: string, en: string): FinanceActionState => ({
    error: lang === "es" ? es : en,
  });

  if (!UUID.test(projectId)) {
    return error("Proyecto inválido.", "Invalid project.");
  }

  if (!AMOUNT.test(amount) || Number(amount) <= 0) {
    return error("Importe inválido.", "Invalid amount.");
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(paidOn) ||
    Number.isNaN(Date.parse(`${paidOn}T00:00:00Z`))
  ) {
    return error("Fecha inválida.", "Invalid date.");
  }

  if (method.length < 2 || method.length > 80) {
    return error("Selecciona un medio de pago.", "Choose a payment method.");
  }

  if (reference.length > 250) {
    return error("Referencia demasiado larga.", "Reference is too long.");
  }

  const supabase = await createClient();

  const { data: auth, error: authError } = await supabase.auth.getUser();

  if (authError || !auth.user) {
    return error("Inicia sesión.", "Please sign in.");
  }

  const { error: rpcError } = await supabase.rpc("ds_record_project_payment", {
    p_project_id: projectId,
    p_amount: amount,
    p_paid_on: paidOn,
    p_method: method,
    p_reference: reference || null,
  });

  if (rpcError) {
    console.error("[Finance] Payment registration failed", {
      code: rpcError.code,
      projectId,
    });

    return error(
      "No se pudo registrar el pago. Verifica la configuración financiera.",
      "Could not record the payment. Verify the finance configuration.",
    );
  }

  revalidatePath(`/${lang}/portal/projects/${projectId}`);

  return {
    success:
      lang === "es"
        ? "Pago registrado y notificado."
        : "Payment recorded and notified.",
  };
}
