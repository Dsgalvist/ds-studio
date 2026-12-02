"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createContract, updateContract } from "@/backend/contracts/actions";
import ContractDocumentPreview from "./ContractDocumentPreview";

type Contract = {
  id: string; version: number; status: string; total_amount: number; signed_on: string | null;
  starts_on?: string | null; due_on?: string | null; scope_of_work?: string | null;
  included_services?: string | null; excluded_services?: string | null;
  payment_terms?: string | null; additional_terms?: string | null;
  jurisdiction_code?: string | null; document_language?: string | null;
  revision_rounds?: number | null; warranty_days?: number | null;
  provider_diego_name?: string | null;
  provider_diego_document_type?: string | null;
  provider_diego_document_number?: string | null;
  provider_diego_address?: string | null;
  provider_diego_email?: string | null;
  provider_sara_name?: string | null;
  provider_sara_document_type?: string | null;
  provider_sara_document_number?: string | null;
  provider_sara_address?: string | null;
  provider_sara_email?: string | null;
  client_legal_name?: string | null;
  client_entity_type?: string | null;
  client_document_type?: string | null;
  client_document_number?: string | null;
  client_address?: string | null;
  client_email?: string | null;
  client_representative_name?: string | null;
  client_representative_capacity?: string | null;

};
type Props = { lang: string; projectId: string; currency: string; contracts: Contract[]; canManage: boolean };
type Draft = {
  jurisdiction_code: "CO" | "CA-AB"; document_language: "es" | "en";
  total_amount: string; starts_on: string; due_on: string; scope_of_work: string;
  included_services: string; excluded_services: string; payment_terms: string;
  additional_terms: string; revision_rounds: string; warranty_days: string;

};
const fieldStyle = "w-full rounded-2xl border border-white/10 bg-[#0c1522] px-4 py-3.5 text-sm text-white shadow-inner shadow-black/10 outline-none transition placeholder:text-white/25 focus:border-violet-400/70 focus:ring-2 focus:ring-violet-500/15 disabled:cursor-not-allowed";
const labelStyle = "mb-2 flex items-center gap-2 text-sm font-medium text-white/85";
const emptyDraft = (currency: string, lang: string): Draft => ({
  jurisdiction_code: currency === "COP" ? "CO" : "CA-AB", document_language: lang === "es" ? "es" : "en",
  total_amount: "", starts_on: "", due_on: "", scope_of_work: "", included_services: "",
  excluded_services: "", payment_terms: "", additional_terms: "", revision_rounds: "2", warranty_days: "30",

});
const fromContract = (c: Contract, currency: string, lang: string): Draft => ({
  ...emptyDraft(currency, lang), jurisdiction_code: c.jurisdiction_code === "CO" ? "CO" : c.jurisdiction_code === "CA-AB" ? "CA-AB" : currency === "COP" ? "CO" : "CA-AB",
  document_language: c.document_language === "en" ? "en" : c.document_language === "es" ? "es" : lang === "es" ? "es" : "en",
  total_amount: String(c.total_amount), starts_on: c.starts_on ?? "", due_on: c.due_on ?? "",
  scope_of_work: c.scope_of_work ?? "", included_services: c.included_services ?? "",
  excluded_services: c.excluded_services ?? "", payment_terms: c.payment_terms ?? "",
  additional_terms: c.additional_terms ?? "", revision_rounds: String(c.revision_rounds ?? 2), warranty_days: String(c.warranty_days ?? 30),

});

export default function ContractManager({ lang, projectId, currency, contracts, canManage }: Props) {
  const es = lang === "es";
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState<Contract | "new" | null>(null);
  const [preview, setPreview] = useState<Contract | null>(null);
  const [pdfError, setPdfError] = useState("");
  const [pdfLoadingId, setPdfLoadingId] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(currency, lang));
  const [error, setError] = useState("");
  const filtered = useMemo(() => contracts.filter(c => filter === "all" || c.status === filter), [contracts, filter]);
  const increments = draft.jurisdiction_code === "CO"
    ? [1000, 2000, 5000, 10000, 20000, 50000, 100000, 1000000]
    : [5, 10, 20, 50, 100, 1000];
  const baseStep = draft.jurisdiction_code === "CO" ? 100000 : 50;
  const parsedAmount = Number(draft.total_amount);
  const amountValid = /^\d+$/.test(draft.total_amount) && Number.isSafeInteger(parsedAmount) && parsedAmount > 0 && parsedAmount <= 999999999999;
  const amountCurrency = draft.jurisdiction_code === "CO" ? "COP" : "CAD";
  const adjustAmount = (increment: number) => {
    const current = Number(draft.total_amount);
    const safe = /^\d+$/.test(draft.total_amount) && Number.isSafeInteger(current) && current >= 0 ? current : 0;
    const next = Math.max(0, safe + increment);
    if (!Number.isSafeInteger(next) || next < 0 || next > 999999999999) {
      setError(es ? "El monto supera el límite permitido." : "Amount exceeds the allowed limit.");
      return;
    }
    set("total_amount", String(next));
    setError("");
  };
  const openServerPdf = async (contractId: string) => {
    setPdfError("");
    setPdfLoadingId(contractId);
    // Open immediately in the click handler so popup blockers do not block it.
    const pdfWindow = window.open("", "_blank");
    if (!pdfWindow) {
      setPdfError(es ? "Permite las ventanas emergentes para abrir el PDF." : "Allow pop-ups to open the PDF.");
      setPdfLoadingId(null);
      return;
    }
    try {
      const response = await fetch(`/api/portal/contracts/${encodeURIComponent(contractId)}/preview`, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        const data: unknown = await response.json().catch(() => null);
        const message = data && typeof data === "object" && "error" in data
          ? String((data as { error: unknown }).error)
          : `HTTP ${response.status}`;
        throw new Error(message);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      pdfWindow.location.href = url;
      // Keep the object URL alive while the new tab loads and displays the PDF.
      window.setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (err) {
      pdfWindow.close();
      setPdfError(err instanceof Error ? err.message : (es ? "No se pudo generar el PDF." : "Could not generate the PDF."));
    } finally {
      setPdfLoadingId(null);
    }
  };
  const nextVersion = Math.max(0, ...contracts.map(c => c.version)) + 1;
  const statusLabel: Record<string, string> = es
    ? { draft: "Borrador", sent: "Enviado", signed: "Firmado", cancelled: "Cancelado" }
    : { draft: "Draft", sent: "Sent", signed: "Signed", cancelled: "Cancelled" };
  const set = (key: keyof Draft, value: string) => setDraft(prev => ({ ...prev, [key]: value }));
  const money = (value: number) => new Intl.NumberFormat(es ? "es-CO" : "en-CA", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
  const openNew = () => { setDraft(emptyDraft(currency, lang)); setStep(0); setError(""); setEditing("new"); };
  const openExisting = (contract: Contract) => { setDraft(fromContract(contract, currency, lang)); setStep(0); setError(""); setEditing(contract); };
  const invalidText = (value: string) => /[<>\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(value);
  const textKeys: (keyof Draft)[] = ["scope_of_work", "included_services", "excluded_services", "payment_terms", "additional_terms"];
  const validateStep = (current: number): string | null => {
    if (textKeys.some(key => invalidText(draft[key])))
      return es ? "Los textos no pueden contener <, > ni caracteres de control." : "Text cannot contain <, > or control characters.";

    if (current === 0 && ((draft.jurisdiction_code === "CO" ? "COP" : "CAD") !== currency)) return es ? "La jurisdicción y moneda del proyecto no coinciden." : "Jurisdiction and project currency do not match.";
    if (current === 1) {
      if (!draft.scope_of_work.trim()) return es ? "Describe el alcance del proyecto." : "Describe the project scope.";
      if (draft.starts_on && draft.due_on && draft.due_on < draft.starts_on) return es ? "La fecha de entrega no puede ser anterior al inicio." : "Due date cannot precede start date.";
    }
    if (current === 2) {
      if (!amountValid) return es ? "Introduce un precio entero mayor que cero." : "Enter a positive whole-number price.";
      if (!draft.payment_terms.trim()) return es ? "Indica las condiciones de pago." : "Payment terms are required.";
    }
    if (current === 3) {
      const r = Number(draft.revision_rounds), w = Number(draft.warranty_days);
      if (!/^\d+$/.test(draft.revision_rounds) || !Number.isInteger(r) || r > 100) return es ? "Revisiones: entre 0 y 100." : "Revisions: 0–100.";
      if (!/^\d+$/.test(draft.warranty_days) || !Number.isInteger(w) || w > 3650) return es ? "Garantía: entre 0 y 3650 días." : "Warranty: 0–3650 days.";
    }
    return null;
  };
  const next = () => { const err = validateStep(step); if (err) { setError(err); return; } setError(""); setStep(s => Math.min(4, s + 1)); };
  const save = () => {
    for (let i = 0; i < 4; i++) { const err = validateStep(i); if (err) { setStep(i); setError(err); return; } }
    const form = new FormData();
    form.set("lang", lang); form.set("project_id", projectId);
    for (const [key, value] of Object.entries(draft)) form.set(key, value);
    if (editing !== "new" && editing) form.set("contract_id", editing.id);
    setError("");
    startTransition(async () => {
      try {
        const result = editing === "new" ? await createContract(form) : await updateContract(form);
        if (!result.ok) { setError(result.error ?? "Unable to save contract."); return; }
        setEditing(null); router.refresh();
      } catch { setError(es ? "No se pudo guardar el contrato." : "Unable to save contract."); }
    });
  };
  const requirement = (required: boolean) => <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${required ? "border-violet-400/25 bg-violet-400/10 text-violet-200" : "border-white/10 bg-white/5 text-white/40"}`}>{required ? (es ? "Obligatorio" : "Required") : (es ? "Opcional" : "Optional")}</span>;
  const input = (key: keyof Draft, title: string, type = "text", placeholder = "", required = false) => (
    <label className="block"><span className={labelStyle}>{title} {requirement(required)}</span><input className={fieldStyle} type={type} value={draft[key]} placeholder={placeholder} min={type === "number" ? "0" : undefined} step={type === "number" ? "1" : undefined} required={required} onChange={e => set(key, e.target.value)} /></label>
  );
  const textarea = (key: keyof Draft, title: string, placeholder = "", required = false) => (
    <label className="block"><span className={labelStyle}>{title} {requirement(required)}</span><textarea className={`${fieldStyle} min-h-32 resize-y leading-relaxed`} maxLength={20000} value={draft[key]} placeholder={placeholder} required={required} onChange={e => set(key, e.target.value)} /></label>
  );
  // Legal data is deliberately never editable or submitted from the contract builder.
  // Each authenticated person manages their own record under /portal/legal-profile.
  const identityContent = (
    <div className="space-y-4">
      <p className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm leading-relaxed text-amber-100/80">
        {es
          ? "Por seguridad, cada participante debe completar y confirmar sus propios datos legales desde su cuenta. Este formulario no puede modificarlos. La emisión y las firmas permanecen deshabilitadas."
          : "For security, every participant must complete and confirm their own legal information from their account. This form cannot edit it. Issuance and signing remain disabled."}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { name: "Diego Galvis", description: es ? "Prestador" : "Provider" },
          { name: "Sara Acosta", description: es ? "Prestadora" : "Provider" },
          { name: es ? "Cliente" : "Client", description: es ? "Cuenta autorizada del proyecto" : "Authorized project account" },
        ].map((person) => (
          <div key={person.name} className="rounded-2xl border border-violet-400/15 bg-[#141d30] p-4">
            <p className="font-semibold text-white">{person.name}</p>
            <p className="mt-1 text-xs text-white/50">{person.description}</p>
            <p className="mt-3 text-xs text-amber-200/80">
              {es ? "Identidad gestionada por su titular" : "Identity managed by account owner"}
            </p>
          </div>
        ))}
      </div>
      <a href={`/${lang}/portal/legal-profile`}
        className="inline-flex rounded-xl border border-violet-400/30 bg-violet-500/10 px-4 py-2.5 text-sm font-medium text-violet-200 hover:bg-violet-500/20">
        {es ? "Editar mis propios datos legales ↗" : "Edit my own legal information ↗"}
      </a>
      <p className="text-xs text-white/45">
        {es
          ? "La selección verificable de prestadores y firmantes se habilitará al vincular las cuentas a cada contrato. No se presume participación por el nombre."
          : "Verified provider and signer selection will be enabled after linking accounts to each contract. Names alone do not establish participation."}
      </p>
    </div>
  );
  const titles = es ? ["Partes", "Alcance", "Presupuesto", "Condiciones", "Revisión"] : ["Parties", "Scope", "Budget", "Terms", "Review"];
  const descriptions = es ? ["Identificación y jurisdicción", "Qué construiremos y cuándo", "Inversión y calendario de pagos", "Garantía, revisiones y acuerdos", "Confirma los detalles del borrador"] : ["Identities and jurisdiction", "What we build and when", "Investment and payment schedule", "Warranty, revisions and terms", "Confirm the draft details"];
  const icons = ["01", "02", "03", "04", "05"];
  return (
    <section className="min-w-0 rounded-[28px] border border-white/10 bg-gradient-to-br from-[#121a2a] via-[#0c1422] to-[#0b101b] p-5 text-white shadow-2xl shadow-black/20 sm:p-7">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl font-semibold">{es ? "Contratos" : "Contracts"}</h2><p className="mt-1 text-sm text-white/45">{es ? "Borradores, versiones y acuerdos del proyecto" : "Drafts, versions and project agreements"}</p></div>{canManage && <button onClick={openNew} className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#101820]">+ {es ? "Nuevo contrato" : "New contract"}</button>}</div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-white/10 bg-white/[0.04] p-4"><p className="text-sm text-white/50">{es ? "Versiones" : "Versions"}</p><p className="mt-2 text-2xl font-semibold">{contracts.length}</p></div><div className="rounded-xl border border-white/10 bg-white/[0.04] p-4"><p className="text-sm text-white/50">{es ? "Contrato firmado" : "Signed contract"}</p><p className="mt-2 text-2xl font-semibold">{contracts.find(c => c.status === "signed") ? money(Number(contracts.find(c => c.status === "signed")?.total_amount)) : "—"}</p></div></div>
      <div className="mb-4 flex flex-wrap gap-2">{["all", "draft", "sent", "signed", "cancelled"].map(s => <button key={s} onClick={() => setFilter(s)} className={`rounded-full border px-3 py-1.5 text-xs ${filter === s ? "border-violet-400/50 bg-violet-500/15 text-violet-200" : "border-white/10 text-white/60"}`}>{s === "all" ? (es ? "Todos" : "All") : statusLabel[s]}</button>)}</div>
      <div className="space-y-3">{filtered.length === 0 && <p className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-white/50">{es ? "No hay contratos en esta categoría." : "No contracts in this category."}</p>}{filtered.map(c => <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#141c26] p-5 transition hover:border-violet-400/30"><div><p className="font-semibold">{es ? "Contrato" : "Contract"} V{c.version}</p><p className="mt-1 text-sm text-white/50">{money(Number(c.total_amount))}</p><p className="mt-1 text-xs text-white/40">{statusLabel[c.status] ?? c.status}</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setPreview(c)} className="rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/20">{es ? "Vista previa / PDF / Word" : "Preview / PDF / Word"}</button>{canManage && c.status === "draft" && <button type="button" disabled={pdfLoadingId === c.id} onClick={() => void openServerPdf(c.id)} className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50">{pdfLoadingId === c.id ? (es ? "Generando…" : "Generating…") : (es ? "PDF de prueba (servidor)" : "Test PDF (server)")}</button>}<button type="button" onClick={() => openExisting(c)} className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/80 hover:bg-white/10">{c.status === "draft" && canManage ? (es ? "Editar" : "Edit") : (es ? "Ver" : "View")}</button></div></div>)}</div>
      {pdfError && <p role="alert" className="mb-4 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-200">{pdfError}</p>}
      {preview && <ContractDocumentPreview contract={preview} currency={currency} onClose={() => setPreview(null)} />}
      {editing && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"><div role="dialog" aria-modal="true" aria-label={es ? "Editor de contratos" : "Contract editor"} className="flex max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-[30px] border border-violet-400/15 bg-[#0d1523] shadow-[0_32px_110px_rgba(0,0,0,0.75)]"><div className="flex items-start justify-between border-b border-white/10 bg-gradient-to-r from-violet-500/10 via-indigo-500/5 to-transparent p-5 sm:p-7"><div><p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-300">D/S STUDIO <span className="text-white/30">/ CONTRACT BUILDER</span></p><h3 className="mt-2 text-2xl font-semibold tracking-tight">{editing === "new" ? `${es ? "Nuevo contrato" : "New contract"} V${nextVersion}` : `${es ? "Contrato" : "Contract"} V${editing.version}`}</h3></div><button onClick={() => setEditing(null)} aria-label="Close" className="text-2xl text-white/60">×</button></div>
      {(() => { const readonly = (editing !== "new" && editing.status !== "draft") || !canManage; return <><div className="overflow-y-auto p-5 sm:p-7"><div className="mb-7 grid grid-cols-5 gap-2">{titles.map((t, i) => <button key={t} type="button" onClick={() => { if (readonly || i <= step || Array.from({ length: i }, (_, j) => validateStep(j)).every(v => !v)) { setStep(i); setError(""); } }} className={`group min-w-0 rounded-2xl border px-2 py-3 text-center transition sm:px-3 ${step === i ? "border-violet-400/50 bg-violet-500/15 shadow-lg shadow-violet-950/30" : i < step ? "border-emerald-400/20 bg-emerald-500/5 hover:border-emerald-400/40" : "border-white/10 bg-white/[0.025] hover:border-white/20"}`}><span className={`mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${step === i ? "bg-violet-400 text-[#111020]" : i < step ? "bg-emerald-400/15 text-emerald-300" : "bg-white/5 text-white/40"}`}>{i < step ? "✓" : icons[i]}</span><span className={`block truncate text-[10px] font-medium sm:text-xs ${step === i ? "text-white" : "text-white/50"}`}>{t}</span></button>)}</div><div className="mb-7 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-violet-300">{es ? `Paso ${step + 1} de 5` : `Step ${step + 1} of 5`}</p><h4 className="text-2xl font-semibold tracking-tight">{titles[step]}</h4><p className="mt-1 text-sm text-white/45">{descriptions[step]}</p></div><div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/50">{es ? "Borrador privado" : "Private draft"}</div></div>
      {readonly && <p className="mb-5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-200">{es ? "Vista de solo lectura. Los contratos enviados o firmados no se pueden modificar." : "Read-only view. Sent or signed contracts cannot be modified."}</p>}
      <fieldset disabled={readonly || pending} className="space-y-6 disabled:opacity-70">
      {step === 0 && <><p className="text-sm text-white/55">{es ? "La moneda está vinculada al proyecto. La ley aplicable deberá confirmarse antes de enviar el documento." : "Currency is tied to the project. Governing law must be confirmed before delivery."}</p><label className="block"><span className={labelStyle}>{es ? "Plantilla por jurisdicción" : "Jurisdiction template"} {requirement(true)}</span><select className={fieldStyle} value={draft.jurisdiction_code} onChange={e => set("jurisdiction_code", e.target.value)}><option value="CO">Colombia · COP</option><option value="CA-AB">Alberta, Canada · CAD</option></select></label><label className="block"><span className={labelStyle}>{es ? "Idioma del documento" : "Document language"} {requirement(true)}</span><select className={fieldStyle} value={draft.document_language} onChange={e => set("document_language", e.target.value)}><option value="es">Español</option><option value="en">English</option></select></label>{identityContent}</>}
      {step === 1 && <>{textarea("scope_of_work", es ? "Alcance del proyecto" : "Project scope", es ? "Describe objetivos, módulos y entregables concretos…" : "Describe goals, modules and specific deliverables…", true)}{textarea("included_services", es ? "Servicios incluidos" : "Included services")}{textarea("excluded_services", es ? "Servicios excluidos" : "Excluded services")}<div className="grid gap-4 sm:grid-cols-2">{input("starts_on", es ? "Fecha de inicio" : "Start date", "date")}{input("due_on", es ? "Fecha de entrega" : "Due date", "date")}</div></>}
      {step === 2 && <>
        <div className="rounded-3xl border border-violet-400/20 bg-gradient-to-br from-violet-500/10 via-[#141e31] to-[#0c1522] p-5 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-white/85">{es ? "Inversión total del proyecto" : "Total project investment"} {requirement(true)}</span>
            <span className="rounded-full border border-violet-400/20 bg-violet-400/10 px-3 py-1 text-xs font-semibold text-violet-200">{amountCurrency}</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              disabled={readonly || pending}
              onClick={() => adjustAmount(-baseStep)}
              aria-label={`${es ? "Restar" : "Subtract"} ${money(baseStep)}`}
              title={`${es ? "Restar" : "Subtract"} ${money(baseStep)}`}
              className="group flex h-14 w-12 shrink-0 items-center justify-center rounded-2xl border border-rose-400/20 bg-rose-400/[0.06] text-2xl font-light text-rose-300 transition hover:border-rose-400/50 hover:bg-rose-400/15 disabled:cursor-not-allowed disabled:opacity-40 sm:w-14"
            >
              −
            </button>
            <input
              aria-label={es ? "Precio total" : "Total price"}
              type="number"
              inputMode="numeric"
              min="1"
              max="999999999999"
              step="1"
              value={draft.total_amount}
              onChange={e => set("total_amount", e.target.value)}
              className="h-14 min-w-0 flex-1 rounded-2xl border border-white/10 bg-[#090f1c] px-2 text-center text-2xl font-bold text-white outline-none focus:border-violet-400/60 sm:px-4 sm:text-3xl"
              placeholder="0"
            />
            <button
              type="button"
              disabled={readonly || pending}
              onClick={() => adjustAmount(baseStep)}
              aria-label={`${es ? "Sumar" : "Add"} ${money(baseStep)}`}
              title={`${es ? "Sumar" : "Add"} ${money(baseStep)}`}
              className="group flex h-14 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] text-2xl font-light text-emerald-300 transition hover:border-emerald-400/50 hover:bg-emerald-400/15 disabled:cursor-not-allowed disabled:opacity-40 sm:w-14"
            >
              +
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-white/45">
            {es ? "− / + ajustan" : "− / + adjust"} {money(baseStep)} {amountCurrency}
          </p>
          <p className="mt-3 text-xs text-white/50">{es ? "Escribe cualquier valor entero o pulsa una cantidad para sumarla al total." : "Enter any whole-number amount or click an amount to add it to the total."}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {increments.map(amount => (
              <button
                key={amount}
                type="button"
                disabled={readonly || pending}
                onClick={() => adjustAmount(amount)}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/65 transition hover:border-violet-400/40 hover:bg-violet-400/10 hover:text-white disabled:opacity-40"
              >
                {money(amount)}
              </button>
            ))}
          </div>
          {draft.total_amount && <p className={`mt-4 text-xs font-medium ${amountValid ? "text-emerald-300" : "text-amber-300"}`}>
            {amountValid ? (es ? "✓ Monto válido" : "✓ Valid amount") : (es ? "Introduce un monto válido" : "Enter a valid amount")}
          </p>}
        </div>
        {textarea("payment_terms", es ? "Condiciones y calendario de pagos" : "Payment terms and schedule", es ? "Ej.: 50 % al inicio y 50 % tras la aceptación" : "E.g. 50% upfront and 50% on acceptance", true)}
      </>}
      {step === 3 && <><div className="grid gap-4 sm:grid-cols-2">{input("revision_rounds", es ? "Rondas de revisión" : "Revision rounds", "number", "", true)}{input("warranty_days", es ? "Garantía (días)" : "Warranty (days)", "number", "", true)}</div>{textarea("additional_terms", es ? "Condiciones adicionales, mantenimiento y propiedad intelectual" : "Additional terms, maintenance and intellectual property")}<p className="text-xs text-white/45">{es ? "Estas condiciones no sustituyen las cláusulas legales que deben revisarse antes de firmar." : "These terms do not replace the legal clauses requiring review before signing."}</p></>}
      {step === 4 && <div className="space-y-4 text-sm">{([ [es ? "Jurisdicción" : "Jurisdiction", draft.jurisdiction_code], [es ? "Idioma" : "Language", draft.document_language], [es ? "Precio" : "Price", draft.total_amount ? money(Number(draft.total_amount)) : "—"], [es ? "Inicio" : "Start", draft.starts_on || "—"], [es ? "Entrega" : "Due", draft.due_on || "—"], [es ? "Alcance" : "Scope", draft.scope_of_work], [es ? "Incluido" : "Included", draft.included_services || "—"], [es ? "Excluido" : "Excluded", draft.excluded_services || "—"], [es ? "Pagos" : "Payments", draft.payment_terms], [es ? "Revisiones" : "Revisions", draft.revision_rounds], [es ? "Garantía" : "Warranty", `${draft.warranty_days} ${es ? "días" : "days"}`], [es ? "Condiciones adicionales" : "Additional terms", draft.additional_terms || "—"] ] as [string, string][]).map(([name, value]) => <div key={name} className="border-b border-white/10 pb-3"><p className="text-xs text-white/45">{name}</p><p className="mt-1 whitespace-pre-wrap break-words text-white/85">{value}</p></div>)}</div>}
      </fieldset>{error && <p role="alert" className="mt-5 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}</div><div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 p-5 sm:p-6"><button type="button" onClick={() => step === 0 ? setEditing(null) : (setStep(s => s - 1), setError(""))} className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-white/70">{step === 0 ? (es ? "Cerrar" : "Close") : (es ? "Anterior" : "Previous")}</button>{!readonly && (step < 4 ? <button type="button" onClick={next} className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#101820]">{es ? "Siguiente" : "Next"} →</button> : <button type="button" disabled={pending} onClick={save} className="rounded-xl bg-violet-500 px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{pending ? (es ? "Guardando…" : "Saving…") : (es ? "Guardar borrador" : "Save draft")}</button>)}</div></>; })()}</div></div>}
    </section>
  );
}
