import type { Client, Invoice, Milestone, Proposal } from "@/app/aos/lib/types";
import { currency } from "@/app/aos/components/AosUI";

export function proposalPdfLines(proposal: Proposal, client: Client | undefined, milestones: Milestone[]) {
  const included = proposal.milestoneIds.map((id) => milestones.find((milestone) => milestone.id === id)).filter((item): item is Milestone => Boolean(item));
  return ["RELVO · SERVICE PROPOSAL", "", `Prepared for: ${client?.name ?? "Client"}`, `Contact: ${client?.contact || "—"}`, `Proposal: ${proposal.title}`, `Version: ${proposal.version || 1}`, "", "PROJECT MILESTONES", ...included.flatMap((milestone, index) => [`${index + 1}. ${milestone.name}`, `   Due: ${milestone.dueDate || "To be agreed"} · Amount: ${currency.format(Number(proposal.milestoneAmounts[milestone.id] ?? milestone.amount) || 0)}`]), `Total project commitment: ${currency.format(Number(proposal.amount) || 0)}`, "", `Valid until: ${proposal.validUntil || "—"}`, "", "SCOPE", proposal.scope || "No scope added.", "", "PAYMENT TERMS", proposal.terms || "Invoices are issued separately for each milestone.", "", "To accept, reply to this email. Thank you for considering Relvo."];
}

export type InvoicePdfDetails = { client?: Client; projectName?: string; milestoneNames: string[]; milestones: Milestone[]; proposalTitle?: string; proposalTerms?: string };

/** Builds the branded, table-based invoice used for preview, download, and email attachments. */
export function buildInvoicePdf(invoice: Invoice, details: InvoicePdfDetails) {
  const width = 595;
  let height = 842;
  const commands: string[] = [];
  const color = (r: number, g: number, b: number) => `${r} ${g} ${b}`;
  const safe = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "?").replace(/([\\()])/g, "\\$1");
  const text = (value: unknown, x: number, y: number, size = 10, fill = color(.08, .1, .08), bold = false) => {
    const line = String(value ?? "");
    commands.push(`BT /${bold ? "F2" : "F1"} ${size} Tf ${fill} rg 1 0 0 1 ${x} ${height - y} Tm (${safe(line)}) Tj ET`);
  };
  const rect = (x: number, y: number, w: number, h: number, fill: string) => commands.push(`${fill} rg ${x} ${height - y - h} ${w} ${h} re f`);
  const rule = (x: number, y: number, w: number, stroke = color(.83, .86, .82)) => commands.push(`${stroke} RG .55 w ${x} ${height - y} m ${x + w} ${height - y} l S`);
  const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number.isFinite(value) ? value : 0);
  const client = details.client;
  const milestoneIds = invoice.milestoneIds?.length ? invoice.milestoneIds : [invoice.milestoneId].filter(Boolean);
  const rows = invoice.invoiceType === "proposal"
    ? milestoneIds.map((id) => {
      const milestone = details.milestones.find((item) => item.id === id);
      return { description: milestone?.name || "Project milestone", amount: Number(milestone?.amount ?? invoice.amount) || 0 };
    })
    : invoice.serviceBreakdown?.length
      ? invoice.serviceBreakdown.map((line) => ({ description: `${details.milestoneNames[0] || "Milestone"} · ${line.category || "Service"}`, amount: Number(line.amount) || 0 }))
      : [{ description: details.milestoneNames[0] || "Project services", amount: Number(invoice.amount) || 0 }];
  if (rows.length > 8) height = rows.length * 36 + 600;

  // Wordmark and the bright title strip follow the supplied Relvo invoice references.
  text("Relvo", 42, 42, 22, color(.1, .13, .1), true);
  text("DEV", 98, 42, 8, color(.25, .4, .02), true);
  text("INVOICE", 42, 88, 30, color(.08, .1, .08), true);
  rect(0, 104, width, 7, color(.73, 1, 0));

  text("BILLING TO", 42, 143, 8, color(.36, .4, .36), true);
  text(client?.name || "Client", 42, 162, 12, color(.08, .1, .08), true);
  text(client?.contact || "", 42, 179, 9);
  text(client?.email || "", 42, 194, 9);
  text(client?.phone || "", 42, 209, 9);
  text("INVOICE NUMBER", 365, 143, 8, color(.36, .4, .36), true);
  text(invoice.number, 365, 162, 11, color(.08, .1, .08), true);
  text("ISSUE DATE", 365, 185, 8, color(.36, .4, .36), true);
  text(invoice.issueDate || "-", 365, 201, 9);
  text("DUE DATE", 470, 185, 8, color(.36, .4, .36), true);
  text(invoice.dueDate || "-", 470, 201, 9);

  rule(42, 229, 511);
  text("PROJECT", 42, 250, 8, color(.36, .4, .36), true);
  text(details.projectName || "Service", 42, 269, 12, color(.08, .1, .08), true);
  text(invoice.invoiceType === "proposal" ? "PROPOSAL" : "MILESTONE", 365, 250, 8, color(.36, .4, .36), true);
  text(details.proposalTitle || details.milestoneNames[0] || "Project work", 365, 269, 10, color(.08, .1, .08), true);

  const top = 300;
  rect(42, top, 511, 28, color(.08, .12, .09));
  text("#", 50, top + 18, 8, color(.2, .24, .2), true);
  text(invoice.invoiceType === "proposal" ? "PROJECT MILESTONE" : "MILESTONE CATEGORIES", 75, top + 18, 8, color(.2, .24, .2), true);
  text("QTY", 330, top + 18, 8, color(.2, .24, .2), true);
  text("PRICE (USD)", 365, top + 18, 8, color(.2, .24, .2), true);
  text("VAT", 452, top + 18, 8, color(.2, .24, .2), true);
  text("AMOUNT (USD)", 483, top + 18, 8, color(.2, .24, .2), true);
  let rowY = top + 28;
  const rowHeight = Math.min(36, Math.max(25, 310 / Math.max(rows.length, 1)));
  rows.forEach((row, index) => {
    if (index % 2 === 1) rect(42, rowY, 511, rowHeight, color(.96, .97, .95));
    text(String(index + 1).padStart(2, "0"), 50, rowY + rowHeight / 2 + 3, 8, color(.36, .4, .36));
    text(row.description.slice(0, 47), 75, rowY + rowHeight / 2 + 3, 8.5);
    text("1", 336, rowY + rowHeight / 2 + 3, 8.5);
    text(money(row.amount), 365, rowY + rowHeight / 2 + 3, 8.5);
    text("-", 456, rowY + rowHeight / 2 + 3, 8.5);
    text(money(row.amount), 483, rowY + rowHeight / 2 + 3, 8.5, color(.08, .1, .08), true);
    rowY += rowHeight;
    rule(42, rowY, 511, color(.88, .9, .87));
  });
  const subtotalY = rowY + 20;
  text("Subtotal", 377, subtotalY, 9, color(.36, .4, .36));
  text(money(Number(invoice.amount) || 0), 483, subtotalY, 9, color(.08, .1, .08), true);
  rect(365, subtotalY + 30, 188, 34, color(.08, .12, .09));
  text("TOTAL", 377, subtotalY + 51, 9, color(.73, 1, 0), true);
  text(money(Number(invoice.amount) || 0), 475, subtotalY + 51, 10, color(.73, 1, 0), true);

  const footerY = subtotalY + 95;
  const paid = invoice.status === "Paid";
  rect(42, footerY - 17, 80, 23, paid ? color(.88, .96, .9) : color(1, .94, .83));
  text(paid ? "PAID" : "DUE", 58, footerY - 2, 9, paid ? color(.05, .45, .25) : color(.62, .35, .02), true);
  text("PAYMENT TERMS", 42, footerY + 31, 8, color(.36, .4, .36), true);
  text((details.proposalTerms || "Please contact hello@relvodev.com if you have questions about this invoice.").slice(0, 92), 42, footerY + 48, 8.5);
  rule(42, footerY + 66, 511);
  text("RELVO DEV", 42, footerY + 84, 9, color(.08, .1, .08), true);
  text("hello@relvodev.com · relvodev.com", 42, footerY + 99, 8, color(.36, .4, .36));

  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

export function downloadInvoicePdf(filename: string, invoice: Invoice, details: InvoicePdfDetails) {
  downloadBlobPdf(filename, buildInvoicePdf(invoice, details));
}

export function previewInvoicePdf(invoice: Invoice, details: InvoicePdfDetails) {
  previewBlobPdf(buildInvoicePdf(invoice, details));
}

export async function makeInvoicePdfAttachment(filename: string, invoice: Invoice, details: InvoicePdfDetails) {
  return makeBlobPdfAttachment(filename, buildInvoicePdf(invoice, details));
}

function downloadBlobPdf(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filename.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "relvo-invoice"}.pdf`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function previewBlobPdf(blob: Blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function makeBlobPdfAttachment(filename: string, blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  return { filename: `${filename}.pdf`, content: btoa(binary) };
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

