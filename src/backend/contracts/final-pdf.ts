import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type ContractSignatureEvidence = {
  role: "first_provider" | "second_provider" | "client";
  signerName: string;
  signedAt: string;
  consentText: string;
  termsSha256: string;
};

export type FinalContractPdfInput = {
  contractId: string;
  termsSha256: string;
  frozenTerms: Record<string, unknown>;
  signatures: ContractSignatureEvidence[];
};

export async function generateFinalContractPdf(
  input: FinalContractPdfInput,
): Promise<Uint8Array> {
  if (input.signatures.length !== 3) {
    throw new Error("Exactly three signatures are required");
  }

  const expectedRoles = [
    "first_provider",
    "second_provider",
    "client",
  ] as const;

  for (const role of expectedRoles) {
    const matching = input.signatures.filter(
      (signature) => signature.role === role,
    );

    if (
      matching.length !== 1 ||
      matching[0].termsSha256 !== input.termsSha256
    ) {
      throw new Error(`Invalid signature evidence: ${role}`);
    }
  }

  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 48;
  const lineHeight = 15;
  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function newPage() {
    page = pdf.addPage([pageWidth, pageHeight]);
    y = pageHeight - margin;
  }

  function writeLine(value: string, options: { heading?: boolean } = {}) {
    const font = options.heading ? bold : regular;
    const size = options.heading ? 13 : 9;
    const availableWidth = pageWidth - margin * 2;

    // Standard PDF fonts cannot represent every Unicode character.
    // Normalize text to avoid unsupported glyph errors.
    const normalized = value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7E]/g, "?");

    const words = normalized.split(/\s+/);
    let currentLine = "";

    function draw(text: string) {
      if (y < margin + lineHeight) newPage();

      page.drawText(text, {
        x: margin,
        y,
        size,
        font,
        color: rgb(0.12, 0.16, 0.22),
      });

      y -= lineHeight;
    }

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;

      if (
        font.widthOfTextAtSize(candidate, size) > availableWidth &&
        currentLine
      ) {
        draw(currentLine);
        currentLine = word;
      } else {
        currentLine = candidate;
      }
    }

    if (currentLine) draw(currentLine);
    y -= options.heading ? 8 : 3;
  }

  writeLine("D/S STUDIO - CONTRACT RECORD", { heading: true });
  writeLine(`Contract ID: ${input.contractId}`);
  writeLine(`Frozen terms SHA-256: ${input.termsSha256}`);

  y -= 12;
  writeLine("FROZEN CONTRACT TERMS", { heading: true });

  for (const [key, value] of Object.entries(input.frozenTerms)) {
    writeLine(
      `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`,
    );
  }

  y -= 12;
  writeLine("ELECTRONIC SIGNATURE EVIDENCE", {
    heading: true,
  });

  for (const signature of input.signatures) {
    writeLine(`Role: ${signature.role}`, { heading: true });
    writeLine(`Signer: ${signature.signerName}`);
    writeLine(`Signed at: ${signature.signedAt}`);
    writeLine(`Consent: ${signature.consentText}`);
    writeLine(`Terms SHA-256: ${signature.termsSha256}`);
    y -= 8;
  }

  writeLine(
    "This document records electronic acceptance of the frozen contract terms.",
  );

  return pdf.save();
}
