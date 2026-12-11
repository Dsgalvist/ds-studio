"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/backend/supabase/server";

import type {
  FinanceActionState,
  FinanceLanguage,
  FinanceServiceType,
} from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const AMOUNT = /^(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/;

type Operation =
  | "record_payment"
  | "update_payment"
  | "void_payment"
  | "create_service"
  | "update_service"
  | "cancel_service"
  | "restore_payment"
  | "reactivate_service";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);

  return typeof value === "string" ? value.trim() : "";
}

function translate(lang: FinanceLanguage, es: string, en: string): string {
  return lang === "es" ? es : en;
}

function assertUUID(value: string, lang: FinanceLanguage) {
  if (!UUID.test(value)) {
    throw new Error(
      translate(lang, "Identificador inválido.", "Invalid identifier."),
    );
  }
}

function parseAmount(
  value: string,
  lang: FinanceLanguage,
  allowZero = false,
): number {
  const amount = Number(value);

  if (
    !AMOUNT.test(value) ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    (!allowZero && amount === 0) ||
    amount > 9_999_999_999_999.99
  ) {
    throw new Error(translate(lang, "Importe inválido.", "Invalid amount."));
  }

  return amount;
}

function validatePaymentDate(value: string, lang: FinanceLanguage): string {
  const date = new Date(`${value}T00:00:00Z`);

  const today = new Date().toISOString().slice(0, 10);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value ||
    value > today
  ) {
    throw new Error(
      translate(
        lang,
        "Selecciona una fecha de pago válida.",
        "Select a valid payment date.",
      ),
    );
  }

  return value;
}

function validateText(
  value: string,
  maximum: number,
  lang: FinanceLanguage,
  required = false,
): string {
  if (value.length > maximum || (required && !value)) {
    throw new Error(
      translate(
        lang,
        "Revisa los campos del formulario.",
        "Check the form fields.",
      ),
    );
  }

  return value;
}

async function authorizedProject(projectId: string, lang: FinanceLanguage) {
  assertUUID(projectId, lang);

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error(translate(lang, "Inicia sesión.", "Please sign in."));
  }

  const [verification, role, membership] = await Promise.all([
    supabase.rpc("ds_is_verified_user"),

    supabase.rpc("ds_current_role"),

    supabase.rpc("ds_is_project_admin", {
      p_project_id: projectId,
    }),
  ]);

  if (
    verification.error ||
    verification.data !== true ||
    role.error ||
    role.data !== "admin" ||
    membership.error ||
    membership.data !== true
  ) {
    throw new Error(
      translate(
        lang,
        "No tienes permisos para administrar las finanzas.",
        "You do not have permission to manage project finances.",
      ),
    );
  }

  return supabase;
}

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

async function assertPaymentAccess(
  supabase: SupabaseClient,
  projectId: string,
  paymentId: string,
  lang: FinanceLanguage,
  requireActive = true,
) {
  assertUUID(paymentId, lang);

  const { data, error } = await supabase.rpc("ds_get_project_payments", {
    p_project_id: projectId,
  });

  const payment = data?.find((item) => item.payment_id === paymentId);

  if (error || !payment) {
    throw new Error(
      translate(lang, "Pago no encontrado.", "Payment not found."),
    );
  }

  if (requireActive && payment.status !== "recorded") {
    throw new Error(
      translate(
        lang,
        "El pago ya fue anulado.",
        "The payment has already been voided.",
      ),
    );
  }

  return payment;
}

async function assertServiceAccess(
  supabase: SupabaseClient,
  projectId: string,
  serviceId: string,
  lang: FinanceLanguage,
  requireActive = true,
) {
  assertUUID(serviceId, lang);

  const { data, error } = await supabase.rpc("ds_get_project_services", {
    p_project_id: projectId,
  });

  const service = data?.find((item) => item.service_id === serviceId);

  if (error || !service) {
    throw new Error(
      translate(lang, "Servicio no encontrado.", "Service not found."),
    );
  }

  if (requireActive && service.status !== "active") {
    throw new Error(
      translate(
        lang,
        "El servicio ya fue cancelado.",
        "The service has already been cancelled.",
      ),
    );
  }

  return service;
}

function refreshFinance(projectId: string) {
  for (const lang of ["es", "en"]) {
    const base = `/${lang}/portal/projects/${projectId}`;

    revalidatePath(base, "layout");

    revalidatePath(`${base}/payments`);

    revalidatePath(`/${lang}/portal/admin/dashboard`);

    revalidatePath(`/${lang}/portal/client/dashboard`);

    revalidatePath(`/${lang}/portal/dashboard`);
  }
}

function successMessage(operation: Operation, lang: FinanceLanguage): string {
  const messages: Record<Operation, [string, string]> = {
    restore_payment: [
      "Pago restaurado correctamente.",
      "Payment restored successfully.",
    ],
    reactivate_service: [
      "Servicio reactivado correctamente.",
      "Service reactivated successfully.",
    ],
    record_payment: [
      "Pago registrado correctamente.",
      "Payment recorded successfully.",
    ],

    update_payment: [
      "Pago actualizado correctamente.",
      "Payment updated successfully.",
    ],

    void_payment: [
      "Pago anulado correctamente.",
      "Payment voided successfully.",
    ],

    create_service: [
      "Servicio agregado correctamente.",
      "Service added successfully.",
    ],

    update_service: [
      "Servicio actualizado correctamente.",
      "Service updated successfully.",
    ],

    cancel_service: [
      "Servicio cancelado correctamente.",
      "Service cancelled successfully.",
    ],
  };

  return messages[operation][lang === "es" ? 0 : 1];
}

async function executeFinanceOperation(
  operation: Operation,
  formData: FormData,
): Promise<FinanceActionState> {
  const lang: FinanceLanguage = field(formData, "lang") === "es" ? "es" : "en";

  const projectId = field(formData, "projectId");

  try {
    const supabase = await authorizedProject(projectId, lang);

    let result: {
      data: string | null;
      error: {
        message: string;
        code?: string;
      } | null;
    };

    switch (operation) {
      case "restore_payment": {
        const paymentId = field(formData, "paymentId");
        await assertPaymentAccess(supabase, projectId, paymentId, lang, false);
        result = await supabase.rpc("ds_restore_payment", {
          p_payment_id: paymentId,
        });
        break;
      }
      case "reactivate_service": {
        const serviceId = field(formData, "serviceId");
        await assertServiceAccess(supabase, projectId, serviceId, lang, false);
        result = await supabase.rpc("ds_reactivate_project_service", {
          p_service_id: serviceId,
        });
        break;
      }
      // ==================================================
      // RECORD PAYMENT
      // ==================================================

      case "record_payment": {
        const amount = parseAmount(field(formData, "amount"), lang);

        const paidOn = validatePaymentDate(field(formData, "paidOn"), lang);

        const method = validateText(field(formData, "method"), 80, lang);

        const reference = validateText(field(formData, "reference"), 250, lang);

        const notes = validateText(field(formData, "notes"), 2000, lang);

        result = await supabase.rpc("ds_record_payment", {
          p_project_id: projectId,
          p_amount: amount,
          p_paid_on: paidOn,

          ...(method ? { p_method: method } : {}),

          ...(reference ? { p_reference: reference } : {}),

          ...(notes ? { p_notes: notes } : {}),
        });

        break;
      }

      // ==================================================
      // UPDATE PAYMENT
      // ==================================================

      case "update_payment": {
        const paymentId = field(formData, "paymentId");

        await assertPaymentAccess(supabase, projectId, paymentId, lang, false);

        const amount = parseAmount(field(formData, "amount"), lang);

        const paidOn = validatePaymentDate(field(formData, "paidOn"), lang);

        const method = validateText(field(formData, "method"), 80, lang);

        const reference = validateText(field(formData, "reference"), 250, lang);

        const notes = validateText(field(formData, "notes"), 2000, lang);

        result = await supabase.rpc("ds_update_payment", {
          p_payment_id: paymentId,
          p_amount: amount,
          p_paid_on: paidOn,
          p_method: method,
          p_reference: reference,
          p_notes: notes,
        });

        break;
      }

      // ==================================================
      // VOID PAYMENT
      // ==================================================

      case "void_payment": {
        const paymentId = field(formData, "paymentId");

        await assertPaymentAccess(supabase, projectId, paymentId, lang);

        result = await supabase.rpc("ds_void_payment", {
          p_payment_id: paymentId,
        });

        break;
      }

      // ==================================================
      // CREATE SERVICE
      // ==================================================

      case "create_service": {
        const name = validateText(field(formData, "name"), 150, lang, true);

        const description = validateText(
          field(formData, "description"),
          2000,
          lang,
        );

        const rawType = field(formData, "type");

        if (rawType !== "initial" && rawType !== "additional") {
          throw new Error(
            translate(
              lang,
              "Tipo de servicio inválido.",
              "Invalid service type.",
            ),
          );
        }

        const type: FinanceServiceType = rawType;

        const amount = parseAmount(
          field(formData, "amount"),
          lang,
          type === "initial",
        );

        result = await supabase.rpc("ds_create_project_service", {
          p_project_id: projectId,
          p_name: name,
          p_amount: amount,
          p_type: type,

          ...(description
            ? {
                p_description: description,
              }
            : {}),
        });

        break;
      }

      // ==================================================
      // UPDATE SERVICE
      // ==================================================

      case "update_service": {
        const serviceId = field(formData, "serviceId");

        const service = await assertServiceAccess(
          supabase,
          projectId,
          serviceId,
          lang,
          false,
        );

        const name = validateText(field(formData, "name"), 150, lang, true);

        const description = validateText(
          field(formData, "description"),
          2000,
          lang,
        );

        const amount = parseAmount(
          field(formData, "amount"),
          lang,
          service.type === "initial",
        );

        result = await supabase.rpc("ds_update_project_service", {
          p_service_id: serviceId,
          p_name: name,
          p_amount: amount,
          p_description: description,
        });

        break;
      }

      // ==================================================
      // CANCEL SERVICE
      // ==================================================

      case "cancel_service": {
        const serviceId = field(formData, "serviceId");

        await assertServiceAccess(supabase, projectId, serviceId, lang);

        result = await supabase.rpc("ds_cancel_project_service", {
          p_service_id: serviceId,
        });

        break;
      }
    }

    if (result.error || !result.data) {
      console.error("[finance:mutation]", {
        projectId,
        operation,
        code: result.error?.code,
        message: result.error?.message,
      });

      return {
        error: translate(
          lang,
          "No se pudo completar la operación financiera. Verifica los datos y el estado actual.",
          "Unable to complete the financial operation. Check the information and current status.",
        ),
      };
    }

    refreshFinance(projectId);

    return {
      success: successMessage(operation, lang),
    };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : translate(
              lang,
              "Ocurrió un error inesperado.",
              "An unexpected error occurred.",
            ),
    };
  }
}

// ============================================================
// PUBLIC SERVER ACTIONS
// ============================================================

export async function recordManualPayment(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  return executeFinanceOperation("record_payment", formData);
}

export async function updatePayment(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  return executeFinanceOperation("update_payment", formData);
}

export async function voidPayment(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  return executeFinanceOperation("void_payment", formData);
}

export async function createProjectService(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  return executeFinanceOperation("create_service", formData);
}

export async function updateProjectService(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  return executeFinanceOperation("update_service", formData);
}

export async function cancelProjectService(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  return executeFinanceOperation("cancel_service", formData);
}

export async function restorePayment(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  return executeFinanceOperation("restore_payment", formData);
}

export async function reactivateProjectService(
  _previous: FinanceActionState,
  formData: FormData,
): Promise<FinanceActionState> {
  return executeFinanceOperation("reactivate_service", formData);
}
