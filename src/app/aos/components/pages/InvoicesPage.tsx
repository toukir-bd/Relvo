"use client";
import { Check, Download, Eye, ListPlus, Mail, Plus, Trash2 } from "lucide-react";
import type { Invoice } from "@/app/aos/lib/types";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, currency, EmptyState, Panel, Tag, today } from "@/app/aos/components/AosUI";
import { MenuAction, RowActionMenu } from "@/app/aos/components/shared/RowActionMenu";

export function InvoicesPage({ rows, projectFilter, clientName, projectName, milestoneName, busyId, canCreateProposalInvoice, onCreateProposalInvoice, onSend, onMarkPaid, onDelete, onPreview, onDownload, onEditCategories }: {
  rows: Invoice[];
  projectFilter: string;
  clientName: (id: string) => string;
  projectName: (id: string) => string;
  milestoneName: (id: string) => string;
  busyId: string;
  canCreateProposalInvoice: (projectId: string) => boolean;
  onCreateProposalInvoice: (projectId: string) => void;
  onSend: (invoice: Invoice, action: "invoice" | "receipt") => void;
  onMarkPaid: (invoice: Invoice) => void;
  onDelete: (id: string) => void;
  onPreview: (invoice: Invoice) => void;
  onDownload: (invoice: Invoice) => void;
  onEditCategories: (invoice: Invoice) => void;
}) {
  const visibleRows = projectFilter ? rows.filter((invoice) => invoice.projectId === projectFilter) : rows;
  const invoicesByProject = Array.from(visibleRows.reduce((groups, invoice) => {
    const projectInvoices = groups.get(invoice.projectId) ?? [];
    projectInvoices.push(invoice);
    groups.set(invoice.projectId, projectInvoices);
    return groups;
  }, new Map<string, Invoice[]>()));

  return <Panel title="Invoices" showHeading={false}>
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
        </thead>
        {invoicesByProject.map(([projectId, projectInvoices]) => {
          const proposalLinkedGroup = projectInvoices.some((invoice) => Boolean(invoice.proposalId));
          return <tbody key={projectId} className={AOS_TABLE_BODY}>
            <tr className="bg-[#bbff00]/[.045]">
              <th colSpan={7} className="px-4 py-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><span className="text-[22px] font-[300] text-white">{projectName(projectId)}</span>
                    <span className="ml-3 text-[16px] font-semibold text-white/50">{clientName(projectInvoices[0]?.clientId ?? "")}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-3">
                    {proposalLinkedGroup && <button type="button" onClick={() => onCreateProposalInvoice(projectId)} disabled={!canCreateProposalInvoice(projectId)} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-emerald-400/10 px-4 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-40"><Plus size={16} />Proposal Invoice</button>}
                    <span className="text-[20px] font-[400] text-[#bbff00]">{projectInvoices.length} invoice{projectInvoices.length === 1 ? "" : "s"} · {currency.format(projectInvoices.reduce((sum, invoice) => sum + (Number(invoice.amount) || 0), 0))}</span>
                  </div>
                </div>
              </th>
            </tr>
            {projectInvoices.map((invoice) => <InvoiceTableRow key={invoice.id} invoice={invoice} milestoneName={milestoneName} busyId={busyId} onSend={onSend} onMarkPaid={onMarkPaid} onDelete={onDelete} onPreview={onPreview} onDownload={onDownload} onEditCategories={onEditCategories} />)}
          </tbody>;
        })}
      </table>
    </div> : <EmptyState title={projectFilter ? "No invoices for this project" : "No invoices yet"} detail="Create an individual milestone invoice or a proposal invoice from the page actions above." />}
  </Panel>;
}

function InvoiceTableRow({ invoice, milestoneName, busyId, onSend, onMarkPaid, onDelete, onPreview, onDownload, onEditCategories }: {
  invoice: Invoice;
  milestoneName: (id: string) => string;
  busyId: string;
  onSend: (invoice: Invoice, action: "invoice" | "receipt") => void;
  onMarkPaid: (invoice: Invoice) => void;
  onDelete: (id: string) => void;
  onPreview: (invoice: Invoice) => void;
  onDownload: (invoice: Invoice) => void;
  onEditCategories: (invoice: Invoice) => void;
}) {
  const late = invoice.status !== "Paid" && Boolean(invoice.dueDate) && invoice.dueDate < today();
  const isIndividualDraft = invoice.status === "Draft" && invoice.invoiceType !== "proposal" && (invoice.milestoneIds?.length ?? 1) <= 1;
  return <tr className={AOS_TABLE_ROW}>
    <td className="px-4 py-4 font-semibold text-white">{invoice.number}</td>
    <td className="px-4 py-4 text-white/65"><p>{invoice.milestoneIds?.length && invoice.milestoneIds.length > 1 ? `${invoice.milestoneIds.length} milestones · ${invoice.invoiceType === "proposal" ? "Proposal invoice" : "Combined invoice"}` : milestoneName(invoice.milestoneId)}</p>{invoice.serviceBreakdown?.length > 0 && <p className="mt-1 max-w-[260px] text-sm font-semibold text-white/45">{invoice.serviceBreakdown.map((line) => line.category).filter(Boolean).join(" · ")}</p>}</td>
    <td className="px-4 py-4 text-white/55">{invoice.issueDate || "—"}</td>
    <td className="px-4 py-4 text-white/55">{invoice.dueDate || "—"}</td>
    <td className="px-4 py-4 font-semibold text-white">{currency.format(Number(invoice.amount) || 0)}</td>
    <td className="px-4 py-4"><div className="flex items-center gap-2"><Tag tone={invoice.status === "Paid" ? "green" : late ? "amber" : invoice.status === "Sent" ? "lime" : "default"}>{late ? "Overdue" : invoice.status}</Tag>{invoice.status === "Paid" && <span className="text-sm font-semibold text-white/45">{invoice.paidDate || "—"}</span>}</div></td>
    <td className="px-4 py-3 text-right"><RowActionMenu label={`invoice ${invoice.number}`}>
      {isIndividualDraft && <MenuAction tone="info" onClick={() => onEditCategories(invoice)}><ListPlus size={15} />{invoice.serviceBreakdown?.length ? "Edit categories" : "Add categories"}</MenuAction>}
      <MenuAction tone="info" onClick={() => onPreview(invoice)}><Eye size={15} />View invoice</MenuAction>
      <MenuAction tone="orange" onClick={() => onDownload(invoice)}><Download size={15} />Download PDF</MenuAction>
      {invoice.status === "Draft" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "invoice")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Email invoice"}</MenuAction>}
      {invoice.status === "Sent" && <MenuAction tone="success" disabled={busyId === invoice.id} onClick={() => onMarkPaid(invoice)}><Check size={15} />{busyId === invoice.id ? "Sending receipt…" : "Mark paid & email"}</MenuAction>}
      {invoice.status === "Paid" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "receipt")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Resend receipt"}</MenuAction>}
      <MenuAction tone="danger" onClick={() => onDelete(invoice.id)}><Trash2 size={15} />Delete invoice</MenuAction>
    </RowActionMenu></td>
  </tr>;
}
