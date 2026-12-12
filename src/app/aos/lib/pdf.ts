import type { Client, Invoice, Milestone, Proposal } from "@/app/aos/lib/types";
import { currency } from "@/app/aos/components/AosUI";

export function proposalPdfLines(proposal: Proposal, client: Client | undefined, milestones: Milestone[]) {
  const included = proposal.milestoneIds.map((id) => milestones.find((milestone) => milestone.id === id)).filter((item): item is Milestone => Boolean(item));
  return ["RELVO · SERVICE PROPOSAL", "", `Prepared for: ${client?.name ?? "Client"}`, `Contact: ${client?.contact || "—"}`, `Proposal: ${proposal.title}`, `Version: ${proposal.version || 1}`, "", "PROJECT MILESTONES", ...included.flatMap((milestone, index) => [`${index + 1}. ${milestone.name}`, `   Due: ${milestone.dueDate || "To be agreed"} · Amount: ${currency.format(Number(proposal.milestoneAmounts[milestone.id] ?? milestone.amount) || 0)}`]), `Total project commitment: ${currency.format(Number(proposal.amount) || 0)}`, "", `Valid until: ${proposal.validUntil || "—"}`, "", "SCOPE", proposal.scope || "No scope added.", "", "PAYMENT TERMS", proposal.terms || "Invoices are issued separately for each milestone.", "", "To accept, reply to this email. Thank you for considering Relvo."];
}

export function invoicePdfLines(invoice: Invoice, client?: Client, projectName?: string, milestoneName?: string, proposalTitle?: string) {
  const breakdown = invoice.serviceBreakdown ?? [];
  return ["RELVO · INVOICE", "", `Invoice: ${invoice.number}`, `Bill to: ${client?.name ?? "Client"}`, `Contact: ${client?.contact || "—"}`, `Project: ${projectName || "Service"}`, `Milestone: ${milestoneName || "—"}`, ...(proposalTitle ? [`Proposal: ${proposalTitle}`] : []), `Issued: ${invoice.issueDate || "—"}`, `Due: ${invoice.dueDate || "—"}`, `Status: ${invoice.status}`, ...(breakdown.length ? ["", "SERVICE BREAKDOWN", ...breakdown.map((line) => `${line.category}: ${currency.format(Number(line.amount) || 0)}`)] : []), "", `AMOUNT DUE: ${currency.format(Number(invoice.amount) || 0)}`, "", "Please contact hello@relvodev.com if you have any questions about this invoice."];
}

function buildPdf(contentLines: string[]) {
  const normalized = contentLines.flatMap((line) => wrapPdfLine(line));
  const pages: string[][] = [];
  for (let index = 0; index < normalized.length; index += 45) pages.push(normalized.slice(index, index + 45));
  const safe = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "?").replace(/([\\()])/g, "\\$1");
  const objects: string[] = ["", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const pageRefs: number[] = [];
  pages.forEach((lines) => {
    const pageObject = objects.length + 1;
    const streamObject = pageObject + 1;
    pageRefs.push(pageObject);
    const commands = ["BT", "/F1 11 Tf", "56 790 Td", "16 TL", ...lines.flatMap((line, index) => [index ? "T*" : "", `(${safe(line)}) Tj`]).filter(Boolean), "ET"].join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamObject} 0 R >>`);
    objects.push(`<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`);
  });
  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageRefs.map((ref) => `${ref} 0 R`).join(" ")}] /Count ${pageRefs.length} >>`;
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadPdf(filename: string, contentLines: string[]) {
  const url = URL.createObjectURL(buildPdf(contentLines));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filename.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "relvo-document"}.pdf`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function previewPdf(contentLines: string[]) {
  const url = URL.createObjectURL(buildPdf(contentLines));
  window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function makePdfAttachment(filename: string, contentLines: string[]) {
  const bytes = new Uint8Array(await buildPdf(contentLines).arrayBuffer());
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  return { filename: `${filename}.pdf`, content: btoa(binary) };
}

function wrapPdfLine(line: string) {
  const words = line.split(/\s+/);
  const wrapped: string[] = [];
  let current = "";
  for (const word of words) {
    if ((current + " " + word).trim().length > 88 && current) { wrapped.push(current); current = word; }
    else current = (current + " " + word).trim();
  }
  wrapped.push(current);
  return wrapped;
}

