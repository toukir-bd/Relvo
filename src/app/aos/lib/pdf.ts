import type { Client, Invoice, Milestone, Proposal } from "@/app/aos/lib/types";
import milestoneInvoiceTemplate from "./templates/milestone.png";
import proposalInvoiceTemplate from "./templates/proposal.png";
import proposalDocumentTemplate from "./templates/proposal-document.jpg";

export type ProposalPdfDetails = { client?: Client; projectName?: string; milestones: Milestone[] };
export type StatementPdfData = {
  periodStart: string;
  periodEnd: string;
  generated: string;
  transactionFilter: "all" | "income" | "expense";
  transactionCount: number;
  paidInvoices: number;
  expenses: number;
  netCashMovement: number;
  rows: Array<{ date: string; transaction: string; clientPurpose: string; type: "Income" | "Expense"; amount: number; balance: number }>;
};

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

export type InvoicePdfDetails = { client?: Client; projectName?: string; milestoneNames: string[]; milestones: Milestone[] };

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
  return pdfFromJpegs([jpeg]);
}

async function pdfFromJpegs(jpegs: Blob[]) {
  const images = await Promise.all(jpegs.map(async (jpeg) => new Uint8Array(await jpeg.arrayBuffer())));
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  let byteLength = 0;
  const append = (part: Uint8Array) => { parts.push(part); byteLength += part.length; };
  const appendText = (value: string) => append(encoder.encode(value));
  const objectCount = 2 + images.length * 3;
  const offsets: number[] = Array(objectCount + 1).fill(0);
  appendText("%PDF-1.4\n");
  const object = (id: number, content: string) => {
    offsets[id] = byteLength;
    appendText(`${id} 0 obj\n${content}\nendobj\n`);
  };
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  const pageIds = images.map((_, index) => 3 + index * 3);
  object(2, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
  images.forEach((imageBytes, index) => {
    const pageId = pageIds[index];
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    object(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${invoicePage.pdfWidth} ${invoicePage.pdfHeight}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    offsets[imageId] = byteLength;
    appendText(`${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${invoicePage.width} /Height ${invoicePage.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`);
    append(imageBytes);
    appendText("\nendstream\nendobj\n");
    const stream = `q\n${invoicePage.pdfWidth} 0 0 ${invoicePage.pdfHeight} 0 0 cm\n/Im0 Do\nQ`;
    object(contentId, `<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}\nendstream`);
  });
  const xrefOffset = byteLength;
  appendText(`xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= objectCount; id += 1) appendText(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  appendText(`trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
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

async function makeBlobPdfAttachment(filename: string, blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  return { filename: `${filename}.pdf`, content: btoa(binary) };
}

function statementDate(value: string, monthFirst = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value || "—";
  const [, year, month, day] = match;
  const monthName = new Intl.DateTimeFormat("en-US", { month: "short" }).format(new Date(Number(year), Number(month) - 1, Number(day))).toUpperCase();
  return monthFirst ? `${monthName} ${day}, ${year}` : `${day} ${monthName}, ${year}`;
}

function statementMoney(value: number) {
  const amount = Math.abs(Number.isFinite(value) ? value : 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${value < 0 ? "-" : ""}USD ${amount}`;
}

function drawStatementLabel(ctx: CanvasRenderingContext2D, label: string, value: string, x: number, baseline: number, fontSize: number) {
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#111111";
  ctx.font = `400 ${fontSize}px ${invoiceFontFamily}`;
  ctx.fillText(label, x, baseline);
  const valueX = x + ctx.measureText(label).width + 8;
  fitCanvasText(ctx, value, valueX, baseline, 1600 - valueX, "left", 600, fontSize, invoiceFontFamily);
}

function drawStatementPage(ctx: CanvasRenderingContext2D, data: StatementPdfData, rows: StatementPdfData["rows"], pageNumber: number, pageCount: number) {
  const width = invoicePage.width;
  const right = 3505;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 635, width, 4035);
  ctx.fillRect(1880, 390, 1650, 245);
  ctx.fillRect(1260, 5080, 1280, 150);

  ctx.fillStyle = "#050505";
  ctx.font = `300 220px ${invoiceFontFamily}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  fitCanvasText(ctx, "STATEMENT", right, 610, 1530, "right", 300, 220, invoiceFontFamily);

  drawStatementLabel(ctx, "To:", "Relvo Accounts", 285, 735, 62);
  const summary = [
    `Transactions: ${data.transactionCount}`,
    `Paid invoices: ${statementMoney(data.paidInvoices)}`,
    `Expenses: ${statementMoney(data.expenses)}`,
    `Net cash movement: ${statementMoney(data.netCashMovement)}`,
  ];
  summary.forEach((line, index) => {
    ctx.fillStyle = "#111111";
    ctx.font = `400 58px ${invoiceFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    fitCanvasText(ctx, line, 285, 822 + index * 82, 1500, "left", 400, 58, invoiceFontFamily);
  });

  const period = `${statementDate(data.periodStart, true)} to ${statementDate(data.periodEnd, true)}`;
  const generated = statementDate(data.generated, true);
  const drawRightLabelValue = (label: string, value: string, baseline: number) => {
    ctx.textBaseline = "alphabetic";
    const labelRight = 2600;
    const valueX = 2670;
    ctx.font = `600 58px ${invoiceFontFamily}`;
    ctx.fillStyle = "#111111";
    ctx.textAlign = "right";
    ctx.fillText(label, labelRight, baseline);
    ctx.fillStyle = "#666666";
    fitCanvasText(ctx, value, valueX, baseline, right - valueX, "left", 400, 58, invoiceFontFamily);
  };
  drawRightLabelValue("Period:", period, 735);
  drawRightLabelValue("Generated:", generated, 830);

  ctx.fillStyle = "#444444";
  ctx.font = `700 54px ${invoiceFontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const detailsHeading = data.transactionFilter === "expense"
    ? "EXPENSES DETAILS"
    : data.transactionFilter === "income"
      ? "INCOMES DETAILS"
      : "TRANSACTIONS DETAILS";
  ctx.fillText(detailsHeading, 285, 1195);

  const tableX = 285;
  const tableRight = 3505;
  const tableTop = 1252;
  const headerHeight = 153;
  const rowHeight = 153;
  const tableFont = 50;
  ctx.fillStyle = "#e9e9e9";
  ctx.fillRect(tableX, tableTop, tableRight - tableX, headerHeight);
  const headers = [
    { text: "DATE", x: 345, align: "left" as const, max: 350 },
    { text: "TRANSACTION", x: 745, align: "left" as const, max: 660 },
    { text: "CLIENT/PURPOSE", x: 1465, align: "left" as const, max: 600 },
    { text: "TYPE", x: 2120, align: "left" as const, max: 300 },
    { text: "AMOUNT (USD)", x: 2535, align: "left" as const, max: 420 },
    { text: "BALANCE (USD)", x: 3470, align: "right" as const, max: 510 },
  ];
  headers.forEach(({ text, x, align, max }) => {
    ctx.fillStyle = "#444444";
    ctx.font = `600 ${tableFont}px ${invoiceFontFamily}`;
    ctx.textBaseline = "middle";
    fitCanvasText(ctx, text, x, tableTop + headerHeight / 2, max, align, 600, tableFont, invoiceFontFamily);
  });

  const visibleRows = rows.length ? rows : [{ date: "", transaction: "No transactions found for this period.", clientPurpose: "", type: "Income" as const, amount: 0, balance: 0 }];
  visibleRows.forEach((row, index) => {
    const baseline = tableTop + headerHeight + rowHeight * (index + 0.5);
    ctx.fillStyle = "#444444";
    ctx.font = `600 ${tableFont}px ${invoiceFontFamily}`;
    ctx.textBaseline = "middle";
    fitCanvasText(ctx, statementDate(row.date), 345, baseline, 350, "left", 600, tableFont, invoiceFontFamily);
    fitCanvasText(ctx, row.transaction, 745, baseline, 660, "left", 600, tableFont, invoiceFontFamily);
    fitCanvasText(ctx, row.clientPurpose, 1465, baseline, 600, "left", 600, tableFont, invoiceFontFamily);
    fitCanvasText(ctx, row.type, 2120, baseline, 300, "left", 600, tableFont, invoiceFontFamily);
    fitCanvasText(ctx, statementMoney(row.amount), 2535, baseline, 420, "left", 600, tableFont, invoiceFontFamily);
    fitCanvasText(ctx, statementMoney(row.balance), 3470, baseline, 510, "right", 600, tableFont, invoiceFontFamily);
    ctx.fillStyle = index === visibleRows.length - 1 ? "#777777" : "#aaaaaa";
    ctx.fillRect(tableX, tableTop + headerHeight + rowHeight * (index + 1) - 2, tableRight - tableX, 3);
  });

  ctx.fillStyle = "#666666";
  ctx.font = `500 42px ${invoiceFontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${pageNumber} of ${pageCount} for STATEMENT`, 1894, 5175);
}

async function buildStatementPdf(data: StatementPdfData) {
  const image = await loadImage(proposalDocumentTemplate.src);
  await document.fonts.ready;
  await Promise.all([document.fonts.load(`300 220px ${invoiceFontFamily}`), document.fonts.load(`400 62px ${invoiceFontFamily}`), document.fonts.load(`600 62px ${invoiceFontFamily}`), document.fonts.load(`700 54px ${invoiceFontFamily}`)]);

  const pageCapacity = 20;
  const pageCount = Math.max(1, Math.ceil(data.rows.length / pageCapacity));
  const pageImages = await Promise.all(Array.from({ length: pageCount }, async (_, index) => {
    const canvas = document.createElement("canvas");
    canvas.width = invoicePage.width;
    canvas.height = invoicePage.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not render the statement.");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pageRows = data.rows.slice(index * pageCapacity, (index + 1) * pageCapacity);
    drawStatementPage(ctx, data, pageRows, index + 1, pageCount);
    return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not encode the statement page.")), "image/jpeg", 0.98));
  }));
  return pdfFromJpegs(pageImages);
}

export async function previewStatementPdf(data: StatementPdfData) {
  const tab = window.open("about:blank", "_blank");
  const blob = await buildStatementPdf(data);
  if (!tab) return;
  tab.opener = null;
  const url = URL.createObjectURL(blob);
  tab.location.href = url;
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

