"use client";

import { useState, useTransition } from "react";
import {
  startContractWorkflow,
  freezeContractTerms,
} from "@/backend/contracts/actions";

type DraftContract = { id: string; version: number; canPrepare: boolean };
type WorkflowInfo = { stage: string; isMyTurn: boolean };
type Stage =
  | "draft"
  | "awaiting_first_provider"
  | "awaiting_second_provider"
  | "awaiting_client"
  | "signed"
  | "cancelled";

type Feedback = { ok: boolean; text: string };

export default function StartContractWorkflow({
  lang,
  projectId,
  contracts,
  workflowInfo,
  workflowLoadError = false,
}: {
  lang: string;
  projectId: string;
  contracts: DraftContract[];
  workflowInfo: Record<string, WorkflowInfo>;
  workflowLoadError?: boolean;
}) {
  const es = lang === "es";
  const [pending, startTransition] = useTransition();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [localStages, setLocalStages] = useState<Record<string, Stage>>({});
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});

  if (!contracts.length) return null;

  function formFor(id: string) {
    const form = new FormData();
    form.set("lang", lang);
    form.set("project_id", projectId);
    form.set("contract_id", id);
    return form;
  }

  function execute(id: string, action: "prepare" | "freeze") {
    if (pending || workflowLoadError) return;
    if (
      action === "freeze" &&
      !window.confirm(
        es
          ? "¿Congelar los términos de este contrato? Después no podrás modificarlos."
          : "Freeze this contract's terms? They cannot be changed afterward.",
      )
    ) return;

    setActiveId(id);
    setFeedback((prev) => ({ ...prev, [id]: { ok: true, text: "" } }));
    startTransition(async () => {
      try {
        const result = action === "prepare"
          ? await startContractWorkflow(formFor(id))
          : await freezeContractTerms(formFor(id));

        if (!result.ok) {
          setFeedback((prev) => ({
            ...prev,
            [id]: {
              ok: false,
              text: result.error ?? (es ? "No se pudo completar." : "Operation failed."),
            },
          }));
          return;
        }

        setLocalStages((prev) => ({
          ...prev,
          [id]: action === "prepare" ? "draft" : "awaiting_first_provider",
        }));
        setFeedback((prev) => ({
          ...prev,
          [id]: {
            ok: true,
            text: action === "prepare"
              ? (es ? "Flujo preparado. Ahora puedes congelar los términos." : "Workflow prepared. You can freeze the terms now.")
              : (es ? "Términos congelados. Primera firma pendiente de implementar." : "Terms frozen. First signing step is not yet implemented."),
          },
        }));
      } catch {
        setFeedback((prev) => ({
          ...prev,
          [id]: { ok: false, text: es ? "Error de conexión." : "Connection error." },
        }));
      } finally {
        setActiveId(null);
      }
    });
  }

  const stageLabels: Record<Stage, { es: string; en: string }> = {
    draft: { es: "Flujo preparado", en: "Workflow prepared" },
    awaiting_first_provider: { es: "Pendiente de primera firma", en: "Awaiting first signature" },
    awaiting_second_provider: { es: "Pendiente de segunda firma", en: "Awaiting second signature" },
    awaiting_client: { es: "Pendiente de firma del cliente", en: "Awaiting client signature" },
    signed: { es: "Contrato firmado", en: "Contract signed" },
    cancelled: { es: "Flujo cancelado", en: "Workflow cancelled" },
  };

  const awaitingStages: Stage[] = [
    "awaiting_first_provider",
    "awaiting_second_provider",
    "awaiting_client",
  ];

  return (
    <section className="mt-4 rounded-[24px] border border-violet-400/20 bg-[#101929] p-5 text-white sm:p-6">
      <h3 className="text-base font-semibold">{es ? "Proceso de firmas" : "Signing workflow"}</h3>
      <p className="mt-2 text-xs leading-6 text-white/55">
        {es
          ? "Primero firma el creador, después el otro integrante de D/S Studio y finalmente el cliente."
          : "The creator signs first, followed by the other D/S Studio provider and then the client."}
      </p>
      {workflowLoadError && (
        <p role="alert" className="mt-3 text-sm text-rose-300">
          {es ? "No se pudo consultar el estado de firmas. Recarga la página; las acciones están deshabilitadas para evitar duplicados." : "Unable to load workflow status. Reload the page; actions are disabled to prevent duplicates."}
        </p>
      )}
      <div className="mt-4 space-y-3">
        {contracts.map((contract) => {
          const info = workflowInfo[contract.id];
          const rawStage = localStages[contract.id] ?? info?.stage;
          const stage = rawStage && rawStage in stageLabels ? rawStage as Stage : null;
          const busy = pending && activeId === contract.id;
          const status = stage ? stageLabels[stage][es ? "es" : "en"] : (es ? "Sin flujo preparado" : "No workflow prepared");
          const waiting = stage !== null && awaitingStages.includes(stage);
          // Only trust is_my_turn when it refers to the stage currently displayed.
          const myTurn = waiting && info?.stage === stage && info.isMyTurn;
          return (
            <div key={contract.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{es ? "Contrato" : "Contract"} V{contract.version}</p>
                  <p className="mt-1 text-xs text-white/50">{status}</p>
                  {waiting && (
                    <span
                      className={`mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium ${
                        myTurn
                          ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300"
                          : "border-white/15 bg-white/5 text-white/50"
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {myTurn
                        ? (es ? "Es tu turno de firmar" : "It's your turn to sign")
                        : (es ? "Esperando a otro firmante" : "Waiting for another signer")}
                    </span>
                  )}
                  {myTurn && (
                    <p className="mt-2 text-[11px] text-white/45">
                      {es
                        ? "La firma aún no está habilitada en el portal."
                        : "Signing is not enabled in the portal yet."}
                    </p>
                  )}
                </div>
                {!workflowLoadError && contract.canPrepare && !stage && (
                  <button type="button" disabled={pending} onClick={() => execute(contract.id, "prepare")}
                    className="rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                    {busy ? (es ? "Preparando…" : "Preparing…") : (es ? "Preparar flujo" : "Prepare workflow")}
                  </button>
                )}
                {!workflowLoadError && contract.canPrepare && stage === "draft" && (
                  <button type="button" disabled={pending} onClick={() => execute(contract.id, "freeze")}
                    className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-[#10151c] disabled:opacity-50">
                    {busy ? (es ? "Congelando…" : "Freezing…") : (es ? "Congelar contrato" : "Freeze contract")}
                  </button>
                )}
              </div>
              {feedback[contract.id]?.text && (
                <p role={feedback[contract.id].ok ? "status" : "alert"}
                  className={`mt-3 text-xs ${feedback[contract.id].ok ? "text-emerald-300" : "text-rose-300"}`}>
                  {feedback[contract.id].text}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}