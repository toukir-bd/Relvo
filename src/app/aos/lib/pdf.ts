import type { Client, Invoice, Milestone, Proposal } from "@/app/aos/lib/types";
import { currency } from "@/app/aos/components/AosUI";
import milestoneInvoiceTemplate from "./templates/milestone.png";
import proposalInvoiceTemplate from "./templates/proposal.png";
import proposalDocumentTemplate from "./templates/proposal-document.jpg";

export type ProposalPdfDetails = { client?: Client; projectName?: string; milestones: Milestone[] };

function proposalDocumentNumber(proposal: Proposal) {
  const id = proposal.id.replace(/[^a-z0-9]/gi, "").slice(0, 8).toUpperCase();
  return `PRO-${id || String(proposal.version || 1).padStart(8, "0")}`;
}

function proposalRows(proposal: Proposal, milestones: Milestone[]) {
  return proposal.milestoneIds.map((id) => milestones.find((milestone) => milestone.id === id)).filter((item): item is Milestone => Boolean(item)).map((milestone) => ({
    milestone,
    amount: Number(proposal.milestoneAmounts[milestone.id] ?? milestone.amount) || 0,
  }));
}

function drawProposalParagraph(ctx: CanvasRenderingContext2D, text: string, x: number, baseline: number, maxWidth: number, fontSize: number, lineHeight: number, fontFamily: string, weight = 400) {
  ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  let y = baseline;
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        ctx.fillText(line, x, y);
        y += lineHeight;
        line = word;
      } else line = candidate;
    }
    if (line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
    } else y += lineHeight;
  }
  return y;
}

function proposalDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
}

function proposalMilestoneDate(value: string) {
  if (!value) return "To be agreed";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return `${String(date.getDate()).padStart(2, "0")} ${new Intl.DateTimeFormat("en-US", { month: "short" }).format(date).toUpperCase()}, ${date.getFullYear()}`;
}

/** Builds a proposal using the supplied branded proposal artwork as its page template. */
export async function buildProposalPdf(proposal: Proposal, details: ProposalPdfDetails) {
  const image = await loadImage(proposalDocumentTemplate.src);
  await document.fonts.ready;
  const fontFamily = invoiceFontFamily;
  await document.fonts.load(`400 68px ${fontFamily}`);
  await document.fonts.load(`600 68px ${fontFamily}`);
  const canvas = document.createElement("canvas");
  canvas.width = invoicePage.width;
  canvas.height = invoicePage.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not render the proposal.");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  const white = "#ffffff";
  const dark = "#111111";
  const gray = "#444444";
  const client = details.client;
  const rows = proposalRows(proposal, details.milestones);
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const writeLabelValue = (label: string, value: string, y: number, weight = 600) => {
    ctx.fillStyle = dark;
    ctx.font = `400 68px ${fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(label, 285, y);
    const valueX = 285 + ctx.measureText(label).width + 10;
  fitCanvasText(ctx, value, valueX, y, Math.max(24, 1800 - valueX), "left", weight, 68, fontFamily);
  };

  // Replace the reference page's sample client, project, date, and contact values.
  ctx.fillStyle = white;
  ctx.fillRect(280, 640, 3225, 550);
  writeLabelValue("To:", client?.name || "Client Name", 735, 600);
  writeLabelValue("Contact Person:", client?.contact || client?.name || "", 840, 400);
  writeLabelValue("Email:", client?.email || "", 920, 400);
  writeLabelValue("Contact Number:", client?.phone || "", 1000, 400);
  writeLabelValue("Project Name:", details.projectName || proposal.title, 1095, 600);
  ctx.fillStyle = dark;
  fitCanvasText(ctx, `Date: ${proposalDate(proposal.createdAt)}`, 3485, 735, 1400, "right", 400, 68, fontFamily);
  fitCanvasText(ctx, `Document Number: ${proposalDocumentNumber(proposal)}`, 3485, 835, 1900, "right", 400, 68, fontFamily);

  // Replace the reference paragraph containing its sample client and project names.
  ctx.fillStyle = white;
  ctx.fillRect(280, 1220, 3225, 590);
  ctx.fillStyle = dark;
  ctx.font = `400 68px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`Dear ${client?.contact || client?.name || "Client"},`, 285, 1315);
  const introduction = `Relvo Dev is pleased to submit this proposal for services to support ${client?.name || "your company"} in achieving its goals for improving customer satisfaction by providing ${details.projectName || proposal.title} for its new order entry and fulfillment system. We are committed to improving the customer experience through convenience, accuracy of orders, and timely delivery.`;
  drawProposalParagraph(ctx, introduction, 285, 1405, 3220, 64, 86, fontFamily, 400);

  // Keep the reference section title and table header; replace all sample rows and totals.
  ctx.fillStyle = white;
  ctx.fillRect(280, 2095, 3225, 2350);
  const tableTop = 2110;
  const rowHeight = Math.max(52, Math.min(162, 650 / Math.max(4, rows.length)));
  const tableBottom = tableTop + rowHeight * rows.length;
  rows.forEach(({ milestone, amount }, index) => {
    const baseline = tableTop + rowHeight * (index + 0.55);
    const fontSize = Math.max(28, Math.min(48, rowHeight * 0.31));
    ctx.fillStyle = gray;
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(String(index + 1), 340, baseline);
    fitCanvasText(ctx, milestone.name, 520, baseline, 1020, "left", 600, fontSize, fontFamily);
    fitCanvasText(ctx, proposalMilestoneDate(milestone.dueDate), 1690, baseline, 330, "center", 600, fontSize, fontFamily);
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText(`USD ${amount.toFixed(2)}`, 2110, baseline);
    ctx.textAlign = "center";
    ctx.fillText("0%", 2480, baseline);
    ctx.textAlign = "right";
    ctx.fillText(`USD ${amount.toFixed(2)}`, 3445, baseline);
    ctx.fillStyle = "#666666";
    ctx.fillRect(285, tableTop + rowHeight * (index + 1) - 1.5, 3220, 2);
  });

  const subtotalY = tableBottom + 100;
  const vatY = tableBottom + 220;
  const totalY = tableBottom + 365;
  ctx.fillStyle = "#e9e9e9";
  ctx.fillRect(1960, totalY - 67, 1545, 139);
  ctx.fillStyle = gray;
  ctx.font = `600 48px ${fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("Subtotal", 2020, subtotalY);
  fitCanvasText(ctx, `USD ${total.toFixed(2)}`, 3445, subtotalY, 460, "right", 600, 48, fontFamily);
  ctx.textAlign = "left";
  ctx.fillText("Total VAT (0%)", 2020, vatY);
  fitCanvasText(ctx, "USD 0.00", 3445, vatY, 460, "right", 600, 48, fontFamily);
  ctx.textAlign = "left";
  ctx.fillText("Total (USD)", 2020, totalY);
  fitCanvasText(ctx, `USD ${total.toFixed(2)}`, 3445, totalY, 460, "right", 600, 48, fontFamily);

  let sectionY = totalY + 260;
  ctx.fillStyle = gray;
  ctx.font = `700 54px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("PROJECT SCOPE", 285, sectionY);
  ctx.fillStyle = dark;
  const scopeEnd = drawProposalParagraph(ctx, proposal.scope || "No project scope has been added.", 285, sectionY + 100, 3220, 52, 70, fontFamily, 400);
  sectionY = Math.max(scopeEnd + 125, totalY + 430);
  ctx.fillStyle = gray;
  ctx.font = `700 54px ${fontFamily}`;
  ctx.fillText("CONDITIONS / NOTES", 285, sectionY);
  ctx.fillStyle = dark;
  const conditions = proposal.terms?.trim() || "If all things are going perfect. We can move forward to our project by your accept or confirmation.";
  const conditionsEnd = drawProposalParagraph(ctx, conditions, 285, sectionY + 95, 3220, 48, 64, fontFamily, 600);
  drawProposalParagraph(ctx, "To confirm us, please reply this mail with “Accepted” or “Confirmed”.", 285, conditionsEnd + 25, 3220, 48, 64, fontFamily, 600);

  // The document number is the only dynamic content in the static footer area.
  ctx.fillStyle = white;
  ctx.fillRect(1260, 5090, 1280, 130);
  ctx.fillStyle = "#666666";
  ctx.font = `500 42px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`1 of 1 for Proposal #${proposalDocumentNumber(proposal)}`, 1894, 5165);

  const jpeg = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not encode the proposal page.")), "image/jpeg", 0.98));
  return pdfFromJpeg(jpeg);
}

export async function previewProposalPdf(proposal: Proposal, details: ProposalPdfDetails) {
  const tab = window.open("about:blank", "_blank");
  const blob = await buildProposalPdf(proposal, details);
  if (!tab) return;
  tab.opener = null;
  const url = URL.createObjectURL(blob);
  tab.location.href = url;
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadProposalPdf(filename: string, proposal: Proposal, details: ProposalPdfDetails) {
  downloadBlobPdf(filename, await buildProposalPdf(proposal, details));
}

export async function makeProposalPdfAttachment(filename: string, proposal: Proposal, details: ProposalPdfDetails) {
  return makeBlobPdfAttachment(filename, await buildProposalPdf(proposal, details));
}

export type InvoicePdfDetails = { client?: Client; projectName?: string; milestoneNames: string[]; milestones: Milestone[]; proposalTitle?: string; proposalTerms?: string };

const invoicePage = { width: 3789, height: 5360, pdfWidth: 2480, pdfHeight: 3508.29 };

type InvoiceRow = { description: string; amount: number; dueDate?: string };

function invoiceRows(invoice: Invoice, details: InvoicePdfDetails): InvoiceRow[] {
  const ids = invoice.milestoneIds?.length ? invoice.milestoneIds : [invoice.milestoneId].filter(Boolean);
  if (invoice.invoiceType === "proposal") {
    const milestones = ids.map((id) => {
      const milestone = details.milestones.find((item) => item.id === id);
      return { description: milestone?.name || "Project milestone", amount: Number(milestone?.amount ?? invoice.amount) || 0, dueDate: milestone?.dueDate ?? "" };
    });
    return milestones.length ? milestones : [{ description: "Project milestone", amount: Number(invoice.amount) || 0 }];
  }
  if (invoice.serviceBreakdown?.length) {
    return invoice.serviceBreakdown.map((line) => ({ description: line.category || "Service", amount: Number(line.amount) || 0 }));
  }
  return [{ description: details.milestoneNames[0] || "Project services", amount: Number(invoice.amount) || 0 }];
}

const invoiceFontFamily = '"Inter Invoice", Arial, sans-serif';

function fitCanvasText(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, align: CanvasTextAlign = "left", weight = 600, baseSize = 48, fontFamily = invoiceFontFamily) {
  ctx.textAlign = align;
  let size = baseSize;
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  while (ctx.measureText(value).width > maxWidth && size > 24) {
    size -= 1;
    ctx.font = `${weight} ${size}px ${fontFamily}`;
  }
  ctx.fillText(value, x, y);
}

function formatInvoiceDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value || "-" : `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
}

function invoiceMoney(value: number) {
  return `USD ${(Number.isFinite(value) ? value : 0).toFixed(2)}`;
}

function formatInvoiceDocumentNumber(value: string) {
  return value.replace(/20(?=\d{2}(?:-|$))/, "").replace(/[#-]/g, "");
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load the invoice template."));
    image.src = src;
  });
}

/** Fills the supplied invoice artwork and preserves its page composition and styling. */
export async function buildInvoicePdf(invoice: Invoice, details: InvoicePdfDetails) {
  const isProposalInvoice = invoice.invoiceType === "proposal";
  const template = isProposalInvoice ? proposalInvoiceTemplate : milestoneInvoiceTemplate;
  const image = await loadImage(template.src);
  await document.fonts.ready;
  await Promise.all([
    document.fonts.load(`400 68px ${invoiceFontFamily}`),
    document.fonts.load(`500 44px ${invoiceFontFamily}`),
    document.fonts.load(`600 68px ${invoiceFontFamily}`),
    document.fonts.load(`700 104px ${invoiceFontFamily}`),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = invoicePage.width;
  canvas.height = invoicePage.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not render the invoice.");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000000";
  ctx.textBaseline = "alphabetic";

  if (isProposalInvoice) {
    ctx.fillStyle = "#e9e9e9";
    ctx.fillRect(1450, 1200, 420, 135);
    ctx.fillStyle = "#444444";
    ctx.font = `700 48px ${invoiceFontFamily}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText("DUE DATE", 1660, 1275);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
  }

  const client = details.client;
  const rightText = (value: string, x: number, y: number, maxWidth: number, align: CanvasTextAlign = "right") => fitCanvasText(ctx, value, x, y, maxWidth, align);
  const leftLabelX = 285;
  // Replace the template's raster labels with live Inter text so each value can
  // start at the measured end of its label instead of relying on guessed offsets.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(280, 650, 1365, 520);
  ctx.fillStyle = "#000000";
  const drawLeftValue = (label: string, value: string, y: number, weight: number) => {
    ctx.font = `400 68px ${invoiceFontFamily}`;
    ctx.textAlign = "left";
    ctx.fillText(label, leftLabelX, y);
    const x = leftLabelX + ctx.measureText(label).width + 10;
    fitCanvasText(ctx, value, x, y, Math.max(24, 1625 - x), "left", weight, 68);
  };
  drawLeftValue("Billing to:", client?.name || "Client", 735, 600);
  drawLeftValue("Contact Person:", client?.contact || "", 840, 400);
  drawLeftValue("Email:", client?.email || "", 920, 400);
  drawLeftValue("Contact Number:", client?.phone || "", 1000, 400);
  fitCanvasText(ctx, formatInvoiceDocumentNumber(invoice.number), 3485, 735, 420, "right", 600, 72);
  fitCanvasText(ctx, formatInvoiceDate(invoice.issueDate), 3485, 845, 550, "right", 400, 68);
  drawLeftValue("Project Name:", details.projectName || "Service", 1095, 600);
  if (!isProposalInvoice) {
    ctx.font = `400 68px ${invoiceFontFamily}`;
    ctx.fillText("Milestone:", 1658, 1095);
    fitCanvasText(ctx, details.milestoneNames[0] || "Project services", 2010, 1095, 1450, "left", 600, 68);
  }

  // Clear the fixed totals artwork; totals are redrawn after the variable-height table.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(1900, 1960, 1610, 480);

  // Keep the reference row rhythm while allowing the table and totals block to grow together.
  const rows = invoiceRows(invoice, details);
  const tableTop = 1348;
  const nominalRowHeight = (1978 - tableTop) / 4;
  const maxTableHeight = 3900 - tableTop - 367;
  const rowHeight = Math.min(nominalRowHeight, maxTableHeight / rows.length);
  const tableBottom = tableTop + rowHeight * rows.length;
  ctx.fillStyle = "#444444";
  rows.forEach((row, index) => {
    const baseline = tableTop + rowHeight * (index + 0.53);
    const fontSize = Math.max(26, Math.min(48, rowHeight * 0.31));
    ctx.font = `600 ${fontSize}px ${invoiceFontFamily}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(String(index + 1), 360, baseline);
    fitCanvasText(ctx, row.description, 520, baseline, 1050, "left", 600, fontSize);
    ctx.font = `600 ${fontSize}px ${invoiceFontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText(isProposalInvoice ? (row.dueDate ? formatInvoiceDate(row.dueDate) : "—") : "1", 1660, baseline);
    ctx.textAlign = "right";
    ctx.fillText(invoiceMoney(row.amount), 2280, baseline);
    ctx.textAlign = "right";
    ctx.fillText("0%", 2580, baseline);
    ctx.textAlign = "right";
    ctx.fillText(invoiceMoney(row.amount), 3485, baseline);
    ctx.fillStyle = "#666666";
    ctx.fillRect(285, tableTop + rowHeight * (index + 1) - 1.5, 3220, 2);
    ctx.fillStyle = "#444444";
  });

  const amount = Number(invoice.amount) || 0;
  const subtotalY = tableBottom + 102;
  const vatY = tableBottom + 222;
  const totalY = tableBottom + 367;
  const totalBandTop = totalY - 67;
  ctx.fillStyle = "#e9e9e9";
  ctx.fillRect(1960, totalBandTop, 1545, 139);
  ctx.fillStyle = "#444444";
  ctx.textBaseline = "middle";
  ctx.font = `600 48px ${invoiceFontFamily}`;
  ctx.textAlign = "left";
  ctx.fillText("Subtotal", 2020, subtotalY);
  rightText(invoiceMoney(amount), 3485, subtotalY, 460);
  ctx.textAlign = "left";
  ctx.fillText("Total VAT (0%)", 2020, vatY);
  rightText("USD 0.00", 3485, vatY, 460);
  ctx.textAlign = "left";
  ctx.fillText("Total (USD)", 2020, totalY);
  rightText(invoiceMoney(amount), 3485, totalY, 460);

  ctx.fillStyle = "#000000";
  ctx.textBaseline = "alphabetic";
  fitCanvasText(ctx, "NET 7 days (If you have any complexity to send payment regarding bank, please contact us through mail.)", 285, 4384, 3220, "left", 400, 60);

  const isPaid = invoice.status === "Paid";
  ctx.fillStyle = isPaid ? "#bbff00" : "#d9d9d9";
  ctx.fillRect(287, 4084, 286, 122);
  ctx.fillStyle = "#000000";
  ctx.font = `700 104px ${invoiceFontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(isPaid ? "PAID" : "DUE", 323, 4145);
  ctx.fillStyle = "#666666";
  ctx.font = `500 42px ${invoiceFontFamily}`;
  ctx.textAlign = "center";
  ctx.fillText(`1 of 1 for Invoice #${formatInvoiceDocumentNumber(invoice.number)}`, 1894, 5180);

  const jpeg = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not encode the invoice page.")), "image/jpeg", 0.98));
  return pdfFromJpeg(jpeg);
}

async function pdfFromJpeg(jpeg: Blob) {
  const imageBytes = new Uint8Array(await jpeg.arrayBuffer());
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  let byteLength = 0;
  const append = (part: Uint8Array) => { parts.push(part); byteLength += part.length; };
  const appendText = (value: string) => append(encoder.encode(value));
  const offsets: number[] = [0];
  appendText("%PDF-1.4\n");
  const object = (id: number, content: string) => {
    offsets[id] = byteLength;
    appendText(`${id} 0 obj\n${content}\nendobj\n`);
  };
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${invoicePage.pdfWidth} ${invoicePage.pdfHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offsets[4] = byteLength;
  appendText(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${invoicePage.width} /Height ${invoicePage.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`);
  append(imageBytes);
  appendText("\nendstream\nendobj\n");
  const stream = `q\n${invoicePage.pdfWidth} 0 0 ${invoicePage.pdfHeight} 0 0 cm\n/Im0 Do\nQ`;
  object(5, `<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}\nendstream`);
  const xrefOffset = byteLength;
  appendText("xref\n0 6\n0000000000 65535 f \n");
  for (let id = 1; id <= 5; id += 1) appendText(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  appendText(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

export async function downloadInvoicePdf(filename: string, invoice: Invoice, details: InvoicePdfDetails) {
  downloadBlobPdf(filename, await buildInvoicePdf(invoice, details));
}

export async function previewInvoicePdf(invoice: Invoice, details: InvoicePdfDetails) {
  const tab = window.open("about:blank", "_blank");
  const blob = await buildInvoicePdf(invoice, details);
  if (!tab) return;
  tab.opener = null;
  const url = URL.createObjectURL(blob);
  tab.location.href = url;
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function makeInvoicePdfAttachment(filename: string, invoice: Invoice, details: InvoicePdfDetails) {
  return makeBlobPdfAttachment(filename, await buildInvoicePdf(invoice, details));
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

