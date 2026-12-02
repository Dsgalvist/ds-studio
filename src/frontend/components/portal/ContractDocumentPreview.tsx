"use client";

import { useState } from "react";

type Contract = {
  id: string; version: number; status: string; total_amount: number;
  jurisdiction_code?: string | null; document_language?: string | null;
  starts_on?: string | null; due_on?: string | null;
  scope_of_work?: string | null; included_services?: string | null;
  excluded_services?: string | null; payment_terms?: string | null;
  additional_terms?: string | null; revision_rounds?: number | null; warranty_days?: number | null;
  provider_diego_name?: string | null; provider_diego_document_type?: string | null;
  provider_diego_document_number?: string | null; provider_diego_address?: string | null;
  provider_diego_email?: string | null; provider_sara_name?: string | null;
  provider_sara_document_type?: string | null; provider_sara_document_number?: string | null;
  provider_sara_address?: string | null; provider_sara_email?: string | null;
  client_legal_name?: string | null; client_entity_type?: string | null;
  client_document_type?: string | null; client_document_number?: string | null;
  client_address?: string | null; client_email?: string | null;
  client_representative_name?: string | null; client_representative_capacity?: string | null;
};

type Props = { contract: Contract; currency: string; onClose: () => void };
type Section = { heading: string; body: string };
const blank = (value: string | number | null | undefined) => String(value ?? "").trim() || "[PENDING]";

export default function ContractDocumentPreview({ contract, currency, onClose }: Props) {
  const es = contract.document_language !== "en";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const t = (spanish: string, english: string) => es ? spanish : english;
  const date = (value?: string | null) => value || t("Por definir", "To be determined");
  const amount = new Intl.NumberFormat(es ? "es-CO" : "en-CA", { style: "currency", currency, maximumFractionDigits: currency === "COP" ? 0 : 2 }).format(Number(contract.total_amount));
  const isColombia = contract.jurisdiction_code === "CO";
  const party = (name?: string | null, docType?: string | null, docNo?: string | null, address?: string | null, email?: string | null) =>
    `${blank(name)} · ${blank(docType)} ${blank(docNo)} · ${blank(address)} · ${blank(email)}`;
  const clientParty = party(contract.client_legal_name, contract.client_document_type, contract.client_document_number, contract.client_address, contract.client_email)
    + (contract.client_entity_type === "company" ? ` · ${t("Representante", "Representative")}: ${blank(contract.client_representative_name)} (${blank(contract.client_representative_capacity)})` : "");
  const sections: Section[] = [
    { heading: t("1. Partes contratantes", "1. Contracting parties"), body: `${t("Prestador 1", "Provider 1")}: ${party(contract.provider_diego_name, contract.provider_diego_document_type, contract.provider_diego_document_number, contract.provider_diego_address, contract.provider_diego_email)}\n\n${t("Prestadora 2", "Provider 2")}: ${party(contract.provider_sara_name, contract.provider_sara_document_type, contract.provider_sara_document_number, contract.provider_sara_address, contract.provider_sara_email)}\n\n${t("Cliente", "Client")}: ${clientParty}\n\n${t("D/S Studio es un nombre comercial; los prestadores contratan como personas naturales, no como una sociedad constituida.", "D/S Studio is a trade name; the providers contract as individuals, not as an incorporated entity.")}` },
    { heading: t("2. Objeto y alcance", "2. Services and scope"), body: blank(contract.scope_of_work) },
    { heading: t("3. Servicios incluidos", "3. Included services"), body: blank(contract.included_services) },
    { heading: t("4. Exclusiones", "4. Exclusions"), body: blank(contract.excluded_services) },
    { heading: t("5. Plazo de ejecución", "5. Schedule"), body: `${t("Inicio", "Start")}: ${date(contract.starts_on)}\n${t("Entrega estimada", "Estimated delivery")}: ${date(contract.due_on)}\n\n${t("Los cambios de alcance o retrasos atribuibles a entregas pendientes del cliente deberán documentarse por escrito.", "Scope changes or delays caused by pending client deliverables should be documented in writing.")}` },
    { heading: t("6. Precio y pagos", "6. Price and payments"), body: `${t("Precio acordado", "Agreed price")}: ${amount} ${currency}\n\n${blank(contract.payment_terms)}\n\n${t("Los impuestos aplicables, moneda de pago, facturación y cargos de terceros deberán confirmarse expresamente antes de la firma.", "Applicable taxes, payment currency, invoicing and third-party charges must be expressly confirmed before signature.")}` },
    { heading: t("7. Revisiones y garantía", "7. Revisions and warranty"), body: `${t("Rondas de revisión previstas", "Planned revision rounds")}: ${contract.revision_rounds ?? 0}\n${t("Período de garantía propuesto", "Proposed warranty period")}: ${contract.warranty_days ?? 0} ${t("días", "days")}\n\n${t("La cobertura, las exclusiones y el inicio del período de garantía requieren definición y revisión antes de firmar.", "Coverage, exclusions and the warranty commencement date require definition and review before signing.")}` },
    { heading: t("8. Propiedad intelectual y entregables", "8. Intellectual property and deliverables"), body: t("La titularidad del código, los diseños, los materiales preexistentes, las licencias de terceros y las condiciones de transferencia deben acordarse por escrito. Este borrador no constituye una cesión automática de derechos.", "Ownership of code, designs, pre-existing materials, third-party licences and transfer conditions must be agreed in writing. This draft does not automatically assign rights.") },
    { heading: t("9. Confidencialidad y datos", "9. Confidentiality and data"), body: t("Las partes definirán el uso autorizado de la información confidencial y las responsabilidades sobre datos personales, acceso, seguridad, conservación y eliminación de información.", "The parties will define permitted uses of confidential information and responsibilities for personal data, access, security, retention and deletion.") },
    { heading: t("10. Cambios, suspensión y terminación", "10. Changes, suspension and termination"), body: t("Las solicitudes de cambio, sus costos, los plazos de aprobación, la suspensión del trabajo y las consecuencias de una terminación anticipada deben acordarse expresamente antes de firmar.", "Change requests, related fees, approval periods, work suspension and early termination consequences must be expressly agreed before signing.") },
    { heading: t("11. Legislación y solución de controversias", "11. Governing law and dispute resolution"), body: isColombia ? t("Plantilla orientativa para Colombia. La ley aplicable, el domicilio contractual y el mecanismo de resolución de controversias deben confirmarse entre las partes y revisarse jurídicamente.", "Colombia-oriented template. Governing law, contractual domicile and dispute resolution must be agreed by the parties and legally reviewed.") : t("Plantilla orientativa para Alberta, Canadá. La ley aplicable, el foro competente y la solución de controversias deben confirmarse entre las partes y revisarse jurídicamente.", "Alberta, Canada-oriented template. Governing law, forum and dispute resolution must be agreed by the parties and legally reviewed.") },
    { heading: t("12. Condiciones particulares", "12. Additional terms"), body: blank(contract.additional_terms) },
    { heading: t("13. Aceptación y firmas", "13. Acceptance and signatures"), body: `${t("Diego Galvis — Firma pendiente", "Diego Galvis — Signature pending")}\n\n${t("Sara Acosta — Firma pendiente", "Sara Acosta — Signature pending")}\n\n${t("Cliente / representante — Firma pendiente", "Client / representative — Signature pending")}` },
  ];
  const missing = [
    contract.provider_diego_name, contract.provider_diego_document_type, contract.provider_diego_document_number, contract.provider_diego_address, contract.provider_diego_email,
    contract.provider_sara_name, contract.provider_sara_document_type, contract.provider_sara_document_number, contract.provider_sara_address, contract.provider_sara_email,
    contract.client_legal_name, contract.client_document_type, contract.client_document_number, contract.client_address, contract.client_email,
    contract.scope_of_work, contract.payment_terms,
    ...(contract.client_entity_type === "company" ? [contract.client_representative_name, contract.client_representative_capacity] : []),
  ].some(v => !String(v ?? "").trim());
  const exportWord = async () => {
    setError(""); setBusy(true);
    try {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import("docx");
      const doc = new Document({ sections: [{ properties: {}, children: [
        new Paragraph({ text: "D/S STUDIO", heading: HeadingLevel.TITLE }),
        new Paragraph({ text: t("BORRADOR DE CONTRATO DE SERVICIOS", "DRAFT SERVICES AGREEMENT"), heading: HeadingLevel.HEADING_1 }),
        new Paragraph({ children: [new TextRun({ text: `V${contract.version} · ${contract.jurisdiction_code} · ${currency}`, bold: true })] }),
        new Paragraph({ text: t("DOCUMENTO PRELIMINAR — NO FIRMAR NI UTILIZAR SIN REVISIÓN JURÍDICA", "PRELIMINARY DOCUMENT — DO NOT SIGN OR USE WITHOUT LEGAL REVIEW") }),
        ...sections.flatMap(s => [new Paragraph({ text: s.heading, heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 } }), ...s.body.split("\n").map(line => new Paragraph({ text: line || " ", spacing: { after: 80 } }))]),
      ] }] });
      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `DS-Studio-Contract-V${contract.version}-DRAFT.docx`; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    } catch (e) { setError(t("No se pudo crear el Word. Verifica que instalaste el paquete docx.", "Could not generate Word. Check that the docx package is installed.")); console.error(e); }
    finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#060911]/95 p-3 text-white backdrop-blur-xl sm:p-8 print:static print:overflow-visible print:bg-white print:p-0 print:text-black">
    <style>{`@media print { @page { size: A4; margin: 17mm; } body * { visibility: hidden !important; } #ds-contract-print, #ds-contract-print * { visibility: visible !important; } #ds-contract-print { position: absolute !important; inset: 0 !important; width: 100% !important; box-shadow: none !important; border: 0 !important; padding: 0 !important; color: #111 !important; background: #fff !important; } #ds-contract-print * { color: #111 !important; background: transparent !important; } .ds-section { break-inside: avoid; } }`}</style>
    <div className="mx-auto mb-5 flex max-w-4xl flex-wrap items-center justify-between gap-3 print:hidden"><div><p className="text-xs font-semibold tracking-[0.2em] text-violet-300">D/S STUDIO / DOCUMENT PREVIEW</p><h2 className="mt-1 text-xl font-semibold">{t("Vista previa del contrato", "Contract preview")}</h2></div><div className="flex flex-wrap gap-2"><button onClick={() => window.print()} className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm">{t("Imprimir / Guardar PDF", "Print / Save PDF")}</button><button onClick={exportWord} disabled={busy} className="rounded-xl bg-violet-500 px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? "…" : t("Descargar Word", "Download Word")}</button><button onClick={onClose} className="rounded-xl border border-white/15 px-4 py-2 text-sm">{t("Cerrar", "Close")}</button></div></div>
    {missing && <p className="mx-auto mb-4 max-w-4xl rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100 print:hidden">{t("Faltan datos legales. Puedes revisar el borrador, pero no debe enviarse para firma.", "Legal details are incomplete. You may review this draft, but it must not be sent for signature.")}</p>}
    {error && <p role="alert" className="mx-auto mb-4 max-w-4xl text-rose-300 print:hidden">{error}</p>}
    <article id="ds-contract-print" className="mx-auto max-w-4xl rounded-2xl bg-white px-7 py-10 text-[#172033] shadow-2xl sm:px-14 sm:py-14"><div className="border-b-2 border-[#31245c] pb-6"><p className="text-sm font-bold tracking-[0.22em] text-[#4c367d]">D/S STUDIO</p><h1 className="mt-4 text-2xl font-bold">{t("BORRADOR DE CONTRATO DE SERVICIOS", "DRAFT SERVICES AGREEMENT")}</h1><p className="mt-3 text-sm">V{contract.version} · {contract.jurisdiction_code} · {currency}</p><p className="mt-3 text-xs font-bold text-red-700">{t("DOCUMENTO PRELIMINAR — NO FIRMAR NI UTILIZAR SIN REVISIÓN JURÍDICA", "PRELIMINARY DOCUMENT — DO NOT SIGN OR USE WITHOUT LEGAL REVIEW")}</p></div>
      {sections.map(s => <section className="ds-section mt-7" key={s.heading}><h2 className="mb-3 text-base font-bold text-[#30235b]">{s.heading}</h2><p className="whitespace-pre-wrap break-words text-sm leading-7">{s.body}</p></section>)}
      <p className="mt-10 border-t border-slate-300 pt-4 text-xs text-slate-500">{t("Documento generado para revisión. No es un documento firmado ni una opinión jurídica.", "Generated for review. Not a signed document or legal opinion.")}</p>
    </article>
  </div>;
}
