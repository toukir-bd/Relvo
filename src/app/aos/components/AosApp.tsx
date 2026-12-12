"use client";

import Image from "next/image";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownToLine, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleDollarSign, Download, Eye,
  Ellipsis, FileText, Flag, FolderKanban, LayoutDashboard, LogOut, Mail, Menu, Plus, ReceiptText, Trash2, Users, X,
  Search,
  Pencil,
} from "lucide-react";
import {
  emptyAosData, normalizeAosData, WORKFLOW_PAGES,
  type AosData, type Client, type Expense, type Invoice, type InvoiceServiceLine, type Milestone, type Project, type Proposal, type WorkflowPage,
} from "@/app/aos/lib/types";
import { serviceOptions } from "@/data/services";

const STORAGE_KEY = "relvo-aos-workspace-v1";
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
type EditorKind = "clients" | "projects" | "proposals" | "invoices" | "expenses";
type EditorState = { kind: EditorKind; id?: string; prefill?: Record<string, string> } | null;

const pageIcons = {
  dashboard: LayoutDashboard,
  clients: Users,
  projects: FolderKanban,
  proposals: FileText,
  invoices: ReceiptText,
  account: CircleDollarSign,
  statements: FileText,
} satisfies Record<WorkflowPage, typeof Users>;

function readSavedData(): AosData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeAosData(JSON.parse(saved) as Record<string, unknown>) : emptyAosData();
  } catch {
    return emptyAosData();
  }
}

async function saveWorkspaceData(data: AosData) {
  const response = await fetch("/aos/api/data", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }),
  });
  const result = await response.json() as { error?: string };
  if (!response.ok) throw new Error(result.error ?? "Could not save the hosted workspace.");
}

async function loadWorkspaceData(): Promise<AosData> {
  const response = await fetch("/aos/api/data", { cache: "no-store" });
  const result = await response.json() as { initialized?: boolean; data?: Record<string, unknown> | null; error?: string };
  if (!response.ok) throw new Error(result.error ?? "Could not open the hosted workspace.");

  if (result.initialized && result.data) {
    localStorage.removeItem(STORAGE_KEY);
    return normalizeAosData(result.data);
  }

  const localData = readSavedData();
  const hasLocalRecords = Object.values(localData).some((records) => records.length > 0);
  if (hasLocalRecords) {
    try {
      await saveWorkspaceData(localData);
    } catch {
      throw new Error("Could not move this PC’s workspace data to secure storage.");
    }
  }
  localStorage.removeItem(STORAGE_KEY);
  return localData;
}

function makeId() {
  return crypto.randomUUID();
}

function recordBase(existing?: { id: string; createdAt: string }) {
  return existing ?? { id: makeId(), createdAt: new Date().toISOString() };
}

function total(rows: { amount: string }[]) {
  return rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
}

function feedbackTone(message: string): "warning" | "error" | "success" | "danger" | "info" {
  if (/could not|failed|unable|error|cannot/i.test(message)) return "error";
  if (/deleted|removed/i.test(message)) return "danger";
  if (/linked records|add an email address|before sending|adjust the allocation/i.test(message)) return "warning";
  if (/saved|approved|emailed|sent to|recorded|imported|updated/i.test(message)) return "success";
  return "info";
}

const feedbackToneClasses = {
  warning: "bg-orange-400/10 text-orange-300",
  error: "bg-red-400/10 text-red-300",
  success: "bg-emerald-400/10 text-emerald-300",
  danger: "bg-red-400/10 text-red-300",
  info: "bg-sky-400/10 text-sky-300",
} satisfies Record<ReturnType<typeof feedbackTone>, string>;

function parseInvoiceServiceBreakdown(value: string | undefined): InvoiceServiceLine[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((line): line is InvoiceServiceLine => Boolean(line) && typeof line === "object" && typeof line.category === "string" && typeof line.amount === "string");
  } catch {
    return [];
  }
}

function proposalPdfLines(proposal: Proposal, client: Client | undefined, milestones: Milestone[]) {
  const included = proposal.milestoneIds.map((id) => milestones.find((milestone) => milestone.id === id)).filter((item): item is Milestone => Boolean(item));
  return ["RELVO · SERVICE PROPOSAL", "", `Prepared for: ${client?.name ?? "Client"}`, `Contact: ${client?.contact || "—"}`, `Proposal: ${proposal.title}`, `Version: ${proposal.version || 1}`, "", "PROJECT MILESTONES", ...included.flatMap((milestone, index) => [`${index + 1}. ${milestone.name}`, `   Due: ${milestone.dueDate || "To be agreed"} · Amount: ${currency.format(Number(proposal.milestoneAmounts[milestone.id] ?? milestone.amount) || 0)}`]), `Total project commitment: ${currency.format(Number(proposal.amount) || 0)}`, "", `Valid until: ${proposal.validUntil || "—"}`, "", "SCOPE", proposal.scope || "No scope added.", "", "PAYMENT TERMS", proposal.terms || "Invoices are issued separately for each milestone.", "", "To accept, reply to this email. Thank you for considering Relvo."];
}

function invoicePdfLines(invoice: Invoice, client?: Client, projectName?: string, milestoneName?: string, proposalTitle?: string) {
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

function downloadPdf(filename: string, contentLines: string[]) {
  const url = URL.createObjectURL(buildPdf(contentLines));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${filename.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "relvo-document"}.pdf`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function previewPdf(contentLines: string[]) {
  const url = URL.createObjectURL(buildPdf(contentLines));
  window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function makePdfAttachment(filename: string, contentLines: string[]) {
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

function today() {
  return new Date().toISOString().slice(0, 10);
}

function plusDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export default function AosApp() {
  const [configured, setConfigured] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [dataReady, setDataReady] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [data, setData] = useState<AosData>(emptyAosData);
  const [activePage, setActivePage] = useState<WorkflowPage>("dashboard");
  const [dashboardDateTime, setDashboardDateTime] = useState("");
  const [invoiceProjectFilter, setInvoiceProjectFilter] = useState("");
  const [milestoneProjectId, setMilestoneProjectId] = useState("");
  const [editor, setEditor] = useState<EditorState>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [emailBusyId, setEmailBusyId] = useState("");
  const [query, setQuery] = useState("");
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 10_000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    const format = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
    const update = () => setDashboardDateTime(format.format(new Date()));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/aos/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((result: { configured?: boolean; authenticated?: boolean }) => {
        if (!active) return;
        setConfigured(Boolean(result.configured));
        if (result.authenticated) {
          setAuthenticated(true);
          void loadWorkspaceData()
            .then((savedData) => { if (active) { setData(savedData); setDataReady(true); setStorageError(""); } })
            .catch((error: unknown) => { if (active) setStorageError(error instanceof Error ? error.message : "Could not open hosted storage."); });
        }
        else setAuthenticated(false);
      })
      .catch(() => { if (active) setConfigured(false); })
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authenticated || !dataReady) return;
    const snapshot = data;
    const timer = window.setTimeout(() => {
      saveQueue.current = saveQueue.current.catch(() => undefined).then(async () => {
        await saveWorkspaceData(snapshot);
        setStorageError("");
      }).catch((error: unknown) => {
        setStorageError(error instanceof Error ? error.message : "Could not save the hosted workspace.");
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [authenticated, dataReady, data]);

  const collected = total(data.invoices.filter((invoice) => invoice.status === "Paid"));
  const outstanding = total(data.invoices.filter((invoice) => invoice.status !== "Paid"));
  const totalCosts = total(data.expenses);
  const currentClient = (id: string) => data.clients.find((client) => client.id === id);

  const filteredRecords = useMemo(() => {
    const key = query.trim().toLowerCase();
    if (!key) return null;
    const matches = (...values: unknown[]) => values.some((value) => JSON.stringify(value ?? "").toLowerCase().includes(key));
    const projectFor = (id: string) => data.projects.find((project) => project.id === id);
    const clientFor = (id: string) => data.clients.find((client) => client.id === id);
    const milestoneFor = (id: string) => data.milestones.find((milestone) => milestone.id === id);
    const proposalForMilestone = (id: string) => data.proposals.filter((proposal) => proposal.milestoneIds.includes(id) || proposal.milestoneId === id);
    return {
      clients: data.clients.filter((row) => matches(row)),
      projects: data.projects.filter((row) => matches(row, clientFor(row.clientId))),
      milestones: data.milestones.filter((row) => matches(row, projectFor(row.projectId), clientFor(projectFor(row.projectId)?.clientId ?? ""), proposalForMilestone(row.id))),
      proposals: data.proposals.filter((row) => matches(row, projectFor(row.projectId), clientFor(row.clientId), row.milestoneIds.map(milestoneFor))),
      invoices: data.invoices.filter((row) => matches(row, projectFor(row.projectId), clientFor(row.clientId), milestoneFor(row.milestoneId), data.proposals.find((proposal) => proposal.id === row.proposalId))),
      expenses: data.expenses.filter((row) => matches(row)),
    };
  }, [data, query]);
  const hasInvoiceReadyMilestones = data.milestones.some((milestone) => (!invoiceProjectFilter || milestone.projectId === invoiceProjectFilter) && !data.invoices.some((invoice) => invoice.milestoneId === milestone.id) && data.proposals.some((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(milestone.id) || proposal.milestoneId === milestone.id)));

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const response = await fetch("/aos/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Sign in failed.");
      setAuthenticated(true);
      setPassword("");
      try {
        const savedData = await loadWorkspaceData();
        setData(savedData);
        setDataReady(true);
        setStorageError("");
      } catch (error) {
        setStorageError(error instanceof Error ? error.message : "Could not open hosted storage.");
      }
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Sign in failed.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function signOut() {
    await fetch("/aos/api/auth/logout", { method: "POST" });
    setAuthenticated(false);
    setDataReady(false);
    setStorageError("");
    setData(emptyAosData());
    setActivePage("dashboard");
  }

  function openEditor(kind: EditorKind, id?: string, prefill?: Record<string, string>) {
    setEditor({ kind, id, prefill });
  }

  function saveRecord(kind: EditorKind, id: string | undefined, values: Record<string, string>) {
    if (kind === "proposals" && id && data.proposals.some((proposal) => proposal.id === id && proposal.status === "Approved")) {
      setNotice("Approved proposals can’t be edited. Create a new project and proposal for additional work.");
      return;
    }
    const newProjectBase = kind === "projects" && !id ? { id: makeId(), createdAt: new Date().toISOString() } : undefined;
    setData((current) => {
      const existing = id ? current[kind].find((item) => item.id === id) : undefined;
      if (kind === "proposals" && existing && (existing as Proposal).status === "Approved") return current;
      const base = recordBase(existing ?? newProjectBase);
      const updated: AosData = { ...current };

      if (kind === "clients") {
        const client: Client = { ...base, name: (values.name ?? "").trim(), contact: (values.contact ?? "").trim(), email: (values.email ?? "").trim(), phone: (values.phone ?? "").trim(), country: (values.country ?? "").trim(), notes: (values.notes ?? "").trim() };
        updated.clients = upsert(current.clients, client);
      } else if (kind === "projects") {
        const prior = existing as Project | undefined;
        const project: Project = { ...base, name: (values.name ?? "").trim(), clientId: values.clientId, service: (values.service ?? "").trim(), status: prior?.status ?? "Planning", startDate: values.startDate ?? "", dueDate: values.dueDate ?? "" };
        updated.projects = upsert(current.projects, project);
      } else if (kind === "proposals") {
        const prior = existing as Proposal | undefined;
        const revise = prior?.status === "Sent";
        const project = current.projects.find((item) => item.id === values.projectId);
        const projectMilestones = current.milestones.filter((milestone) => milestone.projectId === project?.id);
        if (!project || project.clientId !== values.clientId || !projectMilestones.length) return current;
        const milestoneAmounts = Object.fromEntries(projectMilestones.map((milestone) => [milestone.id, values[`milestoneAmount:${milestone.id}`] || milestone.amount || "0"]));
        const proposal: Proposal = { ...base, title: (values.title ?? "").trim(), clientId: project.clientId, version: (prior?.version ?? 0) + (revise ? 1 : 0), projectId: project.id, milestoneId: "", milestoneIds: projectMilestones.map((milestone) => milestone.id), milestoneAmounts, amount: String(Object.values(milestoneAmounts).reduce((sum, amount) => sum + (Number(amount) || 0), 0)), scope: (values.scope ?? "").trim(), terms: (values.terms ?? "").trim(), validUntil: values.validUntil ?? "", dueDate: "", status: revise ? "Draft" : (values.status || "Draft") as Proposal["status"] };
        updated.proposals = upsert(current.proposals, proposal);
        if (proposal.status === "Approved") {
          updated.milestones = updated.milestones.map((milestone) => proposal.milestoneIds.includes(milestone.id) ? { ...milestone, amount: proposal.milestoneAmounts[milestone.id] ?? milestone.amount } : milestone);
        }
      } else if (kind === "invoices") {
        const milestone = current.milestones.find((item) => item.id === values.milestoneId);
        const project = current.projects.find((item) => item.id === milestone?.projectId);
        const approvedProposal = milestone && current.proposals.find((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(milestone.id) || proposal.milestoneId === milestone.id));
        if (!milestone || !project || !approvedProposal || !current.clients.some((client) => client.id === project.clientId)) return current;
        if (milestone && current.invoices.some((item) => item.milestoneId === milestone.id)) return current;
        const invoice: Invoice = {
          ...base,
          number: (values.number ?? "").trim() || `REL-${new Date().getFullYear()}-${String(current.invoices.length + 1).padStart(4, "0")}`,
          proposalId: "", projectId: project.id, milestoneId: milestone.id, clientId: project.clientId,
          amount: values.amount || milestone.amount || "0", serviceBreakdown: parseInvoiceServiceBreakdown(values.serviceBreakdown), issueDate: values.issueDate || today(), dueDate: values.dueDate ?? "",
          status: (values.status || "Draft") as Invoice["status"], paidDate: "", invoiceSentAt: "", receiptSentAt: "",
        };
        updated.invoices = upsert(current.invoices, invoice);
      } else {
        const expense: Expense = { ...base, name: (values.name ?? "").trim(), category: (values.category ?? "").trim(), amount: values.amount || "0", date: values.date || today(), notes: (values.notes ?? "").trim() };
        updated.expenses = upsert(current.expenses, expense);
      }
      return updated;
    });
    setEditor(null);
    if (newProjectBase) setMilestoneProjectId(newProjectBase.id);
    setNotice(kind === "proposals" ? "Proposal saved. Preview it, download the PDF, or send it to your client." : kind === "invoices" ? "Milestone invoice saved. Preview the PDF or send it to your client." : `${kind === "expenses" ? "Expense" : singular[kind]} saved.`);
  }

  function saveProjectMilestones(projectId: string, rows: { id?: string; name: string; dueDate: string; amount: string; deliveryStatus: Milestone["deliveryStatus"] }[]) {
    if (data.proposals.some((proposal) => proposal.projectId === projectId && proposal.status === "Approved")) {
      setNotice("This project already has an approved proposal. Create a new project to add more milestones.");
      return;
    }
    const existingRows = data.milestones.filter((item) => item.projectId === projectId);
    const submittedRows = rows.filter((row) => row.name.trim());
    const scheduleChanged = existingRows.length !== submittedRows.length || submittedRows.some((row) => {
      const prior = existingRows.find((item) => item.id === row.id);
      return !prior || prior.name !== row.name.trim() || prior.dueDate !== row.dueDate || prior.amount !== (row.amount || "0");
    });
    const sentProposalNeedsReview = scheduleChanged && data.proposals.some((proposal) => proposal.projectId === projectId && proposal.status === "Sent");
    setData((current) => {
      const project = current.projects.find((item) => item.id === projectId);
      if (!project) return current;
      if (current.proposals.some((proposal) => proposal.projectId === projectId && proposal.status === "Approved")) return current;
      const existing = current.milestones.filter((item) => item.projectId === projectId);
      const invoices = current.invoices;
      const milestoneIsLocked = (milestoneId: string) => invoices.some((invoice) => invoice.milestoneId === milestoneId) || current.proposals.some((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(milestoneId) || proposal.milestoneId === milestoneId));
      const submittedIds = new Set(rows.flatMap((row) => row.id ? [row.id] : []));
      const retainedLinked = existing.filter((item) => milestoneIsLocked(item.id) && !submittedIds.has(item.id));
      const updatedRows = rows.map((row) => {
        const prior = existing.find((item) => item.id === row.id);
        const linked = prior && milestoneIsLocked(prior.id);
        return { ...recordBase(prior), projectId, name: row.name.trim(), dueDate: linked ? prior.dueDate : row.dueDate, amount: linked ? prior.amount : row.amount || "0", deliveryStatus: row.deliveryStatus || prior?.deliveryStatus || "Planned" } satisfies Milestone;
      }).filter((row) => row.name);
      const updatedIds = new Set(updatedRows.map((item) => item.id));
      const otherProjects = current.milestones.filter((item) => item.projectId !== projectId);
      const milestones = [...otherProjects, ...updatedRows, ...retainedLinked.filter((item) => !updatedIds.has(item.id))];
      const projectMilestones = milestones.filter((milestone) => milestone.projectId === projectId);
      const proposals = current.proposals.map((proposal) => {
        if (proposal.projectId !== projectId || (proposal.status !== "Draft" && proposal.status !== "Sent")) return proposal;
        const milestoneIds = projectMilestones.map((milestone) => milestone.id);
        const milestoneAmounts = Object.fromEntries(projectMilestones.map((milestone) => [milestone.id, proposal.milestoneAmounts[milestone.id] ?? milestone.amount]));
        const amount = String(Object.values(milestoneAmounts).reduce((sum, milestoneAmount) => sum + (Number(milestoneAmount) || 0), 0));
        const needsReview = scheduleChanged && proposal.status === "Sent";
        return { ...proposal, milestoneId: "", milestoneIds, milestoneAmounts, amount, ...(needsReview ? { status: "Draft" as const, version: proposal.version + 1 } : {}) };
      });
      return { ...current, milestones, proposals, projects: syncProjectPaymentStatus(current.projects, milestones, current.invoices, projectId) };
    });
    setNotice(sentProposalNeedsReview ? "Milestones saved. The updated proposal is back in draft for review before sending again." : "Project milestones saved. Create the project proposal with the full schedule, then invoice each milestone separately.");
  }

  function approveProposal(proposal: Proposal) {
    setData((current) => {
      const milestones = current.milestones.map((milestone) => proposal.milestoneIds.includes(milestone.id) ? { ...milestone, amount: proposal.milestoneAmounts[milestone.id] ?? milestone.amount } : milestone);
      const acceptedProjects = current.projects.map((project) => project.id === proposal.projectId ? { ...project, status: "In progress" as const } : project);
      return {
        ...current,
        proposals: current.proposals.map((item) => item.id === proposal.id ? { ...item, status: "Approved" } : item),
        milestones,
        projects: syncProjectPaymentStatus(acceptedProjects, milestones, current.invoices, proposal.projectId),
      };
    });
    setNotice("Proposal approved. The agreed amounts are now reflected on every included milestone. Create and send invoices per milestone.");
    setActivePage("invoices");
  }

  function updateProposalStatus(proposal: Proposal, status: Proposal["status"]) {
    if (status === "Approved") return approveProposal(proposal);
    setData((current) => ({ ...current, proposals: current.proposals.map((item) => item.id === proposal.id ? { ...item, status } : item) }));
  }

  async function sendProposalEmail(proposal: Proposal) {
    const client = currentClient(proposal.clientId);
    if (!client?.email) { setNotice("Add an email address to the client before sending this proposal."); return; }
    setEmailBusyId(proposal.id);
    setNotice("");
    try {
      const response = await fetch("/aos/api/invoices/email", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "proposal", recipient: client.email, clientName: client.contact || client.name, title: proposal.title, version: proposal.version, amount: proposal.amount, scope: proposal.scope, terms: proposal.terms, validUntil: proposal.validUntil, attachment: await makePdfAttachment(`Proposal-${proposal.title}`, proposalPdfLines(proposal, client, data.milestones)) }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Proposal email could not be sent.");
      setData((current) => ({ ...current, proposals: current.proposals.map((item) => item.id === proposal.id ? { ...item, status: "Sent" } : item) }));
      setNotice(`Proposal emailed to ${client.email}.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Proposal email could not be sent."); }
    finally { setEmailBusyId(""); }
  }

  async function sendInvoiceEmail(invoice: Invoice, action: "invoice" | "receipt") {
    const client = currentClient(invoice.clientId);
    const proposal = data.proposals.find((item) => item.id === invoice.proposalId);
    const project = data.projects.find((item) => item.id === invoice.projectId);
    const milestone = data.milestones.find((item) => item.id === invoice.milestoneId);
    if (!client?.email) {
      setNotice("Add an email address to this client before sending the invoice or receipt.");
      return;
    }
    setEmailBusyId(invoice.id);
    setNotice("");
    try {
      const attachment = action === "invoice" ? await makePdfAttachment(`Invoice-${invoice.number}`, invoicePdfLines(invoice, client, project?.name, milestone?.name, proposal?.title)) : undefined;
      const response = await fetch("/aos/api/invoices/email", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action, recipient: client.email, clientName: client.contact || client.name,
          invoiceNumber: invoice.number, amount: invoice.amount,
          issueDate: invoice.issueDate, dueDate: invoice.dueDate, paidDate: invoice.paidDate || today(),
          projectName: project?.name ?? proposal?.title ?? "Service", milestoneName: milestone?.name ?? "Agreed scope",
          serviceBreakdown: invoice.serviceBreakdown,
          attachment,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Email could not be sent.");
      const sentAt = new Date().toISOString();
      setData((current) => ({
        ...current,
        invoices: current.invoices.map((item) => item.id === invoice.id
          ? action === "invoice" ? { ...item, status: "Sent", invoiceSentAt: sentAt } : { ...item, receiptSentAt: sentAt }
          : item),
      }));
      setNotice(action === "invoice" ? `Invoice sent to ${client.email}.` : `Payment receipt sent to ${client.email}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Email could not be sent.");
    } finally {
      setEmailBusyId("");
    }
  }

  function markInvoicePaid(invoice: Invoice) {
    const paidDate = today();
    setData((current) => {
      const invoices = current.invoices.map((item) => item.id === invoice.id ? { ...item, status: "Paid" as const, paidDate } : item);
      return { ...current, invoices, projects: syncProjectPaymentStatus(current.projects, current.milestones, invoices, invoice.projectId) };
    });
    setNotice("Payment recorded. Sending the receipt email…");
    void sendInvoiceEmail({ ...invoice, status: "Paid", paidDate }, "receipt");
  }

  function deleteRecord(kind: EditorKind, id: string) {
    const protectedByChild = kind === "clients" ? data.projects.some((item) => item.clientId === id) || data.proposals.some((item) => item.clientId === id)
      : kind === "projects" ? data.milestones.some((item) => item.projectId === id)
        : kind === "proposals" ? data.invoices.some((item) => item.proposalId === id)
          : false;
    if (protectedByChild) {
      setNotice(`This ${singular[kind].toLowerCase()} has linked records. Remove or move those records first.`);
      return;
    }
    if (!window.confirm(`Delete this ${singular[kind].toLowerCase()}? This cannot be undone.`)) return;
    setData((current) => {
      const next = { ...current, [kind]: current[kind].filter((item) => item.id !== id) };
      if (kind === "invoices") {
        const deletedInvoice = current.invoices.find((invoice) => invoice.id === id);
        if (deletedInvoice) next.projects = syncProjectPaymentStatus(current.projects, current.milestones, next.invoices, deletedInvoice.projectId);
      }
      return next;
    });
    setNotice(`${singular[kind]} deleted.`);
  }

  function downloadBackup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), data }, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `relvo-aos-backup-${today()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function importBackup(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as { data?: Record<string, unknown> };
        if (!parsed.data) throw new Error("This file is not a Relvo AOS backup.");
        setData(normalizeAosData(parsed.data));
        setNotice("Workspace backup imported.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not import this backup.");
      }
    };
    reader.readAsText(file);
  }

  if (checkingSession) return <h4 className="grid min-h-screen place-items-center bg-[#07100d] text-base font-[600] text-primary/95 tracking-wider">Opening private workspace…</h4>;
  if (!authenticated) return <Login configured={configured} username={username} password={password} error={loginError} busy={loginBusy} setUsername={setUsername} setPassword={setPassword} onSubmit={signIn} />;
  if (!dataReady && storageError) return <main className="grid min-h-screen place-items-center bg-[#07100d] px-5 text-white"><div className="max-w-xl rounded-3xl border border-red-400/20 bg-white/[.03] p-7"><h1 className="text-2xl font-semibold">Private storage isn’t connected</h1><p className="mt-3 text-base leading-relaxed text-white/65">AOS can’t open your hosted database yet, so it has stopped before showing or saving workspace data.</p><p role="alert" className="mt-4 text-sm text-red-300">{storageError}</p><div className="mt-6 flex gap-3"><button onClick={() => { setStorageError(""); void loadWorkspaceData().then((savedData) => { setData(savedData); setDataReady(true); }).catch((error: unknown) => setStorageError(error instanceof Error ? error.message : "Could not open hosted storage.")); }} className="cursor-pointer rounded-xl bg-[#bbff00] px-4 py-3 text-sm font-semibold text-[#07100d]">Retry connection</button><button onClick={() => void signOut()} className="cursor-pointer rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-white/70">Sign out</button></div></div></main>;
  if (!dataReady) return <h4 className="grid min-h-screen place-items-center bg-[#07100d] text-base font-[600] text-primary/95 tracking-wider">Loading private workspace…</h4>;

  const filtered = filteredRecords;

  return (
    <main id="aos-workspace" className="min-h-screen relative bg-secondary text-white bg-secondary">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage: `linear-gradient(rgb(187 255 0 / 7%) 1px, transparent 1px), linear-gradient(90deg, rgb(187 255 0 / 7%) 1px, transparent 1px)`,
          backgroundSize: "3px 3px",
        }}
      />
      <div aria-hidden="true" className="pointer-events-none fixed z-1 left-0 top-0 h-[300px] w-[800px] rounded-full bg-primary/3 sm:h-[420px] sm:blur-[140px]" />
      <div aria-hidden="true" className="pointer-events-none fixed z-1 left-auto right-0 bottom-0 h-[300px] w-[800px] rounded-full bg-primary/5 sm:h-[420px] sm:blur-[140px]" />
      <div className="relative flex min-h-screen">
        {mobileNavOpen && <button aria-label="Close navigation" className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={() => setMobileNavOpen(false)} />}
        <aside className={`fixed inset-y-0 left-0 z-50 flex w-[258px] flex-col bg-primary/3 backdrop-blur-[50px] px-4 py-5 transition-transform shadow-xl lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobileNavOpen ? "translate-x-0" : "-translate-x-full"}`}>
          <div className="mb-8 flex items-center justify-between px-2">
            <div className="flex items-center justify-center gap-3">
              <Image src="/img/elements/mainLogo.webp" alt="Relvo" width={150} height={42} loading="eager" fetchPriority="high"
                style={{ width: "auto", height: "auto", maxWidth: "min(42vw, 150px)" }} />
            </div>
            <button className="grid size-9 place-items-center rounded-lg text-white/55 hover:bg-white/5 lg:hidden"
              aria-label="Close menu" onClick={() => setMobileNavOpen(false)}><X size={18} />
            </button>
          </div>
          <nav className="flex-1 space-y-1 overflow-y-auto">
            {WORKFLOW_PAGES.map((page) => {
              const Icon = pageIcons[page.id];
              return <button key={page.id} onClick={() => { setActivePage(page.id); setQuery(""); setMobileNavOpen(false); }} aria-current={activePage === page.id ? "page" : undefined}
                className={`group flex min-h-12 w-full cursor-pointer items-center gap-2 px-1 text-left text-[14px] font-[600] tracking-[.8px] transition ${activePage === page.id ? "bg-[#bbff00]/10 text-[#bbff00]" : "text-white/65 bg-secondary hover:bg-secondary/65 hover:text-white"}`}><span className={`grid size-10 shrink-0 place-items-center rounded-full ${activePage === page.id ? "bg-primary/20 text-primary" : "bg-primary/10 text-white/60 group-hover:text-white"}`}><Icon size={18} strokeWidth={1.65} /></span><span>{page.label}</span></button>;
            })}
          </nav>
          <div className="mt-5 pt-4"><p className="px-3 text-sm font-semibold text-white/30 text-center tracking-wide">Owner Workspace</p>
            <button onClick={signOut} className="group mt-2 flex min-h-12 w-full cursor-pointer items-center gap-2 bg-secondary px-1 text-[14px] font-[600] text-white/70 transition-all duration-200 ease-in-out tracking-[.65px] hover:bg-secondary/75 hover:text-red-500"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-white/70 group-hover:text-red-500 group-hover:bg-red-500/20 transition-all duration-200 ease-in-out"><LogOut size={17} /></span>Sign Out</button></div>
        </aside>
        <div className="relative min-w-0 flex-1">
          <header className="sticky top-0 z-100 flex h-[72px] items-center justify-between bg-primary/5 border-b border-primary/1 px-4 backdrop-blur-[100px] sm:px-4 lg:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <button className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 text-white/75 lg:hidden" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={19} /></button>
              <div className="min-w-0">
                <p className="truncate text-[18px] font-[500] tracking-wide">{WORKFLOW_PAGES.find((page) => page.id === activePage)?.label}</p>
                <p className="hidden truncate text-sm font-[600] tracking-[.35px] text-white/60 sm:block">Relvo · Private workspace</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <label className="hidden h-12 w-[min(42vw,420px)] items-center gap-2 rounded-full border border-white/0 ps-1 pe-4 text-white/75 transition focus-within:border-primary/25 md:flex bg-secondary">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-white">
                  <Search size={20} strokeWidth={1.65} />
                </span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search here" className="w-full text-[14px] font-[600] tracking-[.8px] text-white outline-none placeholder:text-primary/40" />
              </label>
            </div>
          </header>
          <div className="relative mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-10">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h4 className="text-[47px] leading-[60px] font-[200] tracking-wide">{pageTitle[activePage]}</h4>
                <p className="max-w-5xl text-[20px] font-[400] leading-relaxed text-white/65 tracking-wide">{WORKFLOW_PAGES.find((page) => page.id === activePage)?.description}</p>
              </div>
              <div className="flex w-full flex-wrap items-end justify-end gap-3 sm:w-auto">
                {activePage === "dashboard" && <time className="uppercase inline-flex rounded-full px-4 py-1 text-[14px] font-[600] tracking-wider bg-[#bbff00]/10 text-white/80">{dashboardDateTime}</time>}
                <label className="flex h-10 w-full min-w-[190px] items-center gap-2 rounded-xl border border-white/10 px-3 text-white/40 md:hidden sm:w-[220px]">
                  <Users size={15} />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search records" className="w-full bg-transparent text-base font-semibold text-white outline-none placeholder:text-white/35" />
                </label>
                {activePage === "invoices" ?
                  <div className="flex h-12 w-full items-center justify-end gap-2 sm:w-auto">
                    <ProjectFilterMenu projects={data.projects} value={invoiceProjectFilter} onChange={setInvoiceProjectFilter} />
                    <AddButton onClick={() => document.getElementById("aos-ready-invoices")?.scrollIntoView({ behavior: "smooth", block: "start" })} disabled={!hasInvoiceReadyMilestones}>
                      Create invoice
                    </AddButton>
                  </div> : <>{activePage === "clients" &&
                    <AddButton onClick={() => openEditor("clients")} disabled={!canCreate("clients", data)}>
                      Add client
                    </AddButton>}{activePage === "projects" &&
                      <AddButton onClick={() => openEditor("projects")} disabled={!canCreate("projects", data)}>
                        New project
                      </AddButton>}{activePage === "proposals" &&
                        <AddButton onClick={() => openEditor("proposals")} disabled={!canCreate("proposals", data)}>
                          Create proposal
                        </AddButton>}{activePage === "account" &&
                          <AddButton onClick={() => openEditor("expenses")}>
                            Add expense
                          </AddButton>}</>
                }
              </div>
            </div>
            {storageError &&
              <div role="alert" className={`mb-5 flex items-center justify-between gap-3 rounded-full px-4 pe-2 py-2 text-sm font-semibold ${feedbackToneClasses.error}`}>
                <span className="min-w-0 flex-1">Cloud save failed: {storageError} Your latest changes are only in this open session until they save.</span>
                <button onClick={() => { const snapshot = data; setStorageError(""); void saveWorkspaceData(snapshot).catch((error: unknown) => setStorageError(error instanceof Error ? error.message : "Could not save the hosted workspace.")); }} className="shrink-0 cursor-pointer rounded-full bg-red-400/10 px-3 py-1.5 text-sm font-semibold text-red-200 transition hover:bg-red-400/20">Retry save</button>
              </div>
            }
            {notice && (() => {
              const tone = feedbackTone(notice);
              return <div role={tone === "error" ? "alert" : "status"} className={`mb-5 flex items-center justify-between gap-3 rounded-full px-4 pe-2 py-2 text-sm font-semibold ${feedbackToneClasses[tone]}`}>
                <span className="min-w-0 flex-1">{notice}</span>
                <button onClick={() => setNotice("")} aria-label="Dismiss notice" className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-white/[.06] text-current transition hover:bg-white/[.12]">
                  <X size={20} />
                </button>
              </div>;
            })()}
            {activePage === "dashboard" && <DashboardPage data={data} collected={collected} outstanding={outstanding} costs={totalCosts} onNavigate={setActivePage} />}
            {activePage === "clients" &&
              <ClientsPage clients={filtered?.clients ?? data.clients} onAddProject={(clientId) => { setActivePage("projects"); openEditor("projects", undefined, clientId ? { clientId } : undefined); }} onEdit={(id) => openEditor("clients", id)} onDelete={(id) => deleteRecord("clients", id)} onNext={() => setActivePage("projects")} />
            }
            {activePage === "projects" &&
              <ProjectsPage rows={filtered?.projects ?? data.projects} clientName={(id) => currentClient(id)?.name ?? "Unknown client"} milestoneCount={(id) => data.milestones.filter((milestone) => milestone.projectId === id).length} hasApprovedProposal={(id) => data.proposals.some((proposal) => proposal.projectId === id && proposal.status === "Approved")} onEdit={(id) => openEditor("projects", id)} onDelete={(id) => deleteRecord("projects", id)} onManageMilestones={(project) => setMilestoneProjectId(project.id)} onAddProposal={(project) => { setActivePage("proposals"); openEditor("proposals", undefined, { clientId: project.clientId, projectId: project.id, title: project.name }); }} onNext={() => { const project = data.projects[0]; if (project) setMilestoneProjectId(project.id); }} />
            }
            {activePage === "proposals" &&
              <ProposalsPage data={data} rows={filtered?.proposals ?? data.proposals} clientName={(proposal) => currentClient(proposal.clientId)?.name ?? "Unknown client"} busyId={emailBusyId} onSend={(proposal) => void sendProposalEmail(proposal)} onPreview={(proposal) => previewPdf(proposalPdfLines(proposal, currentClient(proposal.clientId), data.milestones))} onDownload={(proposal) => downloadPdf(`Proposal-${proposal.title}`, proposalPdfLines(proposal, currentClient(proposal.clientId), data.milestones))} onEdit={(id) => openEditor("proposals", id)} onDelete={(id) => deleteRecord("proposals", id)} onStatus={updateProposalStatus} />
            }
            {activePage === "invoices" &&
              <InvoicesPage rows={filtered?.invoices ?? data.invoices} projectFilter={invoiceProjectFilter} milestones={data.milestones} proposals={data.proposals} invoiceFor={(id) => data.invoices.find((invoice) => invoice.milestoneId === id)} clientName={(id) => currentClient(id)?.name ?? "Unknown client"} projectName={(id) => data.projects.find((project) => project.id === id)?.name ?? "Service"} milestoneName={(id) => data.milestones.find((milestone) => milestone.id === id)?.name ?? "—"} busyId={emailBusyId} onCreateInvoice={(milestone) => openEditor("invoices", undefined, { milestoneId: milestone.id, amount: milestone.amount, dueDate: milestone.dueDate || plusDays(14) })} onSend={(invoice, action) => void sendInvoiceEmail(invoice, action)} onMarkPaid={markInvoicePaid} onDelete={(id) => deleteRecord("invoices", id)} onPreview={(invoice) => previewPdf(invoicePdfLines(invoice, currentClient(invoice.clientId), data.projects.find((project) => project.id === invoice.projectId)?.name, data.milestones.find((milestone) => milestone.id === invoice.milestoneId)?.name, data.proposals.find((proposal) => proposal.id === invoice.proposalId)?.title))} onDownload={(invoice) => downloadPdf(`Invoice-${invoice.number}`, invoicePdfLines(invoice, currentClient(invoice.clientId), data.projects.find((project) => project.id === invoice.projectId)?.name, data.milestones.find((milestone) => milestone.id === invoice.milestoneId)?.name, data.proposals.find((proposal) => proposal.id === invoice.proposalId)?.title))} />
            }
            {activePage === "account" &&
              <AccountPage data={data} collected={collected} outstanding={outstanding} costs={totalCosts} onDownload={downloadBackup} onImport={importBackup} onNavigate={setActivePage} />
            }
            {activePage === "statements" &&
              <StatementsPage data={filtered ? { ...data, invoices: filtered.invoices, expenses: filtered.expenses } : data} />
            }
          </div>
        </div>
      </div>
      {editor &&
        <RecordEditor key={`${editor.kind}-${editor.id ?? "new"}`} kind={editor.kind} id={editor.id} prefill={editor.prefill} data={data} onClose={() => setEditor(null)} onSave={(values) => saveRecord(editor.kind, editor.id, values)} />
      }
      {milestoneProjectId &&
        <ProjectMilestonesModal key={milestoneProjectId} data={data} projectId={milestoneProjectId} onClose={() => setMilestoneProjectId("")} onSave={(projectId, rows) => { saveProjectMilestones(projectId, rows); setMilestoneProjectId(""); }} />
      }
    </main>
  );
}

const singular: Record<EditorKind, string> = { clients: "Client", projects: "Project", proposals: "Proposal", invoices: "Invoice", expenses: "Expense" };
const pageTitle: Record<WorkflowPage, string> = { dashboard: "Dashboard", clients: "Clients", projects: "Projects", proposals: "Proposals & Revisions", invoices: "Invoices & Payments", account: "Account & Cash Flow", statements: "Statements" };

function upsert<T extends { id: string }>(rows: T[], item: T): T[] {
  return rows.some((row) => row.id === item.id) ? rows.map((row) => row.id === item.id ? item : row) : [item, ...rows];
}

function syncProjectPaymentStatus(projects: Project[], milestones: Milestone[], invoices: Invoice[], ...projectIds: (string | undefined)[]): Project[] {
  const affected = new Set(projectIds.filter(Boolean));
  return projects.map((project) => {
    if (!affected.has(project.id)) return project;
    const children = milestones.filter((milestone) => milestone.projectId === project.id);
    const fullyPaid = children.length > 0 && children.every((milestone) => invoices.some((invoice) => invoice.milestoneId === milestone.id && invoice.status === "Paid"));
    if (fullyPaid) return { ...project, status: "Done" };
    return project.status === "Done" ? { ...project, status: "In progress" } : project;
  });
}

function canCreate(page: WorkflowPage, data: AosData) {
  if (page === "projects") return data.clients.length > 0;
  if (page === "proposals") return data.milestones.length > 0;
  return page === "clients";
}

function Login({ configured, username, password, error, busy, setUsername, setPassword, onSubmit }: { configured: boolean; username: string; password: string; error: string; busy: boolean; setUsername: (value: string) => void; setPassword: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#07100d] px-5 py-12 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage: "radial-gradient(circle at 1px 1px, rgb(187 255 0 / 10%) .7px, transparent 1px)",
          backgroundSize: "3px 3px"
        }}
      />
      <div aria-hidden="true" className="pointer-events-none absolute z-1 right-1/2 top-0 size-[34rem] rounded-full bg-primary/[0.055] blur-[110px]"></div>
      <div aria-hidden="true" className="pointer-events-none absolute z-1 left-1/2 top-1/2 size-[34rem] rounded-full bg-primary/[0.055] blur-[110px]"></div>
      <section className="relative z-10 w-full max-w-[440px] rounded-[38px] bg-primary/2 p-6 shadow-2xl backdrop-blur-xl sm:p-13">
        <div className="mb-3 mx-auto flex justify-center items-center gap-3">
          <Image src="/img/elements/mainLogo.webp" alt="Relvo" width={250} height={70} loading="eager" fetchPriority="high"
            style={{ width: "auto", height: "auto", maxWidth: "min(70vw, 250px)" }} />
        </div>
        <h4 className="text-4xl font-light tracking-tight text-center">Sign In</h4>
        <p className="mt-2 text-[16px] font-[500] text-white/75 text-center tracking-[.5px]">A private workspace for Relvo owner</p>
        {!configured ?
          <div className="mt-7 rounded-2xl border border-amber-300/20 bg-amber-300/[.06] p-4 text-base font-semibold leading-relaxed text-amber-100/80">
            Configure
            <code>AOS_ADMIN_USERNAME</code>,
            <code>AOS_ADMIN_PASSWORD</code>,
            and a 32+ character
            <code>AOS_SESSION_SECRET</code>
            in the deployment environment to enable sign-in. See
            <code>src/app/aos/README.md</code>.
          </div> :
          <form onSubmit={onSubmit} className="mt-5 space-y-2">
            <label className="block text-[16px] font-[500] text-white tracking-[.5px]"><span className="ms-4">Username</span>
              <input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-white/10 bg-black/25 px-4 text-white outline-none focus:border-[#bbff00]/60" />
            </label>
            <label className="block text-[16px] font-[500] text-white tracking-[.5px]"><span className="ms-4">Password</span>
              <input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-12 w-full rounded-xl border border-white/10 bg-black/25 px-4 text-white outline-none focus:border-[#bbff00]/60" />
            </label>
            {error && <p role="alert" className="text-[18px] font-semibold text-red-300">{error}</p>}
            <button disabled={busy} className="mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary/90 px-4 font-[600] text-secondary disabled:opacity-60">
              {busy ? "Signing In…" : "Enter Workspace"}
              <ArrowUpRight size={18} />
            </button>
          </form>
        }
      </section>
    </main>
  )
}

function Panel({ title, subtitle, action, actionAbsolute = false, children, showHeading = true, id, titleClassName }: { title: string; subtitle?: string; action?: ReactNode; actionAbsolute?: boolean; children: ReactNode; showHeading?: boolean; id?: string; titleClassName?: string }) {
  return (
    <section id={id} className={`${actionAbsolute ? "relative" : ""} min-w-0`}>
      {showHeading &&
        <div className={`mb-5 flex flex-wrap items-center justify-between gap-3 ${actionAbsolute ? "xl:relative" : ""}`}>
          <div className={actionAbsolute ? "xl:w-full xl:pr-[620px]" : ""}>
            <h4 className={titleClassName ?? "text-xl font-semibold"}>{title}</h4>
            {subtitle &&
              <p className="max-w-5xl text-[17px] font-[500] leading-relaxed text-white/65 tracking-wide">{subtitle}</p>
            }
          </div>
          {action && <div className={actionAbsolute ? "xl:absolute xl:right-0 xl:top-0" : ""}>{action}</div>}
        </div>
      }{children}
    </section>
  )
}

function AddButton({ children, onClick, disabled = false, compact = false }: { children: ReactNode; onClick: () => void; disabled?: boolean; compact?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className={`group flex cursor-pointer items-center rounded-full bg-orange-400/15 backdrop-blur-[.55px] ps-1 font-[600] tracking-wide capitalize text-orange-300 transition-colors hover:text-orange-400 hover:bg-orange-400/20 disabled:cursor-not-allowed disabled:opacity-40 ${compact ? "min-h-9 gap-1 pe-3 text-[12px]" : "min-h-12 gap-2 pe-6 text-[14px]"}`}>
      <span className={`grid shrink-0 place-items-center rounded-full bg-orange-400/20 text-orange-300 group-hover:text-orange-400 ${compact ? "size-7" : "size-10"}`}><Plus size={compact ? 14 : 22} /></span>
      {children}
    </button>
  )
}

function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return (
    <div className="grid min-h-36 place-items-center py-8 text-center">
      <div>
        <p className="text-base font-semibold text-white/85">{title}</p>
        <p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-relaxed text-white/65">{detail}</p>
        {action &&
          <h4 className="mt-4 flex justify-center">{action}</h4>
        }
      </div>
    </div>
  )
}

function ProjectFilterMenu({ projects, value, onChange }: { projects: Project[]; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!anchor || !menu) return;
      const left = Math.max(12, Math.min(window.innerWidth - menu.offsetWidth - 12, anchor.right - menu.offsetWidth));
      const below = anchor.bottom + 8;
      const top = below + menu.offsetHeight <= window.innerHeight - 12 ? below : Math.max(12, anchor.top - menu.offsetHeight - 8);
      setPosition({ top, left });
    };
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  const options = [{ id: "", label: "All projects" }, ...projects.map((project) => ({ id: project.id, label: project.name }))];
  const selectedLabel = options.find((option) => option.id === value)?.label ?? "All projects";

  return <div className="relative inline-flex">
    <button ref={triggerRef} type="button" aria-label="Filter invoices by project" aria-haspopup="menu" aria-expanded={open} onClick={() => {
      if (!open) {
        const anchor = triggerRef.current?.getBoundingClientRect();
        if (anchor) setPosition({ top: anchor.bottom + 8, left: Math.max(12, anchor.right - 230) });
      }
      setOpen((current) => !current);
    }} className="flex h-12 w-full min-w-[176px] cursor-pointer items-center justify-between gap-3 rounded-full bg-sky-400/15 px-4 text-left text-sm font-semibold text-sky-100 transition-colors hover:bg-sky-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/50 sm:w-44">
      <span className="truncate">{selectedLabel}</span>
      <ChevronDown aria-hidden="true" size={16} className={`shrink-0 text-sky-300 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && typeof document !== "undefined" && createPortal(<div ref={menuRef} role="menu" aria-label="Filter invoices by project" style={{ position: "fixed", top: position.top, left: position.left, zIndex: 9999 }} className="flex max-h-[min(60vh,420px)] min-w-[230px] flex-col gap-1.5 overflow-y-auto rounded-[24px] border border-white/[.06] bg-secondary p-2 text-left shadow-xl shadow-black/40">
      {options.map((option) => <button key={option.id || "all-projects"} type="button" role="menuitemradio" aria-checked={value === option.id} onClick={() => { onChange(option.id); setOpen(false); }} className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-full px-4 text-left text-sm font-semibold capitalize transition-colors ${value === option.id ? "bg-sky-400/15 text-sky-200" : "bg-white/[.035] text-white/75 hover:bg-white/[.09] hover:text-white"}`}>
        <span className="truncate">{option.label}</span>{value === option.id && <Check size={15} className="shrink-0" />}
      </button>)}
    </div>, document.body)}
  </div>;
}

function RowActionMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!anchor || !menu) return;
      const left = Math.max(12, Math.min(window.innerWidth - menu.offsetWidth - 12, anchor.right - menu.offsetWidth));
      const below = anchor.bottom + 8;
      const top = below + menu.offsetHeight <= window.innerHeight - 12
        ? below
        : Math.max(12, anchor.top - menu.offsetHeight - 8);
      setPosition({ top, left });
    };
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  return <div className="relative inline-flex justify-end">
    <button ref={triggerRef} type="button" aria-label={`Actions for ${label}`} aria-haspopup="menu" aria-expanded={open} onClick={() => {
      if (!open) {
        const anchor = triggerRef.current?.getBoundingClientRect();
        if (anchor) setPosition({ top: anchor.bottom + 8, left: Math.max(12, anchor.right - 230) });
      }
      setOpen((current) => !current);
    }} className="grid size-9 cursor-pointer place-items-center rounded-full text-primary/75 transition-colors bg-primary/10 hover:bg-primary/20 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bbff00]/60"><Ellipsis size={19} /></button>
    {open && typeof document !== "undefined" && createPortal(<div ref={menuRef} role="menu" aria-label={`${label} actions`} onClick={(event) => { if ((event.target as HTMLElement).closest("[role='menuitem']:not(:disabled)")) setOpen(false); }} style={{ position: "fixed", top: position.top, left: position.left, zIndex: 9999 }} className="flex min-w-[230px] flex-col gap-1.5 rounded-[24px] border border-white/[.06] bg-secondary p-2 text-left shadow-xl shadow-black/40">{children}</div>, document.body)}
  </div>;
}

function MenuAction({ children, onClick, disabled = false, tone = "default" }: { children: ReactNode; onClick: () => void; disabled?: boolean; tone?: "default" | "success" | "danger" | "info" | "orange" | "purple" }) {
  const toneClass = tone === "danger" ? "text-red-400 hover:bg-red-400/15" : tone === "success" ? "text-green-400 hover:bg-green-400/15" : tone === "info" ? "text-sky-400 hover:bg-sky-400/15" : tone === "orange" ? "text-orange-400 hover:bg-orange-400/15" : tone === "purple" ? "text-purple-400 hover:bg-purple-400/15" : "text-white/75 hover:bg-white/[.09] hover:text-white";
  return <button type="button" role="menuitem" disabled={disabled} onClick={onClick} className={`flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-full bg-white/[.035] px-4 text-left text-sm font-[600] capitalize transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${toneClass}`}>{children}</button>;
}

function Tag({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "lime" | "amber" | "orange" | "green" | "red" }) {
  const toneClass = tone === "lime" ? "bg-[#bbff00]/10 text-[#bbff00]" : tone === "orange" ? "bg-orange-400/10 text-orange-300" : tone === "amber" ? "bg-orange-400/15 text-orange-300" : tone === "green" ? "bg-green-400/10 text-green-400" : tone === "red" ? "bg-red-400/15 text-red-400" : "bg-white/[.06] text-white/55";
  return <span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold tracking-wide ${toneClass}`}>{children}</span>;
}

function projectStatusTone(status: Project["status"]): "default" | "orange" | "amber" | "green" {
  if (status === "Done") return "green";
  if (status === "In progress") return "orange";
  if (status === "On hold") return "amber";
  return "default";
}

const AOS_TABLE_WRAP = "overflow-x-auto rounded-2xl bg-white/1.5 backdrop-blur-[.80px] text-sm tracking-wide";
const AOS_TABLE_HEAD = "bg-primary/6 backdrop-blur-[.55px] text-[13px] font-[400] uppercase tracking-[.5px] text-white";
const AOS_TABLE_BODY = "divide-y divide-primary/5";
const AOS_TABLE_ROW = "transition-colors font-[500] tracking-wider hover:bg-white/1.5 backdrop-blur-[.55px] [&_td]:!py-3";

function ClientsPage({ clients, onAddProject, onEdit, onDelete, onNext }: { clients: Client[]; onAddProject: (id: string) => void; onEdit: (id: string) => void; onDelete: (id: string) => void; onNext: () => void }) {
  return <Panel title="Clients" subtitle="Add the client after your first conversation, then create their project." showHeading={false}>
    {clients.length ? <div className={AOS_TABLE_WRAP}>
      <table className="w-full min-w-[720px] text-left">
        <thead className={AOS_TABLE_HEAD}>
          <tr>
            <th className="px-4 py-3">Client</th>
            <th className="px-4 py-3">Contact</th>
            <th className="px-4 py-3">Email</th>
            <th className="px-4 py-3">Phone</th>
            <th className="w-20 px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className={AOS_TABLE_BODY}>
          {clients.map((client) =>
            <tr key={client.id} className={AOS_TABLE_ROW}>
              <td className="px-4 py-4">
                <p className="font-semibold text-white">
                  {client.name}, <span className="mt-1 text-sm font-semibold text-white/50 tracking-wide">{client.country || "Client"}</span>
                </p>
              </td>
              <td className="px-4 py-4 text-white/75">{client.contact || "—"}</td>
              <td className="px-4 py-4 text-white/75 tracking-wider">{client.email || "—"}</td>
              <td className="px-4 py-4 text-white/75">{client.phone || "—"}</td>
              <td className="px-4 py-3 text-right">
                <RowActionMenu label={`client ${client.name}`}>
                  <MenuAction tone="success" onClick={() => onAddProject(client.id)}>
                    <Plus size={15} />Create project
                  </MenuAction>
                  <MenuAction tone="info" onClick={() => onEdit(client.id)}>
                    <Pencil size={15} />Edit client
                  </MenuAction>
                  <MenuAction tone="danger" onClick={() => onDelete(client.id)}>
                    <Trash2 size={15} />Delete client
                  </MenuAction>
                </RowActionMenu>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div> : <EmptyState title="Start with your first client" detail="Add their name and email address. Then create their first project." />}
    {clients.length > 0 && <NextStep text="Next step: create a project for a client." onClick={onNext} />}
  </Panel>;
}

function ProjectsPage({ rows, clientName, milestoneCount, hasApprovedProposal, onEdit, onDelete, onManageMilestones, onAddProposal, onNext }: { rows: Project[]; clientName: (id: string) => string; milestoneCount: (id: string) => number; hasApprovedProposal: (id: string) => boolean; onEdit: (id: string) => void; onDelete: (id: string) => void; onManageMilestones: (project: Project) => void; onAddProposal: (project: Project) => void; onNext: () => void }) {
  return <Panel title="Projects" subtitle="Create a project for a client, then add its milestones and proposal." showHeading={false}>
    {rows.length ? <div className={AOS_TABLE_WRAP}><table className="w-full min-w-[850px] text-left"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Project</th><th className="px-4 py-3">Client</th><th className="px-4 py-3">Milestones</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Due date</th><th className="w-20 px-4 py-3 text-right">Actions</th></tr></thead><tbody className={AOS_TABLE_BODY}>{rows.map((project) => <tr key={project.id} className={AOS_TABLE_ROW}><td className="px-4 py-4"><p className="font-semibold text-white">{project.name}</p></td><td className="px-4 py-4 text-white/75">{clientName(project.clientId)}</td><td className="px-4 py-4 text-white/75">{milestoneCount(project.id)}</td><td className="px-4 py-4"><Tag tone={projectStatusTone(project.status)}>{project.status}</Tag></td><td className="px-4 py-4 text-white/70">{project.dueDate || "—"}</td><td className="px-4 py-3 text-right"><RowActionMenu label={`project ${project.name}`}><MenuAction tone="orange" onClick={() => onManageMilestones(project)}><Flag size={15} />{hasApprovedProposal(project.id) ? "View Milestones" : milestoneCount(project.id) ? `Manage milestones (${milestoneCount(project.id)})` : "Add milestones"}</MenuAction><MenuAction tone="purple" disabled={!milestoneCount(project.id)} onClick={() => onAddProposal(project)}><FileText size={15} />Create proposal</MenuAction><MenuAction tone="info" onClick={() => onEdit(project.id)}><Pencil size={15} />Edit project</MenuAction><MenuAction tone="danger" onClick={() => onDelete(project.id)}><Trash2 size={15} />Delete project</MenuAction></RowActionMenu></td></tr>)}</tbody></table></div> : <EmptyState title="Create your first project" detail="Choose a client and add the project details. You can then split the work into milestone payments." />}
    {rows.length > 0 && <NextStep text="Next step: add milestones to a project." onClick={onNext} />}
  </Panel>;
}

type MilestoneDraft = { id?: string; name: string; dueDate: string; amount: string; deliveryStatus: Milestone["deliveryStatus"] };

function ProjectMilestonesModal({ data, projectId, onClose, onSave }: { data: AosData; projectId: string; onClose: () => void; onSave: (projectId: string, rows: MilestoneDraft[]) => void }) {
  const [drafts, setDrafts] = useState<MilestoneDraft[]>(() => {
    const saved = data.milestones.filter((milestone) => milestone.projectId === projectId);
    return saved.length
      ? saved.map(({ id, name, dueDate, amount, deliveryStatus }) => ({ id, name, dueDate, amount, deliveryStatus }))
      : [{ name: "", dueDate: "", amount: "0", deliveryStatus: "Planned" }];
  });
  const project = data.projects.find((item) => item.id === projectId);
  const projectProposals = data.proposals.filter((proposal) => proposal.projectId === projectId)
    .sort((a, b) => b.version - a.version || b.createdAt.localeCompare(a.createdAt));
  const projectProposal = projectProposals.find((proposal) => proposal.status === "Approved") ?? projectProposals[0];
  const projectHasApprovedProposal = projectProposals.some((proposal) => proposal.status === "Approved");
  const milestoneIsLocked = (row: MilestoneDraft) => projectHasApprovedProposal || Boolean(row.id && (
    data.invoices.some((invoice) => invoice.milestoneId === row.id)
    || data.proposals.some((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(row.id!) || proposal.milestoneId === row.id))
  ));
  const hasActionColumn = drafts.some((row) => !milestoneIsLocked(row));
  const projectTotal = drafts.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  const update = (index: number, key: keyof MilestoneDraft, value: string) => {
    setDrafts((current) => current.map((row, rowIndex) =>
      rowIndex === index ? { ...row, [key]: value } : row,
    ));
  };
  const addMilestone = () => {
    if (projectHasApprovedProposal) return;
    setDrafts((current) => [...current, { name: "", dueDate: "", amount: "0", deliveryStatus: "Planned" }]);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!projectHasApprovedProposal && project && drafts.some((row) => row.name.trim())) onSave(projectId, drafts);
  };

  if (!project) return null;
  return <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-primary/1 p-4 backdrop-blur-[30px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-25" style={{ backgroundImage: `linear-gradient(rgb(187 255 0 / 15%) 1px, transparent 1px), linear-gradient(90deg, rgb(187 255 0 / 15%) 1px, transparent 1px)`, backgroundSize: "3px 3px" }} />
    <section role="dialog" aria-modal="true" aria-labelledby="project-milestones-title" className="relative my-auto max-h-[92vh] w-full max-w-[960px] overflow-y-auto rounded-[26px] bg-black/45 p-5 backdrop-blur-[40px] sm:rounded-[46px] sm:p-10">
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h4 id="project-milestones-title" className="text-[30px] font-[300] capitalize">{project.name}&nbsp;.&nbsp;
          <span className="mt-2 text-[18px] font-[500] text-white/60 tracking-wide">{data.clients.find((client) => client.id === project.clientId)?.name ?? "Client"}</span>
        </h4>
        <div className="relative top-1.5">
          <Tag tone={projectProposal?.status === "Approved" ? "green" : projectProposal?.status === "Declined" ? "red" : projectProposal?.status === "Sent" ? "lime" : "default"}>
            Proposal · {projectProposal?.status ?? "Not Created"}
          </Tag>
        </div>   
      </div>
      <button onClick={onClose} aria-label="Close milestone plan" className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-red-400/20 
        text-red-400/70 transition-colors hover:bg-red-400/30 hover:text-red-500">
        <X size={21}/>
      </button>
    </div>
    <form onSubmit={save} className="mt-3">
      <div className={AOS_TABLE_WRAP}>
        <table className="w-full min-w-[600px] text-left text-base">
          <thead className={AOS_TABLE_HEAD}>
            <tr>
              <th className="w-16 px-3 py-2 text-center">No.</th>
              <th className="px-3 py-2 ps-5">Milestone name</th>
              <th className="w-50 px-3 py-2 ps-5">Due date</th>
              <th className="w-36 px-3 py-2 ps-5">Amount</th>
              <th className="w-40 px-3 py-2 ps-5 text-center">Invoice Status</th>
              {hasActionColumn && <th className="w-20 px-3 py-2 text-center">Action</th>}
            </tr>
          </thead>
          <tbody className="bg-primary/1.5">
          {drafts.map((row, index) => {
          const invoice = row.id ? data.invoices.find((item) => item.milestoneId === row.id) : undefined;
          const locked = milestoneIsLocked(row);
          const nameInputId = `milestone-name-${index}`;
          return <tr className="border-t border-primary/5 font-[500] bg-secondary/30 [&_td]:!py-1.5" key={row.id ?? `new-${index}`}>
            <td className="px-1 py-2 text-center text-sm font-[500] text-white/55">{String(index + 1).padStart(2, "0")}</td>
            <td className="px-1 py-2">
              <label htmlFor={nameInputId} className="sr-only">Milestone name</label>
              <input id={nameInputId} required={!locked} disabled={locked} value={row.name} onChange={(event) => update(index, "name", event.target.value)} placeholder={`Milestone ${index + 1}`} className="h-11 w-full rounded-full border border-white/10 bg-black/20 px-4 text-sm font-medium text-white outline-none placeholder:text-white/35 focus:border-[#bbff00]/50 disabled:opacity-65" />
            </td>
            <td className="px-1 py-2"><input aria-label={`Due date for milestone ${index + 1}`} type="date" disabled={locked} value={row.dueDate} onChange={(event) => update(index, "dueDate", event.target.value)} style={{ colorScheme: "dark", accentColor: "#bbff00" }} className="h-11 w-full rounded-full border border-white/10 bg-black/20 px-4 text-sm font-medium text-white outline-none focus:border-[#bbff00]/50 disabled:opacity-65" /></td>
            <td className="px-1 py-2"><input aria-label={`Amount for milestone ${index + 1}`} type="text " min="0" step="0.01" disabled={locked} value={row.amount} onChange={(event) => update(index, "amount", event.target.value)} className="h-11 w-full rounded-full border border-white/10 bg-black/20 px-4 text-right text-sm font-medium text-white outline-none focus:border-[#bbff00]/50 disabled:opacity-65" /></td>
            <td className="px-3 py-2">
              <div className="flex items-center justify-center">
                {invoice ? <Tag tone={invoice.status === "Paid" ? "green" : invoice.status === "Sent" ? "lime" : "default"}>{invoice.status}</Tag> : <Tag>Not created</Tag>}
              </div>
            </td>
            {hasActionColumn && <td className="px-1 py-2 text-center">{!locked && <button type="button" aria-label={`Remove milestone ${index + 1}`} onClick={() => setDrafts((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="mx-auto grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-red-400/20 text-red-400/70 transition-colors hover:bg-red-400/30 hover:text-red-500"><X size={18} /></button>}</td>}
          </tr>;
          })}
          </tbody>
          <tfoot className="border-t border-primary/5 font-[500] bg-secondary/30">
            <tr>
              <td colSpan={hasActionColumn ? 6 : 5} className="px-3 py-2">
                {projectHasApprovedProposal ? <p className="rounded-xl border border-orange-400/15 bg-orange-400/10 px-3 py-2 text-sm font-semibold text-orange-200">An approved proposal locks this project’s milestone plan. Create a new project for additional work.</p> : <AddButton compact onClick={addMilestone}>Add More Milestone</AddButton>}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
        <div className="flex items-end">
          <div className="flex flex-col items-start justify-start">
            <p className="text-[14px] font-[500] text-white/60 tracking-wider">{drafts.length} Milestone{drafts.length === 1 ? "" : "s"} Included</p>
            <p className="text-[16px] font-[600] text-white/80 tracking-wider">Total Price of Project</p>
          </div>
          <span className="ml-3 text-xl text-[#bbff00]">{currency.format(projectTotal)}</span>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-red-400/10 ps-1 pe-6 text-base font-semibold capitalize text-red-300 transition-colors hover:bg-red-400/20 hover:text-red-200">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-red-400/15">
              <X size={17} />
            </span>Cancel
          </button>
          <button type="submit" disabled={projectHasApprovedProposal} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-emerald-400/10 ps-1 pe-6 text-base font-semibold capitalize text-emerald-300 transition-colors hover:bg-emerald-400/20 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-400/15">
              <Check size={17} />
            </span>Save milestone plan
          </button>
        </div>
      </div>
    </form>
  </section></div>;
}

function ProposalsPage({ data, rows, clientName, busyId, onSend, onPreview, onDownload, onEdit, onDelete, onStatus }: { data: AosData; rows: Proposal[]; clientName: (row: Proposal) => string; busyId: string; onSend: (row: Proposal) => void; onPreview: (row: Proposal) => void; onDownload: (row: Proposal) => void; onEdit: (id: string) => void; onDelete: (id: string) => void; onStatus: (row: Proposal, status: Proposal["status"]) => void }) {
  const projectsWithMilestones = data.projects.filter((project) => data.milestones.some((milestone) => milestone.projectId === project.id));
  return <Panel title="Proposals" subtitle="Prepare one proposal with the complete milestone schedule for a project. Revise it when needed, then email the latest version." showHeading={false}>
    {!projectsWithMilestones.length ? <EmptyState title="Create a project milestone first" detail="A proposal includes every milestone in one project, so add the complete milestone schedule before preparing it." /> : rows.length ? <div className={AOS_TABLE_WRAP}><table className="w-full min-w-[820px] text-left"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Project / proposal</th><th className="px-4 py-3">Client</th><th className="px-4 py-3">Milestones</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Valid until</th><th className="w-20 px-4 py-3 text-right">Actions</th></tr></thead><tbody className={AOS_TABLE_BODY}>{rows.map((proposal) => { const milestones = proposal.milestoneIds.map((id) => data.milestones.find((milestone) => milestone.id === id)).filter((item): item is Milestone => Boolean(item)); return <tr key={proposal.id} className={AOS_TABLE_ROW}><td className="px-4 py-4"><div className="flex flex-wrap items-baseline gap-x-2"><p className="font-semibold text-white">{proposal.title}</p><span className="text-sm font-semibold text-white/55">v{proposal.version || 1}</span></div></td><td className="px-4 py-4 text-white/65">{clientName(proposal)}</td><td className="px-4 py-4 text-white/70">{milestones.length} included</td><td className="px-4 py-4 font-semibold text-white">{currency.format(Number(proposal.amount) || 0)}</td><td className="px-4 py-4"><Tag tone={proposal.status === "Approved" ? "green" : proposal.status === "Declined" ? "amber" : proposal.status === "Sent" ? "lime" : "default"}>{proposal.status}</Tag></td><td className="px-4 py-4 text-white/55">{proposal.validUntil || "—"}</td><td className="px-4 py-3 text-right"><RowActionMenu label={`proposal ${proposal.title}`}><MenuAction tone="info" onClick={() => onPreview(proposal)}><Eye size={15} />View proposal</MenuAction><MenuAction tone="orange" onClick={() => onDownload(proposal)}><Download size={15} />Download PDF</MenuAction><MenuAction tone="purple" disabled={busyId === proposal.id || proposal.status === "Approved"} onClick={() => onSend(proposal)}><Mail size={15} />{busyId === proposal.id ? "Sending…" : proposal.status === "Sent" ? "Resend latest version" : "Email proposal"}</MenuAction><MenuAction tone="info" disabled={proposal.status === "Approved"} onClick={() => onEdit(proposal.id)}><Pencil size={15} />Edit proposal</MenuAction>{proposal.status === "Sent" && <MenuAction tone="success" onClick={() => onStatus(proposal, "Approved")}><Check size={15} />Mark accepted</MenuAction>}<MenuAction tone="danger" onClick={() => onDelete(proposal.id)}><Trash2 size={15} />Delete proposal</MenuAction></RowActionMenu></td></tr>; })}</tbody></table></div> : <EmptyState title="Create your first proposal" detail="Choose a project. The proposal will include its full milestone list and combined project total." />}
  </Panel>;
}

function InvoicesPage({ rows, projectFilter, milestones, proposals, invoiceFor, clientName, projectName, milestoneName, busyId, onCreateInvoice, onSend, onMarkPaid, onDelete, onPreview, onDownload }: { rows: Invoice[]; projectFilter: string; milestones: Milestone[]; proposals: Proposal[]; invoiceFor: (id: string) => Invoice | undefined; clientName: (id: string) => string; projectName: (id: string) => string; milestoneName: (id: string) => string; busyId: string; onCreateInvoice: (milestone: Milestone) => void; onSend: (invoice: Invoice, action: "invoice" | "receipt") => void; onMarkPaid: (invoice: Invoice) => void; onDelete: (id: string) => void; onPreview: (invoice: Invoice) => void; onDownload: (invoice: Invoice) => void }) {
  const visibleRows = projectFilter ? rows.filter((invoice) => invoice.projectId === projectFilter) : rows;
  const readyMilestones = milestones.filter((milestone) => (!projectFilter || milestone.projectId === projectFilter) && !invoiceFor(milestone.id) && proposals.some((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(milestone.id) || proposal.milestoneId === milestone.id)));
  const invoicesByProject = Array.from(visibleRows.reduce((groups, invoice) => {
    const projectInvoices = groups.get(invoice.projectId) ?? [];
    projectInvoices.push(invoice);
    groups.set(invoice.projectId, projectInvoices);
    return groups;
  }, new Map<string, Invoice[]>()));
  const milestonesByProject = Array.from(readyMilestones.reduce((groups, milestone) => {
    const projectMilestones = groups.get(milestone.projectId) ?? [];
    projectMilestones.push(milestone);
    groups.set(milestone.projectId, projectMilestones);
    return groups;
  }, new Map<string, Milestone[]>()));
  return <div id="aos-invoices-content" className="space-y-5">{milestonesByProject.length > 0 && <Panel id="aos-ready-invoices" title="Milestones ready to invoice" subtitle="Milestones are grouped by project. Create a separate invoice for each approved milestone."><div className="space-y-4">{milestonesByProject.map(([projectId, projectMilestones]) => {
    const approvedProposal = proposals.find((proposal) => proposal.status === "Approved" && projectMilestones.some((milestone) => proposal.milestoneIds.includes(milestone.id) || proposal.milestoneId === milestone.id));
    return <section key={projectId} className="overflow-hidden rounded-2xl border border-white/[.08] bg-[#0c1713]"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.08] bg-white/[.025] px-4 py-4 sm:px-5"><div><h3 className="text-base font-bold text-white">{projectName(projectId)}</h3><p className="mt-1 text-sm font-semibold text-white/50">{clientName(approvedProposal?.clientId ?? "")}</p></div><div className="flex items-center gap-3"><Tag tone="green">Proposal approved</Tag><span className="text-sm font-bold text-white/70">{projectMilestones.length} milestone{projectMilestones.length === 1 ? "" : "s"}</span></div></header><div className="divide-y divide-white/[.08] px-4 sm:px-5">{projectMilestones.map((milestone) => <div key={milestone.id} className="flex flex-wrap items-center justify-between gap-4 py-4"><div className="min-w-[220px] flex-1"><p className="text-base font-bold text-white">{milestone.name}</p><p className="mt-1 text-sm font-semibold text-white/50">Due {milestone.dueDate || "Not set"}</p></div><p className="text-base font-bold text-white">{currency.format(Number(milestone.amount) || 0)}</p><button type="button" onClick={() => onCreateInvoice(milestone)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#bbff00] px-4 text-base font-bold text-[#07100d] transition hover:bg-[#d2ff59]"><ReceiptText size={16} />Create invoice</button></div>)}</div></section>;
  })}</div></Panel>}
    <Panel title="Invoices" subtitle="Send each milestone invoice, track due dates, and record payments." showHeading={false}>
      {visibleRows.length ? <div className={AOS_TABLE_WRAP}>
        <table className="w-full min-w-[900px] text-left">
          <thead className={AOS_TABLE_HEAD}>
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Milestone</th>
              <th className="px-4 py-3">Issue date</th>
              <th className="px-4 py-3">Due date</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="w-20 px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>{invoicesByProject.map(([projectId, projectInvoices]) => 
          <tbody key={projectId} className={AOS_TABLE_BODY}>
            <tr className="bg-[#bbff00]/[.045]">
              <th colSpan={7} className="px-4 py-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><span className="text-[22px] font-[300] text-white">{projectName(projectId)}</span>
                  <span className="ml-3 text-[16px] font-semibold text-white/50">{clientName(projectInvoices[0]?.clientId ?? "")}</span>
                </div>
                <span className="text-[20px] font-[400] text-[#bbff00]">{projectInvoices.length} invoice{projectInvoices.length === 1 ? "" : "s"} · {currency.format(projectInvoices.reduce((sum, invoice) => sum + (Number(invoice.amount) || 0), 0))}</span>
                </div>
              </th>
            </tr>{projectInvoices.map((invoice) => <InvoiceTableRow key={invoice.id} invoice={invoice} milestoneName={milestoneName} busyId={busyId} onSend={onSend} onMarkPaid={onMarkPaid} onDelete={onDelete} onPreview={onPreview} onDownload={onDownload} />)}
          </tbody>)}
        </table>
      </div> : 
      <EmptyState title={projectFilter ? "No invoices for this project" : readyMilestones.length ? "Create your first milestone invoice" : "No invoices yet"} detail={projectFilter && !readyMilestones.length ? "No invoices or approved milestones are recorded for this project yet." : readyMilestones.length ? "Start with the approved milestones above. Each one gets its own invoice." : "When a proposal is approved, its milestones will appear here for individual invoicing."} />}
    </Panel></div>;
}

function InvoiceTableRow({ invoice, milestoneName, busyId, onSend, onMarkPaid, onDelete, onPreview, onDownload }: { invoice: Invoice; milestoneName: (id: string) => string; busyId: string; onSend: (invoice: Invoice, action: "invoice" | "receipt") => void; onMarkPaid: (invoice: Invoice) => void; onDelete: (id: string) => void; onPreview: (invoice: Invoice) => void; onDownload: (invoice: Invoice) => void }) {
  const late = invoice.status !== "Paid" && Boolean(invoice.dueDate) && invoice.dueDate < today();
  return <tr className={AOS_TABLE_ROW}>
    <td className="px-4 py-4 font-semibold text-white">{invoice.number}</td>
    <td className="px-4 py-4 text-white/65"><p>{milestoneName(invoice.milestoneId)}</p>{invoice.serviceBreakdown?.length > 0 && <p className="mt-1 max-w-[260px] text-sm font-semibold text-white/45">{invoice.serviceBreakdown.map((line) => line.category).filter(Boolean).join(" · ")}</p>}</td>
    <td className="px-4 py-4 text-white/55">{invoice.issueDate || "—"}</td>
    <td className="px-4 py-4 text-white/55">{invoice.dueDate || "—"}</td>
    <td className="px-4 py-4 font-semibold text-white">{currency.format(Number(invoice.amount) || 0)}</td>
    <td className="px-4 py-4"><div className="flex items-center gap-2"><Tag tone={invoice.status === "Paid" ? "green" : late ? "amber" : invoice.status === "Sent" ? "lime" : "default"}>{late ? "Overdue" : invoice.status}</Tag>{invoice.status === "Paid" && <span className="text-sm font-semibold text-white/45">{invoice.paidDate || "—"}</span>}</div></td>
    <td className="px-4 py-3 text-right"><RowActionMenu label={`invoice ${invoice.number}`}><MenuAction tone="info" onClick={() => onPreview(invoice)}><Eye size={15} />View invoice</MenuAction><MenuAction tone="orange" onClick={() => onDownload(invoice)}><Download size={15} />Download PDF</MenuAction>{invoice.status === "Draft" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "invoice")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Email invoice"}</MenuAction>}{invoice.status === "Sent" && <MenuAction tone="success" disabled={busyId === invoice.id} onClick={() => onMarkPaid(invoice)}><Check size={15} />{busyId === invoice.id ? "Sending receipt…" : "Mark paid & email"}</MenuAction>}{invoice.status === "Paid" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "receipt")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Resend receipt"}</MenuAction>}<MenuAction tone="danger" onClick={() => onDelete(invoice.id)}><Trash2 size={15} />Delete invoice</MenuAction></RowActionMenu></td>
  </tr>;
}

function AccountPage({ data, collected, outstanding, costs, onDownload, onImport, onNavigate }: { data: AosData; collected: number; outstanding: number; costs: number; onDownload: () => void; onImport: (file?: File) => void; onNavigate: (page: WorkflowPage) => void }) {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(String(now.getFullYear()));
  const [selectedMonth, setSelectedMonth] = useState(String(now.getMonth() + 1).padStart(2, "0"));
  const invoiceIncome = data.invoices.filter((invoice) => invoice.status !== "Draft");
  const invoiceDate = (invoice: Invoice) => invoice.issueDate || invoice.createdAt.slice(0, 10);
  const yearOptions = Array.from(new Set([
    String(now.getFullYear()),
    ...invoiceIncome.map((invoice) => invoiceDate(invoice).slice(0, 4)).filter((year) => /^\d{4}$/.test(year)),
  ])).sort((first, second) => Number(second) - Number(first)).map((year) => ({ value: year, label: year }));
  const monthOptions = Array.from({ length: 12 }, (_, index) => {
    const monthNumber = String(index + 1).padStart(2, "0");
    const label = new Intl.DateTimeFormat("en-US", { month: "long" }).format(new Date(2024, index, 1));
    return { value: monthNumber, label };
  });
  const yearlyIncome = invoiceIncome
    .filter((invoice) => invoiceDate(invoice).startsWith(`${selectedYear}-`))
    .reduce((total, invoice) => total + (Number(invoice.amount) || 0), 0);
  const monthlyIncome = invoiceIncome
    .filter((invoice) => invoiceDate(invoice).startsWith(`${selectedYear}-${selectedMonth}-`))
    .reduce((total, invoice) => total + (Number(invoice.amount) || 0), 0);
  const totalIncome = invoiceIncome.reduce((total, invoice) => total + (Number(invoice.amount) || 0), 0);
  const monthLabel = monthOptions.find((month) => month.value === selectedMonth)?.label ?? "Month";

  return <div className="space-y-5">
    <section aria-label="Account summary">
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-4">
        <AccountMetric title="Awaiting" amount={outstanding} note="Awaiting" tone="orange" page="invoices" onNavigate={onNavigate} />
        <AccountMetric title="Collected" amount={collected} note="Paid" tone="green" page="invoices" onNavigate={onNavigate} />
        <AccountMetric title="Expenses" amount={costs} note="Expenses" tone="red" page="statements" onNavigate={onNavigate} />
        <AccountMetric title="Available Funds" amount={collected - costs} note="Available" tone="lime" page="account" onNavigate={onNavigate} />
      </div>
    </section>

    <section aria-label="Income overview">
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <AccountMetric title="Total income" amount={totalIncome} note="Sent + paid invoices" tone="green" page="invoices" onNavigate={onNavigate} />
        <AccountMetric title="Yearly income" amount={yearlyIncome} note={selectedYear} tone="lime" page="invoices" onNavigate={onNavigate} control={<div className="w-[120px]"><ModalDropdown ariaLabel="Income year" value={selectedYear} placeholder="Select year" options={yearOptions} onChange={setSelectedYear} /></div>} />
        <AccountMetric title="Monthly income" amount={monthlyIncome} note={`${monthLabel} ${selectedYear}`} tone="orange" page="invoices" onNavigate={onNavigate} control={<div className="w-[150px]"><ModalDropdown ariaLabel="Income month" value={selectedMonth} placeholder="Select month" options={monthOptions} onChange={setSelectedMonth} /></div>} />
      </div>
    </section>

    <Panel title="Data & account" titleClassName="mt-5 text-[42px] leading-[60px] font-[200] capitalize tracking-wide" subtitle="Manage your workspace backups.">
      <div className="flex flex-wrap gap-2">
        <button onClick={onDownload} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-green-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-green-300 transition hover:bg-green-400/20 hover:text-green-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-green-400/20 text-green-300"><ArrowDownToLine size={19} /></span>Download backup</button>
        <label className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-blue-300 transition hover:bg-blue-400/20 hover:text-blue-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-400/20 text-blue-300"><ArrowUpRight size={19} /></span>Import backup<input type="file" accept="application/json,.json" className="sr-only" onChange={(event) => { onImport(event.target.files?.[0]); event.target.value = ""; }} /></label>
      </div>
      <p className="mt-4 text-base font-semibold leading-relaxed text-white/40">Profit shown here is cash collected minus recorded expenses, not an accounting or tax report.</p>
    </Panel>
  </div>;
}

function StatementsPage({ data }: { data: AosData }) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const [statementRange, setStatementRange] = useState("year");
  const [statementYear, setStatementYear] = useState(String(now.getFullYear()));
  const [statementStart, setStatementStart] = useState(`${now.getFullYear()}-01-01`);
  const [statementEnd, setStatementEnd] = useState(`${now.getFullYear()}-12-31`);
  const [expenseStart, setExpenseStart] = useState(`${now.getFullYear()}-01-01`);
  const [expenseEnd, setExpenseEnd] = useState(today);
  const invoiceDate = (invoice: Invoice) => invoice.issueDate || invoice.createdAt.slice(0, 10);
  const allTransactionYears = [
    String(now.getFullYear()),
    ...data.invoices.map((invoice) => (invoice.status === "Paid" ? invoice.paidDate || invoiceDate(invoice) : invoiceDate(invoice)).slice(0, 4)),
    ...data.expenses.map((expense) => (expense.date || expense.createdAt.slice(0, 10)).slice(0, 4)),
  ];
  const statementYearOptions = Array.from(new Set(allTransactionYears.filter((year) => /^\d{4}$/.test(year))))
    .sort((first, second) => Number(second) - Number(first))
    .map((year) => ({ value: year, label: year }));
  const periodStart = statementRange === "year" ? `${statementYear}-01-01` : statementStart;
  const periodEnd = statementRange === "year" ? `${statementYear}-12-31` : statementEnd;
  const validStatementRange = Boolean(periodStart && periodEnd && periodStart <= periodEnd);
  const statementRows = [
    ...data.invoices.map((invoice) => {
      const client = data.clients.find((item) => item.id === invoice.clientId);
      const project = data.projects.find((item) => item.id === invoice.projectId);
      const milestone = data.milestones.find((item) => item.id === invoice.milestoneId);
      const date = invoice.status === "Paid" ? invoice.paidDate || invoiceDate(invoice) : invoiceDate(invoice);
      return { id: `invoice-${invoice.id}`, date, kind: "Invoice" as const, title: `${project?.name || "Service"} · ${milestone?.name || "Invoice"}`, detail: `${client?.name ?? "Client"} · ${invoice.number}`, status: invoice.status, amount: Number(invoice.amount) || 0 };
    }),
    ...data.expenses.map((expense) => ({ id: `expense-${expense.id}`, date: expense.date || expense.createdAt.slice(0, 10), kind: "Expense" as const, title: expense.name, detail: expense.category || "General", status: "Recorded", amount: -(Number(expense.amount) || 0) })),
  ].filter((row) => validStatementRange && row.date >= periodStart && row.date <= periodEnd).sort((first, second) => second.date.localeCompare(first.date));
  const statementPaid = statementRows.filter((row) => row.kind === "Invoice" && row.status === "Paid").reduce((sum, row) => sum + row.amount, 0);
  const statementAwaiting = statementRows.filter((row) => row.kind === "Invoice" && row.status === "Sent").reduce((sum, row) => sum + row.amount, 0);
  const statementExpenses = Math.abs(statementRows.filter((row) => row.kind === "Expense").reduce((sum, row) => sum + row.amount, 0));
  const statementPeriodLabel = statementRange === "year" ? statementYear : `${statementStart || "Start date"} to ${statementEnd || "End date"}`;
  const statementPdfLines = [
    "RELVO AGENCY OS - ACCOUNT STATEMENT",
    `Period: ${statementPeriodLabel}`,
    `Generated: ${new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(now)}`,
    "",
    "SUMMARY",
    `Transactions: ${statementRows.length}`,
    `Paid invoices: ${currency.format(statementPaid)}`,
    `Awaiting invoices: ${currency.format(statementAwaiting)}`,
    `Expenses: ${currency.format(statementExpenses)}`,
    `Net cash movement: ${currency.format(statementPaid - statementExpenses)}`,
    "",
    "TRANSACTION DETAILS",
    ...(statementRows.length ? statementRows.flatMap((row) => [`${row.date} | ${row.kind} | ${row.status} | ${currency.format(row.amount)}`, `${row.title} | ${row.detail}`]) : ["No transactions found for this period."]),
  ];
  const validExpenseRange = Boolean(expenseStart && expenseEnd && expenseStart <= expenseEnd);
  const expenseTransactions = data.expenses
    .map((expense) => ({ ...expense, transactionDate: expense.date || expense.createdAt.slice(0, 10) }))
    .filter((expense) => validExpenseRange && expense.transactionDate >= expenseStart && expense.transactionDate <= expenseEnd)
    .sort((first, second) => second.transactionDate.localeCompare(first.transactionDate));
  const expenseStatementTotal = expenseTransactions.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
  const expensePdfLines = [
    "RELVO AGENCY OS - EXPENSE STATEMENT",
    `Period: ${expenseStart || "Start date"} to ${expenseEnd || "End date"}`,
    `Generated: ${new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(now)}`,
    "",
    "SUMMARY",
    `Expenses recorded: ${expenseTransactions.length}`,
    `Total expenses: ${currency.format(expenseStatementTotal)}`,
    "",
    "EXPENSE DETAILS",
    ...(expenseTransactions.length ? expenseTransactions.map((expense) => `${expense.transactionDate} | ${expense.name} | ${expense.category || "General"} | ${currency.format(Number(expense.amount) || 0)}`) : ["No expenses found for this period."]),
  ];

  return <div className="space-y-5">
    <Panel title="Transaction statement" titleClassName="text-[47px] leading-[60px] font-[200] tracking-wide" subtitle="View or download invoice and expense activity for a year or custom date range.">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[180px_180px_minmax(0,1fr)_auto] xl:items-end">
        <label className="block text-sm font-semibold text-white/70"><span className="ms-4">Date range</span><div className="mt-2"><ModalDropdown ariaLabel="Statement date range" value={statementRange} placeholder="Choose range" options={[{ value: "year", label: "Yearly" }, { value: "custom", label: "Custom dates" }]} onChange={setStatementRange} /></div></label>
        {statementRange === "year" ? <label className="block text-sm font-semibold text-white/70"><span className="ms-4">Year</span><div className="mt-2"><ModalDropdown ariaLabel="Statement year" value={statementYear} placeholder="Select year" options={statementYearOptions} onChange={setStatementYear} /></div></label> : <>
          <label className="block text-sm font-semibold text-white/70"><span className="ms-4">From</span><input aria-label="Statement start date" type="date" value={statementStart} onChange={(event) => setStatementStart(event.target.value)} style={{ colorScheme: "dark", accentColor: "#bbff00" }} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-[#101b16] px-4 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/50" /></label>
          <label className="block text-sm font-semibold text-white/70"><span className="ms-4">To</span><input aria-label="Statement end date" type="date" value={statementEnd} onChange={(event) => setStatementEnd(event.target.value)} style={{ colorScheme: "dark", accentColor: "#bbff00" }} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-[#101b16] px-4 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/50" /></label>
        </>}
        <div className="flex flex-wrap gap-2 xl:justify-end">
          <button type="button" disabled={!validStatementRange} onClick={() => previewPdf(statementPdfLines)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-blue-300 transition hover:bg-blue-400/20 hover:text-blue-200 disabled:cursor-not-allowed disabled:opacity-40"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-400/20 text-blue-300"><Eye size={19} /></span>View statement</button>
          <button type="button" disabled={!validStatementRange} onClick={() => downloadPdf(`Account-Statement-${statementPeriodLabel}`, statementPdfLines)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-green-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-green-300 transition hover:bg-green-400/20 hover:text-green-200 disabled:cursor-not-allowed disabled:opacity-40"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-green-400/20 text-green-300"><Download size={19} /></span>Download PDF</button>
        </div>
      </div>
      {statementRange === "custom" && statementStart && statementEnd && statementStart > statementEnd && <p role="alert" className="mt-3 text-sm font-semibold text-orange-300">The start date must be on or before the end date.</p>}
      <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl bg-white/[.025] p-4"><p className="text-sm font-semibold text-white/50">Transactions</p><p className="mt-2 text-xl font-semibold text-white">{statementRows.length}</p></div>
        <div className="rounded-2xl bg-emerald-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Paid invoices</p><p className="mt-2 text-xl font-semibold text-emerald-200">{currency.format(statementPaid)}</p></div>
        <div className="rounded-2xl bg-orange-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Awaiting invoices</p><p className="mt-2 text-xl font-semibold text-orange-200">{currency.format(statementAwaiting)}</p></div>
        <div className="rounded-2xl bg-red-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Expenses</p><p className="mt-2 text-xl font-semibold text-red-200">{currency.format(statementExpenses)}</p></div>
        <div className="rounded-2xl bg-sky-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Net cash movement</p><p className="mt-2 text-xl font-semibold text-sky-200">{currency.format(statementPaid - statementExpenses)}</p></div>
      </div>
      <div className={`mt-5 ${AOS_TABLE_WRAP}`}><table className="w-full min-w-[820px] text-left text-sm"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Transaction</th><th className="px-4 py-3">Client / category</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Amount</th></tr></thead><tbody className={AOS_TABLE_BODY}>{statementRows.map((row) => <tr key={row.id} className={AOS_TABLE_ROW}><td className="whitespace-nowrap px-4 py-4 text-white/60">{row.date || "—"}</td><td className="px-4 py-4 font-semibold text-white">{row.title}<span className="mt-1 block text-sm font-medium text-white/45">{row.kind === "Invoice" ? row.detail.split(" · ").at(-1) : row.detail}</span></td><td className="px-4 py-4 text-white/65">{row.kind === "Invoice" ? row.detail.split(" · ")[0] : row.detail}</td><td className="px-4 py-4 text-white/65">{row.kind}</td><td className="px-4 py-4"><Tag tone={row.kind === "Expense" ? "red" : row.status === "Paid" ? "green" : row.status === "Sent" ? "orange" : "default"}>{row.status}</Tag></td><td className={`whitespace-nowrap px-4 py-4 text-right font-semibold ${row.amount < 0 ? "text-red-200" : "text-white"}`}>{row.amount < 0 ? `-${currency.format(Math.abs(row.amount))}` : `+${currency.format(row.amount)}`}</td></tr>)}{!statementRows.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm font-semibold text-white/55">{validStatementRange ? "No transactions found for this period." : "Choose a valid date range to view transactions."}</td></tr>}</tbody></table></div>
    </Panel>
    <Panel title="Operating expenses" titleClassName="text-[47px] leading-[60px] font-[200] tracking-wide" subtitle="Add costs to make the account summary more useful." actionAbsolute action={<div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="aos-expense-start">Expense statement start date</label>
      <input id="aos-expense-start" type="date" value={expenseStart} onChange={(event) => setExpenseStart(event.target.value)} style={{ colorScheme: "dark", accentColor: "#60a5fa" }} className="h-11 w-[145px] rounded-full bg-blue-400/15 px-3 text-sm font-semibold text-blue-300 outline-none transition focus-visible:ring-2 focus-visible:ring-blue-400/50" />
      <label className="sr-only" htmlFor="aos-expense-end">Expense statement end date</label>
      <input id="aos-expense-end" type="date" value={expenseEnd} onChange={(event) => setExpenseEnd(event.target.value)} style={{ colorScheme: "dark", accentColor: "#60a5fa" }} className="h-11 w-[145px] rounded-full bg-blue-400/15 px-3 text-sm font-semibold text-blue-300 outline-none transition focus-visible:ring-2 focus-visible:ring-blue-400/50" />
      <button type="button" disabled={!validExpenseRange} onClick={() => downloadPdf(`Expense-Statement-${expenseStart}-to-${expenseEnd}`, expensePdfLines)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-orange-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-orange-300 transition hover:bg-orange-400/20 hover:text-orange-200 disabled:cursor-not-allowed disabled:opacity-40"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-orange-400/20 text-orange-300"><Download size={19} /></span>Download expense statement</button>
    </div>}><div className={AOS_TABLE_WRAP}>{data.expenses.length ? <table className="w-full min-w-[640px] text-left text-base"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Expense</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-right">Amount</th></tr></thead><tbody className={AOS_TABLE_BODY}>{data.expenses.map((expense) => <tr key={expense.id} className={AOS_TABLE_ROW}><td className="px-4 py-4 font-semibold text-white">{expense.name}</td><td className="px-4 py-4 text-white/55">{expense.category || "General"}</td><td className="px-4 py-4 text-white/55">{expense.date || "—"}</td><td className="px-4 py-4 text-right font-semibold text-white">{currency.format(Number(expense.amount) || 0)}</td></tr>)}</tbody></table> : <div className="grid min-h-[120px] place-items-center text-center"><div><p className="text-base font-semibold text-white/85">No expenses recorded</p><p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-relaxed text-white/65">Track operating costs here; they will appear in the account summary.</p></div></div>}</div></Panel>
  </div>;
}
function AccountMetric({ title, amount, note, tone, page, onNavigate, control }: { title: string; amount: number; note: string; tone: "green" | "orange" | "red" | "lime"; page: WorkflowPage; onNavigate: (page: WorkflowPage) => void; control?: ReactNode }) {
  return <article className="relative flex min-h-[180px] flex-col rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
    <h4 className={`flex items-center text-[14px] leading-[13px] uppercase font-[600] tracking-[.5px] ${control ? "xl:pr-[216px]" : "pr-14"}`}>{title}</h4>
    <div className={`flex items-center gap-2 ${control ? "absolute right-3 top-3" : "absolute right-3 top-3"}`}>
      {control}
      <DashboardCardAction label={title.toLowerCase()} page={page} onNavigate={onNavigate} />
    </div>
    <div className="mt-auto flex items-end justify-between gap-3">
      <p className="truncate text-2xl leading-[1] font-semibold tracking-normal text-white sm:text-[clamp(1.5rem,2vw,1.7rem)]">{currency.format(amount)}</p>
      <Tag tone={tone}>{note}</Tag>
    </div>
  </article>;
}

type SalesMonth = { key: string; label: string; invoiced: number; target: number; collected: number };

function DashboardCardAction({ label, page, onNavigate }: { label: string; page: WorkflowPage; onNavigate: (page: WorkflowPage) => void }) {
  return <button
    type="button"
    aria-label={`Open ${label}`}
    title={`Open ${label}`}
    onClick={() => onNavigate(page)}
    className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-primary/10 text-white/85 transition hover:border-primary/35
              hover:bg-primary/20 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
    <ArrowUpRight aria-hidden="true" size={20} />
  </button>;
}

function buildSalesMonths(invoices: Invoice[], proposals: Proposal[]): SalesMonth[] {
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, index) => new Date(now.getFullYear(), now.getMonth() - 11 + index, 1));
  const keys = new Set(months.map((date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`));
  const totals = new Map(months.map((date) => [
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
    { invoiced: 0, target: 0, collected: 0 },
  ]));

  invoices.forEach((invoice) => {
    const issuedDate = invoice.issueDate || invoice.createdAt.slice(0, 10);
    const issuedKey = issuedDate.slice(0, 7);
    if (keys.has(issuedKey)) totals.get(issuedKey)!.invoiced += Number(invoice.amount) || 0;

    if (invoice.status === "Paid") {
      const collectedDate = invoice.paidDate || issuedDate;
      const collectedKey = collectedDate.slice(0, 7);
      if (keys.has(collectedKey)) totals.get(collectedKey)!.collected += Number(invoice.amount) || 0;
    }
  });

  proposals.filter((proposal) => proposal.status === "Approved").forEach((proposal) => {
    const approvedKey = proposal.createdAt.slice(0, 7);
    if (keys.has(approvedKey)) totals.get(approvedKey)!.target += Number(proposal.amount) || 0;
  });

  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "short" });
  return months.map((date) => {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const label = `${monthLabel.format(date)}${date.getFullYear() !== now.getFullYear() ? ` '${String(date.getFullYear()).slice(-2)}` : ""}`;
    return { key, label, ...totals.get(key)! };
  });
}

function DashboardPage({ data, collected, outstanding, costs, onNavigate }: { data: AosData; collected: number; outstanding: number; costs: number; onNavigate: (page: WorkflowPage) => void }) {
  const months = buildSalesMonths(data.invoices, data.proposals);
  const maxValue = Math.max(0, ...months.flatMap((month) => [month.invoiced, month.target, month.collected]));
  const rawStep = maxValue > 0 ? maxValue / 4 : 1;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const tickStep = Math.ceil(rawStep / magnitude) * magnitude;
  const chartMax = tickStep * 4;
  const chart = { left: 62, right: 880, top: 20, bottom: 232 };
  const chartHeight = chart.bottom - chart.top;
  const chartWidth = chart.right - chart.left;
  const compactCurrency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 0 });
  const projectValue = (projectId: string) => {
    const milestoneTotal = data.milestones
      .filter((milestone) => milestone.projectId === projectId)
      .reduce((total, milestone) => total + (Number(milestone.amount) || 0), 0);
    if (milestoneTotal > 0) return milestoneTotal;
    const latestProposal = data.proposals
      .filter((proposal) => proposal.projectId === projectId)
      .sort((a, b) => b.version - a.version || b.createdAt.localeCompare(a.createdAt))[0];
    return Number(latestProposal?.amount) || 0;
  };
  const topClients = [...data.clients]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 1);
  const topProjects = [...data.projects]
    .sort((a, b) => projectValue(b.id) - projectValue(a.id) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 1);
  const recentInvoices = [...data.invoices].sort((a, b) => (b.issueDate || b.createdAt).localeCompare(a.issueDate || a.createdAt)).slice(0, 2);
  const sent = data.invoices.filter((invoice) => invoice.status === "Sent").length;
  const projectName = (id: string) => data.projects.find((project) => project.id === id)?.name || "Project";
  const metrics = [
    { title: "Collected Funds", value: currency.format(collected), note: "Paid", tone: "green" as const, accent: "text-white" },
    { title: "Sent Invoices Payment", value: currency.format(outstanding), note: `${sent} Awaiting ${sent === 1 ? "" : "s"}`, tone: "orange" as const, accent: "text-white" },
    { title: "Expenses Costs", value: currency.format(costs), note: "Recorded", tone: "red" as const, accent: "text-white" },
  ];
  const summaryCards = [
    { title: "Proposals", value: String(data.proposals.length).padStart(2, "0"), badge: "Approved", tone: "green" as const, accent: "text-white", page: "proposals" as const },
    { title: "Invoices", value: String(data.invoices.length).padStart(2, "0"), badge: "Awaiting", tone: "orange" as const, accent: "text-white", page: "invoices" as const },
    { title: "Available funds", value: currency.format(collected - costs), badge: "Available", tone: "lime" as const, accent: "text-primary", page: "account" as const },
  ];
  const chartPoints = (key: "invoiced" | "target" | "collected") => months.map((month, index) => ({
    x: chart.left + (chartWidth * index) / Math.max(1, months.length - 1),
    y: chart.bottom - ((month[key] || 0) / chartMax) * chartHeight,
  }));
  const smoothPath = (points: { x: number; y: number }[]) => points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const beforePrevious = points[index - 2] ?? previous;
    const next = points[index + 1] ?? point;
    const firstControl = {
      x: previous.x + (point.x - beforePrevious.x) / 6,
      y: previous.y + (point.y - beforePrevious.y) / 6,
    };
    const secondControl = {
      x: point.x - (next.x - previous.x) / 6,
      y: point.y - (next.y - previous.y) / 6,
    };
    return `${path} C ${firstControl.x} ${firstControl.y}, ${secondControl.x} ${secondControl.y}, ${point.x} ${point.y}`;
  }, "");
  const salesPath = smoothPath(chartPoints("invoiced"));
  const targetPath = smoothPath(chartPoints("target"));
  const collectedPath = smoothPath(chartPoints("collected"));

  return <div className="space-y-4">
    <div className="grid min-w-0 gap-2 2xl:grid-cols-[minmax(260px,0.78fr)_minmax(0,2fr)]">
      <div className="grid min-w-0 content-start gap-2">
        <section aria-labelledby="aos-client-card-title" className="relative flex min-h-[220px] flex-col rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
          <div className="flex absolute items-center top-3 right-3">
            <DashboardCardAction label="clients" page="clients" onNavigate={onNavigate} />
          </div>
          <h4 id="aos-client-card-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Clients</h4>
          {topClients.length ? <div className="mt-7 mb-6 min-w-0">
            {topClients.map((client) => <div key={client.id} className="min-w-0">
              <p className="truncate text-[2rem] leading-[38px] font-[200] tracking-wider text-white">{client.name}</p>
              <span className="truncate text-[14px] font-[500] tracking-wider text-white/65">Last Added</span>
            </div>)}
          </div> : <EmptyState title="No clients yet" detail="Clients you add will appear in this overview." />}
          <div className="mt-auto flex items-end justify-between pt-4">
            <p className="text-[47px] leading-none font-[600] text-white">{String(data.clients.length).padStart(2, "0")}</p>
            <span className="inline-flex rounded-full px-3 py-1 text-sm font-semibold tracking-wide bg-white/8 text-white/60">Total Clients</span>
          </div>
        </section>
        <section aria-labelledby="aos-projects-title" className="relative flex min-h-[220px] flex-col rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
          <div className="flex absolute items-center top-3 right-3">
            <DashboardCardAction label="projects" page="projects" onNavigate={onNavigate} />
          </div>
          <h4 id="aos-projects-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Projects</h4>
          {topProjects.length ? <div className="mt-7 mb-6 min-w-0">
            {topProjects.map((project) => <div key={project.id} className="min-w-0">
              <p className="truncate text-[25px] leading-[2rem] font-[300] tracking-wide text-white">{project.name}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="truncate text-[14px] font-[500] tracking-wider text-white/65">{data.clients.find((client) => client.id === project.clientId)?.name || "Client not set"}</span>
                <div className="flex items-center justify-end"><Tag tone={projectStatusTone(project.status)}>{project.status}</Tag></div>
              </div>
            </div>)}
          </div> : <EmptyState title="No projects yet" detail="Create a project to track its progress here." />}
          <div className="mt-auto flex items-end justify-between pt-4">
            <p className="text-[47px] leading-none font-[600] text-white">{String(data.projects.length).padStart(2, "0")}</p>
            <span className="inline-flex rounded-full px-3 py-1 text-sm font-semibold tracking-wide bg-white/8 text-white/60">Total Projects</span>
          </div>
        </section>
        <section aria-labelledby="aos-activity-title" className="rounded-[40px] bg-primary/6 backdrop-blur-[.55px] p-2">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-3 pt-3 sm:px-6 sm:pt-6">
            <h4 id="aos-activity-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Recent Invoices</h4>
            <div className="flex absolute items-center top-3 right-3">
              <DashboardCardAction label="invoices" page="invoices" onNavigate={onNavigate} />
            </div>
          </div>
          {recentInvoices.length ? <div className="mt-5 flex flex-col gap-2">
            {recentInvoices.map((invoice) => {
              const client = data.clients.find((item) => item.id === invoice.clientId)?.name || "Client not set";
              const milestone = data.milestones.find((item) => item.id === invoice.milestoneId)?.name || "Milestone not set";
              return <article key={invoice.id} className="relative flex min-w-0 flex-col rounded-[36px] bg-white/.8 p-5 backdrop-blur-[.55px] sm:p-6">
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-[14px] font-[600] tracking-wide text-white/80">{projectName(invoice.projectId)}
                    <span className="truncate text-[14px] font-[600] text-white/70 tracking-wide">. {client}</span>
                  </p>
                  <p className="truncate text-[14px] font-[500] text-white/50 tracking-wider">{milestone}</p>
                </div>
                <div className="mt-auto flex min-w-0 items-end justify-between gap-3 pt-4">
                  <span className="truncate text-2xl leading-[1] font-semibold tracking-wide sm:text-[22px] text-white">{currency.format(Number(invoice.amount) || 0)}</span>
                  <span className="inline-flex rounded-full px-3 py-1 text-sm font-semibold tracking-wide bg-white/8 text-white/60">{invoice.number}</span>
                </div>
              </article>;
            })}
          </div> : <EmptyState title="No invoices yet" detail="Invoices and payment activity will appear here." />}
        </section>
      </div>
      <div className="grid min-w-0 content-start gap-2">
        <section aria-label="Proposal, invoice and available funds summary" className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
          {summaryCards.map((card) => <article key={card.title} className="relative flex min-h-[180px] min-w-0 flex-col rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">{card.title}</h4>
              <div className="flex absolute items-center top-3 right-3">
                <DashboardCardAction label={card.title.toLowerCase()} page={card.page} onNavigate={onNavigate} />
              </div>
            </div>
            <div className="mt-auto flex items-end justify-between gap-3 pt-6">
              <p className={`truncate text-2xl leading-[1] font-semibold tracking-tight sm:text-[clamp(1.5rem,2vw,2rem)] ${card.accent}`}>{card.value}</p>
              <Tag tone={card.tone}>{card.badge}</Tag>
            </div>
          </article>)}
        </section>
        <section aria-labelledby="aos-sales-title" className="min-w-0 rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
          <div className="flex absolute items-center top-3 right-3">
            <DashboardCardAction label="account" page="account" onNavigate={onNavigate} />
          </div>
          <div>
            <h4 id="aos-sales-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Sales preview</h4>
          </div>
          <div className="mt-6 w-full">
            <svg role="img" aria-label="Monthly sales, approved proposal value, and collections for the past twelve months" viewBox="0 0 900 290" className="h-auto w-full overflow-visible">
              {[0, 1, 2, 3, 4].map((tick) => {
                const y = chart.bottom - (chartHeight * tick) / 4;
                return <g key={tick}>
                  <line x1={chart.left} x2={chart.right} y1={y} y2={y} stroke="rgb(255 255 255 / 10%)" strokeDasharray={tick === 0 ? undefined : "4 7"} />
                  <text x={chart.left - 12} y={y + 4} textAnchor="end" fill="rgb(255 255 255 / 45%)" fontSize="11">{compactCurrency.format(tickStep * tick)}</text>
                </g>;
              })}
              {months.map((month, index) => {
                const x = chart.left + (chartWidth * index) / Math.max(1, months.length - 1);
                return <text key={month.key} x={x} y={chart.bottom + 26} textAnchor="middle" fill="rgb(255 255 255 / 50%)" fontSize="11">{month.label}</text>;
              })}
              <path d={salesPath} fill="none" stroke="#bbff00" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d={targetPath} fill="none" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d={collectedPath} fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              {months.map((month, index) => {
                const x = chart.left + (chartWidth * index) / Math.max(1, months.length - 1);
                return <g key={`${month.key}-points`}>
                  <circle cx={x} cy={chart.bottom - (month.invoiced / chartMax) * chartHeight} r="3" fill="#bbff00"><title>{`${month.label}: Sales ${currency.format(month.invoiced)}`}</title></circle>
                  <circle cx={x} cy={chart.bottom - (month.target / chartMax) * chartHeight} r="3" fill="#fb7185"><title>{`${month.label}: Approved proposals ${currency.format(month.target)}`}</title></circle>
                  <circle cx={x} cy={chart.bottom - (month.collected / chartMax) * chartHeight} r="3" fill="#fbbf24"><title>{`${month.label}: Collections ${currency.format(month.collected)}`}</title></circle>
                </g>;
              })}
            </svg>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-white/55">Monthly invoicing, approved proposal value, and payments received.</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-white/60">
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-primary" />Sales</span>
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-red-400" />Approved proposals</span>
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-amber-400" />Collections</span>
            </div>
          </div>
          {!data.invoices.length && !data.proposals.length && <p className="mt-2 text-sm font-semibold text-white/45">Your sales chart will fill in as proposals are approved and invoices are recorded.</p>}
        </section>
        <section aria-labelledby="aos-account-title" className="rounded-[40px] bg-white/3 backdrop-blur-[.55px] p-2">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-3 pt-3 sm:px-6 sm:pt-6">
            <h4 id="aos-account-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Account Snapshot</h4>
            <div className="flex absolute items-center top-3 right-3">
              <DashboardCardAction label="account" page="account" onNavigate={onNavigate} />
            </div>
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
            {metrics.map((metric) => <article key={metric.title} className="relative min-w-0 min-h-[160px] flex flex-col rounded-[36px] bg-white/.6 backdrop-blur-[.55px] p-5 sm:p-7">
              <div className="flex items-start justify-between gap-1">
                <h4 className="text-[14px] leading-[13px] uppercase font-[600] tracking-[.5px]">{metric.title}</h4>
                <div className="flex absolute items-center top-3 right-3">
                  <DashboardCardAction label={metric.title.toLowerCase()} page="account" onNavigate={onNavigate} />
                </div>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className={`truncate text-2xl leading-[1] font-semibold tracking-normal sm:text-[clamp(1.5rem,2vw,1.7rem)] ${metric.accent}`}>{metric.value}</p>
                <Tag tone={metric.tone}>{metric.note}</Tag>
              </div>
            </article>)}
          </div>
        </section>
      </div>
    </div>
  </div>;
}

function NextStep({ text, onClick }: { text: string; onClick: () => void }) {
  return <button onClick={onClick} className="mt-5 flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-full bg-blue-400/10 px-6 text-left text-[14px] capitalize font-[600] tracking-wide text-blue-400/90 transition hover:text-blue-500 hover:bg-blue-500/15"><span>{text}</span><ArrowRight size={16} className="shrink-0 text-blue-300/80" /></button>;
}

function RecordEditor({ kind, id, prefill, data, onClose, onSave }: { kind: EditorKind; id?: string; prefill?: Record<string, string>; data: AosData; onClose: () => void; onSave: (values: Record<string, string>) => void }) {
  const existing = id ? (data[kind].find((item) => item.id === id) as unknown as Record<string, string> | undefined) : undefined;
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial = { ...editorDefaults(kind, data), ...existing, ...prefill };
    if (kind === "proposals") {
      const project = data.projects.find((item) => item.id === initial.projectId);
      const milestones = data.milestones.filter((item) => item.projectId === project?.id);
      const savedAmounts = existing?.milestoneAmounts && typeof existing.milestoneAmounts === "object" ? existing.milestoneAmounts as Record<string, string> : {};
      milestones.forEach((milestone) => { initial[`milestoneAmount:${milestone.id}`] = savedAmounts[milestone.id] ?? milestone.amount; });
    }
    return initial;
  });
  const [invoiceLines, setInvoiceLines] = useState<InvoiceServiceLine[]>(() => {
    if (kind !== "invoices") return [];
    const saved = (existing as unknown as { serviceBreakdown?: InvoiceServiceLine[] } | undefined)?.serviceBreakdown;
    if (Array.isArray(saved) && saved.length) return saved.map((line) => ({ category: line.category ?? "", amount: String(line.amount ?? "0") }));
    return [{ category: "", amount: String(values.amount ?? "0") }];
  });
  const set = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const projectMilestones = data.milestones.filter((milestone) => milestone.projectId === values.projectId);
  const selectedMilestone = data.milestones.find((milestone) => milestone.id === values.milestoneId);
  const invoiceLineTotal = invoiceLines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
  const invoiceLineMatchesMilestone = Boolean(selectedMilestone) && Math.round(invoiceLineTotal * 100) === Math.round(Number(selectedMilestone?.amount) * 100);
  const invoiceCanSave = invoiceLineMatchesMilestone && invoiceLines.every((line) => line.category && Number.isFinite(Number(line.amount)) && Number(line.amount) >= 0);
  const availableMilestones = data.milestones.filter((milestone) => !data.invoices.some((invoice) => invoice.milestoneId === milestone.id) && data.proposals.some((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(milestone.id) || proposal.milestoneId === milestone.id)));
  const fields: ReactNode[] = [];
  const input = (key: string, label: string, options: { type?: string; required?: boolean; placeholder?: string; wide?: boolean } = {}) => <TextField key={key} label={label} type={options.type} required={options.required} placeholder={options.placeholder} value={values[key] ?? ""} onChange={(value) => set(key, value)} wide={options.wide} />;
  const select = (key: string, label: string, options: { value: string; label: string }[], required = true) => <SelectField key={key} label={label} value={values[key] ?? ""} options={options} required={required} onChange={(value) => {
    if (kind === "proposals" && key === "clientId") setValues((current) => ({ ...current, clientId: value, projectId: "", milestoneId: "" }));
    else if (kind === "proposals" && key === "projectId") {
      const project = data.projects.find((item) => item.id === value);
      const projectMilestones = data.milestones.filter((milestone) => milestone.projectId === value);
      setValues((current) => ({ ...current, projectId: value, clientId: project?.clientId ?? "", ...Object.fromEntries(projectMilestones.map((milestone) => [`milestoneAmount:${milestone.id}`, current[`milestoneAmount:${milestone.id}`] ?? milestone.amount])) }));
    } else if (kind === "invoices" && key === "milestoneId") {
      const milestone = data.milestones.find((item) => item.id === value);
      const project = data.projects.find((item) => item.id === milestone?.projectId);
      const projectCategory = serviceOptions.find((service) => service.name === project?.service)?.name ?? "";
      setValues((current) => ({ ...current, milestoneId: value, amount: milestone?.amount ?? current.amount, dueDate: milestone?.dueDate || current.dueDate }));
      setInvoiceLines([{ category: projectCategory, amount: milestone?.amount ?? "0" }]);
    } else set(key, value);
  }} />;
  const area = (key: string, label: string, wide = true) => <TextArea key={key} label={label} value={values[key] ?? ""} onChange={(value) => set(key, value)} wide={wide} />;

  if (kind === "clients") {
    fields.push(input("name", "Client / company name", { required: true }), input("contact", "Contact person"), input("email", "Email", { type: "email" }), input("phone", "Phone"), input("country", "Country"));
  } else if (kind === "projects") {
    fields.push(select("clientId", "Client", data.clients.map((client) => ({ value: client.id, label: client.name }))), input("name", "Project name", { required: true }), input("startDate", "Start date", { type: "date" }), input("dueDate", "Due date", { type: "date" }));
  } else if (kind === "proposals") {
    const projectOptions = data.projects.filter((project) => !values.clientId || project.clientId === values.clientId).map((project) => ({ value: project.id, label: `${project.name} · ${data.clients.find((client) => client.id === project.clientId)?.name ?? "Client"}` }));
    const sum = projectMilestones.reduce((amount, milestone) => amount + (Number(values[`milestoneAmount:${milestone.id}`] ?? milestone.amount) || 0), 0);
    fields.push(
      select("clientId", "Client", data.clients.map((client) => ({ value: client.id, label: client.name }))),
      select("projectId", "Project", projectOptions),
      input("title", "Proposal title", { required: true }),
      input("validUntil", "Proposal valid until", { type: "date" }),
      !id && (
        <div key="proposal-milestones" className="rounded-2xl border border-white/10 bg-black/15 p-4 sm:col-span-2">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
            <h4 className="text-[18px] font-[500] text-white">Milestones</h4>
            <span className="text-sm font-semibold text-white/55">{projectMilestones.length} included</span>
          </div>
          {projectMilestones.length ? 
          <div className="divide-y divide-white/[.05]">{projectMilestones.map((milestone, index) => 
          <div key={milestone.id} className="grid gap-3 py-1 first:pt-0 last:pb-0 sm:grid-cols-[28px_minmax(0,1fr)_200px]">
            <span className="pt-2 text-sm font-bold text-white/45">{String(index + 1).padStart(2, "0")}</span>
            <p className="pt-2 text-sm font-semibold text-white">{milestone.name}</p>
            <label className="flex min-w-0 items-center gap-2">
              <span className="ms-4 text-sm font-bold uppercase tracking-wide text-white/50">USD</span>
              <input aria-label={`Agreed amount in USD for ${milestone.name}`} type="text" min="0" step="0.01" value={values[`milestoneAmount:${milestone.id}`] ?? milestone.amount} onChange={(event) => set(`milestoneAmount:${milestone.id}`, event.target.value)} className="h-11 min-w-0 w-full text-end rounded-full border border-white/10 bg-black/20 px-4 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/55"/>
            </label>
          </div>)}</div> : <p className="text-sm font-semibold text-amber-100">Add all project milestones before creating its proposal.</p>}
          <div className="mt-1 flex justify-between border-t border-white/10 pt-4 text-sm font-[600]">
            <span className="text-white/50">Total Price of Project</span>
            <span className="text-[#bbff00]">{currency.format(sum)}</span>
          </div>
        </div>
      ),
      area("scope", "Project Scopes"),
      area("terms", "Conditions/Notes"),
    );
  } else if (kind === "invoices") {
    fields.push(
      select("milestoneId", "Project milestone", availableMilestones.map((milestone) => ({ value: milestone.id, label: `${data.projects.find((project) => project.id === milestone.projectId)?.name ?? "Project"} · ${milestone.name}` }))),
      <section key="invoice-breakdown" className="rounded-2xl border border-white/10 bg-black/15 p-4 sm:col-span-2 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-bold text-white">Service breakdown</h3><p className="mt-1 text-sm font-semibold text-white/55">Split this milestone invoice across service categories.</p></div>{selectedMilestone && <p className="text-sm font-semibold text-white/70">Milestone total <span className="ml-1 font-bold text-primary">{currency.format(Number(selectedMilestone.amount) || 0)}</span></p>}</div>
        <div className="space-y-3">{invoiceLines.map((line, index) => <div key={`invoice-line-${index}`} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_40px] sm:items-end">
          <label className="block text-sm font-semibold text-white/70"><span className="ms-4">Service category</span><div className="mt-2"><ModalDropdown ariaLabel="Service category" value={line.category} placeholder="Select a category" options={serviceOptions.map((service) => ({ value: service.name, label: service.name }))} onChange={(value) => setInvoiceLines((current) => current.map((item, row) => row === index ? { ...item, category: value } : item))} required /></div></label>
          <label className="block text-sm font-semibold text-white/70"><span className="ms-4">Amount (USD)</span><input required type="number" min="0" step="0.01" value={line.amount} onChange={(event) => setInvoiceLines((current) => current.map((item, row) => row === index ? { ...item, amount: event.target.value } : item))} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-black/20 px-4 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/55" /></label>
          <button type="button" disabled={invoiceLines.length < 2} aria-label={`Remove service line ${index + 1}`} onClick={() => setInvoiceLines((current) => current.filter((_, row) => row !== index))} className="grid size-10 cursor-pointer place-items-center text-white/60 hover:bg-red-400/10 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-30"><X size={17} /></button>
        </div>)}</div>
        <button type="button" onClick={() => setInvoiceLines((current) => [...current, { category: "", amount: "0" }])} className="mt-4 inline-flex min-h-10 cursor-pointer items-center gap-2 bg-transparent px-1 text-sm font-bold text-primary hover:text-white"><Plus size={16} />Add service category</button>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4"><p className="text-sm font-bold text-white/75">Invoice total</p><p className="text-sm font-bold text-white">{currency.format(invoiceLineTotal)}</p></div>
        {selectedMilestone && <p aria-live="polite" className={`mt-2 text-sm font-semibold ${invoiceLineMatchesMilestone ? "text-emerald-200" : "text-amber-100"}`}>{invoiceLineMatchesMilestone ? "Breakdown matches the agreed milestone amount." : `Adjust the allocation by ${currency.format(Math.abs(Number(selectedMilestone.amount) - invoiceLineTotal))} to match the milestone amount.`}</p>}
      </section>,
      input("number", "Invoice number", { required: true }), input("issueDate", "Issue date", { type: "date", required: true }), input("dueDate", "Due date", { type: "date" }),
    );
  } else {
    fields.push(input("name", "Expense name", { required: true }), input("category", "Category"), input("amount", "Amount (USD)", { type: "number", required: true }), input("date", "Date", { type: "date", required: true }), area("notes", "Notes"));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind === "projects" && !data.clients.some((client) => client.id === values.clientId)) return;
    if (kind === "proposals" && (!data.clients.some((client) => client.id === values.clientId) || !data.projects.some((project) => project.id === values.projectId) || !projectMilestones.length)) return;
    if (kind === "invoices" && (!selectedMilestone || !invoiceCanSave)) return;
    onSave(kind === "invoices" ? { ...values, amount: invoiceLineTotal.toFixed(2), serviceBreakdown: JSON.stringify(invoiceLines) } : values);
  }

  return <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-primary/1 p-4 backdrop-blur-[30px]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-25"
      style={{
        backgroundImage: `linear-gradient(rgb(187 255 0 / 15%) 1px, transparent 1px), linear-gradient(90deg, rgb(187 255 0 / 15%) 1px, transparent 1px)`,
        backgroundSize: "3px 3px",
      }}
    />
    <section role="dialog" aria-modal="true" aria-labelledby="aos-editor-title" className="my-auto w-full max-w-[700px] rounded-[26px] bg-black/45 backdrop-blur-[40px] p-5 sm:rounded-[42px] sm:p-10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h4 id="aos-editor-title" className="text-[36px] capitalize font-[300]">{id ? `Edit ${singular[kind].toLowerCase()}` : `Add ${singular[kind].toLowerCase()}`}</h4>
        </div>
        <button onClick={onClose} aria-label="Close form" className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-red-400/20 text-red-400/70 hover:bg-red-400/30 hover:text-red-500">
          <X size={21} />
        </button>
      </div>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">{fields}
        <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onClose} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-red-400/10 ps-1 pe-6 text-base font-semibold capitalize text-red-300 transition-colors hover:bg-red-400/20 hover:text-red-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-red-400/15"><X size={17} /></span>Cancel</button>
          <button disabled={kind === "invoices" && !invoiceCanSave} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-emerald-400/10 ps-1 pe-6 text-base font-semibold capitalize text-emerald-300 transition-colors hover:bg-emerald-400/20 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-400/15"><Check size={17} /></span>Save {singular[kind].toLowerCase()}
          </button>
        </div>
      </form>
    </section>
  </div>;
}

function editorDefaults(kind: EditorKind, data: AosData): Record<string, string> {
  if (kind === "projects") return { clientId: data.clients[0]?.id ?? "", startDate: today() };
  if (kind === "proposals") {
    const project = data.projects.find((item) => data.milestones.some((milestone) => milestone.projectId === item.id)) ?? data.projects[0];
    const milestones = data.milestones.filter((item) => item.projectId === project?.id);
    return { clientId: project?.clientId ?? data.clients[0]?.id ?? "", projectId: project?.id ?? "", ...Object.fromEntries(milestones.map((milestone) => [`milestoneAmount:${milestone.id}`, milestone.amount])), title: project?.name ?? "", status: "Draft", version: "1" };
  }
  if (kind === "invoices") return { proposalId: "", amount: "0", number: `REL-${new Date().getFullYear()}-${String(data.invoices.length + 1).padStart(4, "0")}`, issueDate: today(), dueDate: plusDays(14) };
  if (kind === "expenses") return { amount: "0", date: today() };
  return {};
}

function TextField({ label, value, onChange, type = "text", required = false, placeholder, wide = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; placeholder?: string; wide?: boolean }) {
  return <label className={`block min-w-0 text-sm font-semibold text-white/75 ${wide ? "sm:col-span-2" : ""}`}><span className="ms-4">{label}</span><input type={type} required={required} min={type === "number" ? "0" : undefined} step={type === "number" ? "0.01" : undefined} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} style={type === "date" ? { colorScheme: "dark", accentColor: "#bbff00" } : undefined} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-black/20 px-4 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/55" /></label>;
}

function TextArea({ label, value, onChange, wide = true }: { label: string; value: string; onChange: (value: string) => void; wide?: boolean }) {
  return <label className={`block min-w-0 text-sm font-semibold text-white/75 ${wide ? "sm:col-span-2" : ""}`}><span className="ms-4">{label}</span><textarea value={value} onChange={(event) => onChange(event.target.value)} rows={3} className="mt-2 w-full rounded-[24px] border border-white/10 bg-black/20 px-4 py-3 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/55" /></label>;
}

function SelectField({ label, value, options, onChange, required = true }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; required?: boolean }) {
  return <label className="block min-w-0 text-sm font-semibold text-white/75"><span className="ms-4">{label}</span><div className="mt-2"><ModalDropdown ariaLabel={label} value={value} placeholder={`Select ${label.toLowerCase()}`} options={options} onChange={onChange} required={required} /></div></label>;
}

function ModalDropdown({ ariaLabel, value, placeholder, options, onChange, required = false }: { ariaLabel: string; value: string; placeholder: string; options: { value: string; label: string }[]; onChange: (value: string) => void; required?: boolean }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const width = Math.min(Math.max(anchor.width, 220), window.innerWidth - 24);
      const left = Math.max(12, Math.min(window.innerWidth - width - 12, anchor.left));
      const menuHeight = menuRef.current?.offsetHeight ?? 260;
      const below = anchor.bottom + 8;
      const top = below + menuHeight <= window.innerHeight - 12 ? below : Math.max(12, anchor.top - menuHeight - 8);
      setPosition({ top, left, width });
    };
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  return <>
    <button ref={triggerRef} type="button" role="combobox" aria-label={ariaLabel} aria-controls={listboxId} aria-haspopup="listbox" aria-expanded={open} aria-required={required} onClick={() => {
      if (!open) {
        const anchor = triggerRef.current?.getBoundingClientRect();
        if (anchor) setPosition({ top: anchor.bottom + 8, left: Math.max(12, anchor.left), width: anchor.width });
      }
      setOpen((current) => !current);
    }} className={`flex h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-full border border-white/10 bg-black/20 px-4 text-left text-sm font-semibold text-white outline-none transition-colors hover:border-white/15 hover:bg-white/[.025] focus-visible:border-primary/45 focus-visible:ring-2 focus-visible:ring-primary/20 ${open ? "border-primary/40" : ""}`}>
      <span className={selected ? "truncate text-white" : "truncate text-white/40"}>{selected?.label ?? placeholder}</span>
      <ChevronDown aria-hidden="true" size={16} className={`shrink-0 text-white/55 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && typeof document !== "undefined" && createPortal(<div ref={menuRef} id={listboxId} role="listbox" aria-label={ariaLabel} style={{ position: "fixed", top: position.top, left: position.left, width: position.width, zIndex: 10010 }} className="flex max-h-[min(50vh,320px)] flex-col gap-1 overflow-y-auto rounded-[24px] border border-white/[.08] bg-secondary p-2 shadow-xl shadow-black/45">
      {options.length ? options.map((option) => <button key={option.value} type="button" role="option" aria-selected={value === option.value} onClick={() => { onChange(option.value); setOpen(false); triggerRef.current?.focus(); }} className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-full px-4 text-left text-sm font-semibold transition-colors ${value === option.value ? "bg-primary/10 text-primary" : "text-white/80 hover:bg-white/[.08] hover:text-white"}`}><span className="truncate">{option.label}</span>{value === option.value && <Check aria-hidden="true" size={15} className="shrink-0" />}</button>) : <p className="px-4 py-3 text-sm font-semibold text-white/50">No options available</p>}
    </div>, document.body)}
  </>;
}
