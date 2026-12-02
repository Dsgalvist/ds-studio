import PDFDocument from "pdfkit";
import type { ContractSnapshot } from "@/backend/contracts/snapshot";

export type ContractRecord = Record<string, unknown> & {
  id: string;
  version: number;
  project_id: string;
  total_amount: number;
  jurisdiction_code: string;
  document_language: string;
};

const clean = (input: unknown): string => {
  const text = String(input ?? "").trim();
  return text || "[PENDING]";
};

// Built-in Helvetica supports Spanish Latin-1 characters (á, é, í, ó, ú, ñ).
// Full Unicode support requires bundling an appropriately licensed TTF/OTF.
const safe = (input: string): string =>
  input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "-")
    .replace(/[^\u0009\u000A\u000D\u0020-\u007E\u00A0-\u00FF]/g, "?");

export type ContractPdfMode = "draft" | "final";

export async function renderContractPdf(
  contract: ContractRecord,
  currency: string,
  mode: ContractPdfMode = "draft",
): Promise<Buffer> {
  // Fail closed: the final agreement must not be generated until its legal
  // clauses, identity snapshots and issuance workflow are approved.
  if (mode === "final") {
    throw new Error(
      "Final contract PDF is disabled until legal clauses and issuance checks are approved.",
    );
  }
  if (
    contract.document_language !== "es" &&
    contract.document_language !== "en"
  ) {
    throw new Error("Unsupported contract language.");
  }
  if (
    !(
      (contract.jurisdiction_code === "CO" && currency === "COP") ||
      (contract.jurisdiction_code === "CA-AB" && currency === "CAD")
    )
  ) {
    throw new Error("Contract jurisdiction and currency do not match.");
  }
  if (
    !Number.isFinite(Number(contract.total_amount)) ||
    Number(contract.total_amount) < 0
  ) {
    throw new Error("Invalid contract amount.");
  }
  const es = contract.document_language !== "en";
  const tr = (spanish: string, english: string) => (es ? spanish : english);
  const field = (key: string) => clean(contract[key]);

  const formattedMoney = new Intl.NumberFormat(es ? "es-CO" : "en-CA", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(contract.total_amount) || 0);

  const doc = new PDFDocument({
    size: "A4",
    margins: {
      top: 50,
      right: 52,
      bottom: 65,
      left: 52,
    },
    bufferPages: true,
    info: {
      Title: `D/S Studio Contract V${contract.version} - Review copy`,
      Author: "D/S Studio",
      Subject: "Unapproved draft for review only",
    },
  });

  const chunks: Buffer[] = [];

  doc.on("data", (chunk: Buffer) => {
    chunks.push(chunk);
  });

  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const colors = {
    ink: "#20283A",
    muted: "#647086",
    violet: "#38275F",
    border: "#DCE1EA",
    red: "#A72D45",
  };

  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const contentWidth = right - left;
  const bottomLimit = doc.page.height - doc.page.margins.bottom;

  function ensureSpace(height: number) {
    if (doc.y + height > bottomLimit) {
      doc.addPage();
    }
  }

  function rule(color = colors.border) {
    const y = doc.y;

    doc
      .strokeColor(color)
      .lineWidth(0.7)
      .moveTo(left, y)
      .lineTo(right, y)
      .stroke();

    doc.y = y + 10;
  }

  function paragraph(
    text: string,
    options: {
      size?: number;
      color?: string;
      bold?: boolean;
    } = {},
  ) {
    const size = options.size ?? 9.5;

    doc
      .font(options.bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(size)
      .fillColor(options.color ?? colors.ink);

    doc.text(safe(text), left, doc.y, {
      width: contentWidth,
      lineGap: 3,
      paragraphGap: 0,
    });
  }

  function section(title: string, body: string) {
    ensureSpace(75);

    doc.moveDown(0.6);

    doc.font("Helvetica-Bold").fontSize(10.5).fillColor(colors.violet);

    doc.text(safe(title), left, doc.y, {
      width: contentWidth,
    });

    doc.moveDown(0.3);

    paragraph(body);
  }

  function detail(label: string, value: string) {
    ensureSpace(38);

    doc.font("Helvetica-Bold").fontSize(8).fillColor(colors.muted);

    doc.text(safe(label.toUpperCase()), left, doc.y, {
      width: contentWidth,
    });

    doc.moveDown(0.15);

    paragraph(value, { size: 9 });

    doc.moveDown(0.25);
  }

  function party(title: string, fields: Array<[string, string]>) {
    ensureSpace(80);

    doc.moveDown(0.35);

    doc.font("Helvetica-Bold").fontSize(10).fillColor(colors.violet);

    doc.text(safe(title), left, doc.y, {
      width: contentWidth,
    });

    doc.moveDown(0.35);

    for (const [label, value] of fields) {
      detail(label, value);
    }

    doc.moveDown(0.2);
    rule();
  }

  // HEADER

  doc.font("Helvetica-Bold").fontSize(17).fillColor(colors.violet);

  doc.text("D/S STUDIO", left, doc.y, {
    characterSpacing: 1.5,
  });

  doc.moveDown(0.25);

  doc.font("Helvetica").fontSize(8.5).fillColor(colors.muted);

  doc.text(
    tr("ESTUDIO CREATIVO Y TECNOLOGICO", "CREATIVE & TECHNOLOGY STUDIO"),
  );

  doc.moveDown(0.65);
  rule(colors.violet);

  doc.font("Helvetica-Bold").fontSize(15).fillColor(colors.ink);

  doc.text(
    safe(tr("CONTRATO DE PRESTACION DE SERVICIOS", "SERVICES AGREEMENT")),
    left,
    doc.y,
    { width: contentWidth },
  );

  doc.moveDown(0.35);

  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(colors.red);

  doc.text(
    safe(
      tr("BORRADOR PARA REVISION - NO FIRMAR", "REVIEW DRAFT - DO NOT SIGN"),
    ),
  );

  doc.moveDown(0.5);

  paragraph(
    `${tr("Version", "Version")} ${contract.version} | ${contract.jurisdiction_code} | ${currency}`,
    {
      size: 8.5,
      color: colors.muted,
    },
  );

  doc.moveDown(0.4);
  rule();

  // 1. PARTIES

  section(
    tr("1. PARTES CONTRATANTES", "1. CONTRACTING PARTIES"),
    tr(
      "D/S Studio es un nombre comercial. Diego y Sara celebran este acuerdo como personas naturales.",
      "D/S Studio is a trade name. Diego and Sara enter into this agreement as individuals.",
    ),
  );

  const providerFields = (prefix: string): Array<[string, string]> => [
    [tr("Nombre legal", "Legal name"), field(`${prefix}_name`)],
    [
      tr("Identificacion", "Identification"),
      `${field(`${prefix}_document_type`)} - ${field(`${prefix}_document_number`)}`,
    ],
    [tr("Domicilio", "Address"), field(`${prefix}_address`)],
    [tr("Correo electronico", "Email"), field(`${prefix}_email`)],
  ];

  party(
    tr("PRESTADOR 1 - DIEGO", "PROVIDER 1 - DIEGO"),
    providerFields("provider_diego"),
  );

  party(
    tr("PRESTADORA 2 - SARA", "PROVIDER 2 - SARA"),
    providerFields("provider_sara"),
  );

  const clientFields: Array<[string, string]> = [
    [
      tr("Nombre legal / razon social", "Legal / company name"),
      field("client_legal_name"),
    ],
    [
      tr("Identificacion / registro", "Identification / registration"),
      `${field("client_document_type")} - ${field("client_document_number")}`,
    ],
    [tr("Domicilio", "Address"), field("client_address")],
    [tr("Correo electronico", "Email"), field("client_email")],
  ];

  if (contract.client_entity_type === "company") {
    clientFields.push(
      [
        tr("Representante autorizado", "Authorized representative"),
        field("client_representative_name"),
      ],
      [
        tr("Cargo o facultad", "Position / authority"),
        field("client_representative_capacity"),
      ],
    );
  }

  party(tr("CLIENTE", "CLIENT"), clientFields);

  // CONTRACT CLAUSES

  section(
    tr("2. OBJETO Y ALCANCE", "2. SCOPE OF WORK"),
    field("scope_of_work"),
  );

  section(
    tr("3. SERVICIOS INCLUIDOS", "3. INCLUDED SERVICES"),
    field("included_services"),
  );

  section(tr("4. EXCLUSIONES", "4. EXCLUSIONS"), field("excluded_services"));

  section(
    tr("5. CRONOGRAMA", "5. SCHEDULE"),
    `${tr("Inicio", "Start")}: ${field("starts_on")}\n${tr("Entrega", "Delivery")}: ${field("due_on")}`,
  );

  section(
    tr("6. PRECIO Y CONDICIONES DE PAGO", "6. PRICE AND PAYMENT TERMS"),
    `${formattedMoney} ${currency}\n\n${field("payment_terms")}`,
  );

  section(
    tr("7. REVISIONES Y GARANTIA", "7. REVISIONS AND WARRANTY"),
    `${tr("Rondas de revision", "Revision rounds")}: ${field("revision_rounds")}\n${tr("Garantia (dias)", "Warranty (days)")}: ${field("warranty_days")}`,
  );

  section(
    tr("8. PROPIEDAD INTELECTUAL", "8. INTELLECTUAL PROPERTY"),
    tr(
      "La titularidad del codigo, los disenos y las licencias debe acordarse expresamente antes de firmar.",
      "Ownership of code, designs and licenses must be expressly agreed before signing.",
    ),
  );

  section(
    tr("9. CONFIDENCIALIDAD Y DATOS", "9. CONFIDENTIALITY AND DATA"),
    tr(
      "Las obligaciones de confidencialidad y proteccion de datos estan pendientes de revision juridica.",
      "Confidentiality and data protection obligations are pending legal review.",
    ),
  );

  section(
    tr("10. CAMBIOS Y TERMINACION", "10. CHANGES AND TERMINATION"),
    tr(
      "Los cambios de alcance, la suspension y la terminacion estan sujetos a un acuerdo escrito.",
      "Scope changes, suspension and termination are subject to a written agreement.",
    ),
  );

  section(
    tr("11. LEGISLACION Y CONTROVERSIAS", "11. GOVERNING LAW AND DISPUTES"),
    tr(
      "La ley aplicable, la jurisdiccion y el mecanismo de controversias requieren revision y aceptacion.",
      "Governing law, jurisdiction and dispute resolution require review and agreement.",
    ),
  );

  section(
    tr("12. CONDICIONES ADICIONALES", "12. ADDITIONAL TERMS"),
    field("additional_terms"),
  );

  section(
    tr("13. FIRMAS", "13. SIGNATURES"),
    tr(
      "Diego: pendiente\nSara: pendiente\nCliente: pendiente",
      "Diego: pending\nSara: pending\nClient: pending",
    ),
  );

  // DISCLAIMER

  ensureSpace(45);

  doc.moveDown(0.8);

  paragraph(
    tr(
      "Documento de prueba. No es un contrato firmado ni constituye asesoria juridica.",
      "Review document. This is not a signed agreement or legal advice.",
    ),
    {
      size: 8,
      color: colors.red,
    },
  );

  // FOOTER
  // Use vector paths for footer labels to avoid text-flow
  // operations that can create additional blank pages.

  const range = doc.bufferedPageRange();
  const totalPages = range.count;

  for (let index = range.start; index < range.start + range.count; index++) {
    doc.switchToPage(index);

    const footerY = doc.page.height - 42;

    doc
      .strokeColor(colors.border)
      .lineWidth(0.6)
      .moveTo(left, footerY - 10)
      .lineTo(right, footerY - 10)
      .stroke();

    // Temporarily disable automatic page creation when
    // positioning footer text at an absolute coordinate.
    const page = doc.page;
    const originalBottomMargin = page.margins.bottom;

    page.margins.bottom = 0;

    doc.font("Helvetica").fontSize(7).fillColor(colors.muted);

    doc.text(
      safe(`D/S STUDIO | ${tr("BORRADOR", "DRAFT")} | V${contract.version}`),
      left,
      footerY,
      {
        width: 270,
        height: 12,
        lineBreak: false,
      },
    );

    doc.text(
      `${index - range.start + 1} / ${totalPages}`,
      right - 70,
      footerY,
      {
        width: 70,
        height: 12,
        align: "right",
        lineBreak: false,
      },
    );

    page.margins.bottom = originalBottomMargin;
  }

  doc.end();

  return result;
}

/**
 * Review-only rendering of a legal snapshot prepared from trusted identities.
 * This does not issue, sign, upload or freeze the agreement.
 */
export async function renderContractSnapshotPreviewPdf(
  snapshot: ContractSnapshot,
  currency: "COP" | "CAD",
): Promise<Buffer> {
  if (
    (snapshot.jurisdiction_code === "CO" && currency !== "COP") ||
    (snapshot.jurisdiction_code === "CA-AB" && currency !== "CAD")
  ) {
    throw new Error("Snapshot jurisdiction and currency do not match.");
  }
  return renderContractPdf(snapshot, currency, "draft");
}
