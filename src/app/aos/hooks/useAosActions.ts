import type { Dispatch, SetStateAction } from "react";
import { makeInvoicePdfAttachment, makePdfAttachment, proposalPdfLines } from "@/app/aos/lib/pdf";
import { plusDays, today } from "@/app/aos/lib/date";
import { singular, type EditorKind, type EditorState } from "@/app/aos/lib/editor";
import { makeId, parseInvoiceServiceBreakdown, recordBase, syncProjectPaymentStatus, upsert } from "@/app/aos/lib/workspace";
import { normalizeAosData, type AosData, type Client, type Expense, type Invoice, type Milestone, type Project, type Proposal, type WorkflowPage } from "@/app/aos/lib/types";

type ActionsOptions = {
  data: AosData;
  setData: Dispatch<SetStateAction<AosData>>;
  setActivePage: Dispatch<SetStateAction<WorkflowPage>>;
  setEditor: Dispatch<SetStateAction<EditorState>>;
  setMilestoneProjectId: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setEmailBusyId: Dispatch<SetStateAction<string>>;
};

export function useAosActions({ data, setData, setActivePage, setEditor, setMilestoneProjectId, setNotice, setEmailBusyId }: ActionsOptions) {
  const currentClient = (id: string) => data.clients.find((client) => client.id === id);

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
        const prior = existing as Invoice | undefined;
        const milestone = current.milestones.find((item) => item.id === values.milestoneId);
        const project = current.projects.find((item) => item.id === milestone?.projectId);
        const approvedProposal = milestone && current.proposals.find((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(milestone.id) || proposal.milestoneId === milestone.id));
        if (!milestone || !project || !approvedProposal || !current.clients.some((client) => client.id === project.clientId)) return current;
        if (current.invoices.some((item) => item.id !== prior?.id && (item.milestoneId === milestone.id || item.milestoneIds?.includes(milestone.id)))) return current;
        const invoice: Invoice = { ...base, number: (values.number ?? "").trim() || prior?.number || `REL-${new Date().getFullYear()}-${String(current.invoices.length + 1).padStart(4, "0")}`, proposalId: approvedProposal.id, projectId: project.id, milestoneId: milestone.id, milestoneIds: [milestone.id], invoiceType: "milestone", clientId: project.clientId, amount: values.amount || milestone.amount || "0", serviceBreakdown: parseInvoiceServiceBreakdown(values.serviceBreakdown), issueDate: values.issueDate || today(), dueDate: values.dueDate ?? "", status: prior?.status ?? (values.status || "Draft") as Invoice["status"], paidDate: prior?.paidDate ?? "", invoiceSentAt: prior?.invoiceSentAt ?? "", receiptSentAt: prior?.receiptSentAt ?? "" };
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

  function createInvoicesForProposals(proposals: Proposal[]) {
    const invoiceYear = new Date().getFullYear();
    let sequence = data.invoices.reduce((highest, invoice) => {
      const match = invoice.number.match(new RegExp(`^REL-${invoiceYear}-(\\d+)$`));
      return Math.max(highest, match ? Number(match[1]) : 0);
    }, 0);
    const newInvoices = proposals.flatMap((proposal) => {
      if (proposal.status !== "Approved" || data.invoices.some((invoice) => invoice.proposalId === proposal.id && invoice.invoiceType === "proposal")) return [];
      const includedMilestones = proposal.milestoneIds.map((id) => data.milestones.find((item) => item.id === id)).filter((item): item is Milestone => Boolean(item));
      const project = data.projects.find((item) => item.id === proposal.projectId);
      if (!includedMilestones.length || !project || !data.clients.some((client) => client.id === project.clientId)) return [];
      if (includedMilestones.some((milestone) => data.invoices.some((invoice) => invoice.milestoneId === milestone.id || invoice.milestoneIds?.includes(milestone.id)))) return [];
      sequence += 1;
      const amount = includedMilestones.reduce((sum, milestone) => sum + (Number(proposal.milestoneAmounts[milestone.id] ?? milestone.amount) || 0), 0).toFixed(2);
      const dueDates = includedMilestones.map((milestone) => milestone.dueDate).filter(Boolean).sort();
      return [{
        ...recordBase(),
        number: `REL-${invoiceYear}-${String(sequence).padStart(4, "0")}`,
        proposalId: proposal.id,
        projectId: project.id,
        milestoneId: includedMilestones[0].id,
        milestoneIds: includedMilestones.map((milestone) => milestone.id),
        invoiceType: "proposal" as const,
        clientId: project.clientId,
        amount,
        serviceBreakdown: [],
        issueDate: today(),
        dueDate: dueDates[0] || plusDays(14),
        status: "Draft" as const,
        paidDate: "",
        invoiceSentAt: "",
        receiptSentAt: "",
      } satisfies Invoice];
    });

    if (!newInvoices.length) {
      setNotice("No approved proposals are ready for a combined invoice. Each proposal can be invoiced once, before any of its milestones are invoiced separately.");
      return;
    }

    setData((current) => {
      const invoicedMilestones = new Set(current.invoices.flatMap((invoice) => invoice.milestoneIds?.length ? invoice.milestoneIds : [invoice.milestoneId]));
      const invoicesToAdd = newInvoices.filter((invoice) => invoice.milestoneIds?.every((id) => !invoicedMilestones.has(id)));
      return invoicesToAdd.length ? { ...current, invoices: [...current.invoices, ...invoicesToAdd] } : current;
    });
    setNotice(`${newInvoices.length} proposal invoice${newInvoices.length === 1 ? "" : "s"} saved with all included milestones.`);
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
      if (!project || current.proposals.some((proposal) => proposal.projectId === projectId && proposal.status === "Approved")) return current;
      const existing = current.milestones.filter((item) => item.projectId === projectId);
      const invoices = current.invoices;
      const milestoneIsLocked = (milestoneId: string) => invoices.some((invoice) => invoice.milestoneId === milestoneId || invoice.milestoneIds?.includes(milestoneId)) || current.proposals.some((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(milestoneId) || proposal.milestoneId === milestoneId));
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
    setNotice(sentProposalNeedsReview ? "Milestones saved. The updated proposal is back in draft for review before sending again." : "Project milestones saved. The proposal includes the full schedule. After approval, create one invoice for all milestones or invoice them individually.");
  }

  function approveProposal(proposal: Proposal) {
    setData((current) => {
      const milestones = current.milestones.map((milestone) => proposal.milestoneIds.includes(milestone.id) ? { ...milestone, amount: proposal.milestoneAmounts[milestone.id] ?? milestone.amount } : milestone);
      const acceptedProjects = current.projects.map((project) => project.id === proposal.projectId ? { ...project, status: "In Progress" as const } : project);
      return { ...current, proposals: current.proposals.map((item) => item.id === proposal.id ? { ...item, status: "Approved" } : item), milestones, projects: syncProjectPaymentStatus(acceptedProjects, milestones, current.invoices, proposal.projectId) };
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
      const response = await fetch("/aos/api/invoices/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "proposal", recipient: client.email, clientName: client.contact || client.name, title: proposal.title, version: proposal.version, amount: proposal.amount, scope: proposal.scope, terms: proposal.terms, validUntil: proposal.validUntil, attachment: await makePdfAttachment(`Proposal-${proposal.title}`, proposalPdfLines(proposal, client, data.milestones)) }) });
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
    const invoiceMilestones = (invoice.milestoneIds?.length ? invoice.milestoneIds : [invoice.milestoneId]).map((id) => data.milestones.find((item) => item.id === id)).filter((item): item is Milestone => Boolean(item));
    if (!client?.email) { setNotice("Add an email address to this client before sending the invoice or receipt."); return; }
    setEmailBusyId(invoice.id);
    setNotice("");
    try {
      const attachment = action === "invoice" ? await makeInvoicePdfAttachment(`Invoice-${invoice.number}`, invoice, { client, projectName: project?.name, milestones: invoiceMilestones, milestoneNames: invoiceMilestones.map((item) => item.name), proposalTitle: proposal?.title, proposalTerms: proposal?.terms }) : undefined;
      const milestoneName = invoiceMilestones.map((item) => item.name).join(", ") || "Agreed scope";
      const response = await fetch("/aos/api/invoices/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, recipient: client.email, clientName: client.contact || client.name, invoiceNumber: invoice.number, amount: invoice.amount, issueDate: invoice.issueDate, dueDate: invoice.dueDate, paidDate: invoice.paidDate || today(), projectName: project?.name ?? proposal?.title ?? "Service", milestoneName, serviceBreakdown: invoice.serviceBreakdown, attachment }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Email could not be sent.");
      const sentAt = new Date().toISOString();
      setData((current) => ({ ...current, invoices: current.invoices.map((item) => item.id === invoice.id ? action === "invoice" ? { ...item, status: "Sent", invoiceSentAt: sentAt } : { ...item, receiptSentAt: sentAt } : item) }));
      setNotice(action === "invoice" ? `Invoice sent to ${client.email}.` : `Payment receipt sent to ${client.email}.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Email could not be sent."); }
    finally { setEmailBusyId(""); }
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
    const protectedByChild = kind === "clients" ? data.projects.some((item) => item.clientId === id) || data.proposals.some((item) => item.clientId === id) : kind === "projects" ? data.milestones.some((item) => item.projectId === id) : kind === "proposals" ? data.invoices.some((item) => item.proposalId === id) : false;
    if (protectedByChild) { setNotice(`This ${singular[kind].toLowerCase()} has linked records. Remove or move those records first.`); return; }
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
      } catch (error) { setNotice(error instanceof Error ? error.message : "Could not import this backup."); }
    };
    reader.readAsText(file);
  }

  return { openEditor, saveRecord, saveProjectMilestones, createInvoicesForProposals, approveProposal, updateProposalStatus, sendProposalEmail, sendInvoiceEmail, markInvoicePaid, deleteRecord, downloadBackup, importBackup };
}
