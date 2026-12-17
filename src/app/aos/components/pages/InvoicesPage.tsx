"use client";
import { Check, Download, Eye, FileText, ListPlus, Mail, Trash2 } from "lucide-react";
import type { Invoice, Project } from "@/app/aos/lib/types";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, currency, EmptyState, Panel, Tag } from "@/app/aos/components/AosUI";
import { MenuAction, RowActionMenu } from "@/app/aos/components/shared/RowActionMenu";
import { today } from "@/app/aos/lib/date";
import { TablePagination, useTablePagination } from "@/app/aos/components/shared/TablePagination";

type InvoicePageRow = { project: Project; invoice: Invoice | null };

export function InvoicesPage({ rows, projects, projectFilter, clientName, projectName, milestoneName, busyId, onOpenProposalInvoice, onEmailProposalInvoice, onSend, onMarkPaid, onDelete, onPreview, onDownload, onEditCategories }: {
  rows: Invoice[];
  projects: Project[];
  projectFilter: string;
  clientName: (id: string) => string;
  projectName: (id: string) => string;
  milestoneName: (id: string) => string;
  busyId: string;
  onOpenProposalInvoice: (projectId: string) => void;
  onEmailProposalInvoice: (projectId: string) => void;
  onSend: (invoice: Invoice, action: "invoice" | "receipt") => void;
  onMarkPaid: (invoice: Invoice) => void;
  onDelete: (id: string) => void;
  onPreview: (invoice: Invoice) => void;
  onDownload: (invoice: Invoice) => void;
  onEditCategories: (invoice: Invoice) => void;
}) {
  const visibleRows = rows.filter((invoice) => invoice.invoiceType !== "proposal" && (!projectFilter || invoice.projectId === projectFilter));
  const groups = visibleRows.reduce((result, invoice) => {
    const projectInvoices = result.get(invoice.projectId) ?? [];
    projectInvoices.push(invoice);
    result.set(invoice.projectId, projectInvoices);
    return result;
  }, new Map<string, Invoice[]>());
  const projectsWithInvoices = projects.filter((project) => !projectFilter || project.id === projectFilter).map((project) => [project, groups.get(project.id) ?? []] as const);
  const tableRows = projectsWithInvoices.reduce<InvoicePageRow[]>((result, [project, invoices]) => {
    if (invoices.length) result.push(...invoices.map((invoice) => ({ project, invoice })));
    else result.push({ project, invoice: null });
    return result;
  }, []);
  const pagination = useTablePagination(tableRows, `${projectFilter}:${tableRows.map((row) => row.invoice?.id ?? row.project.id).join("|")}`);
  const pageGroups = pagination.pageRows.reduce<{ project: Project; invoices: Invoice[] }[]>((result, row) => {
    let group = result[result.length - 1];
    if (!group || group.project.id !== row.project.id) {
      group = { project: row.project, invoices: [] };
      result.push(group);
    }
    if (row.invoice) group.invoices.push(row.invoice);
    return result;
  }, []);

  return <Panel title="Invoices" showHeading={false}>
    {projectsWithInvoices.length ? <div className={AOS_TABLE_WRAP}>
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
        {pageGroups.map(({ project, invoices: projectInvoices }) => {
          const projectId = project.id;
          return <tbody key={projectId} className={AOS_TABLE_BODY}>
            <tr className="bg-[#bbff00]/[.045]">
              <th colSpan={7} className="px-4 py-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><span className="text-[22px] font-[300] text-white">{projectName(projectId)}</span>
                    <span className="ml-3 text-[16px] font-semibold text-white/50">{clientName(project.clientId)}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-3">
                    <button type="button" onClick={() => onOpenProposalInvoice(projectId)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-emerald-400/10 ps-1 pe-5 text-sm font-semibold tracking-wide text-emerald-300 transition-colors hover:bg-emerald-400/20 hover:text-emerald-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-400/15"><FileText size={18} /></span>Proposal Invoice</button>
                    <button type="button" disabled={busyId === `proposal-${projectId}`} onClick={() => onEmailProposalInvoice(projectId)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-400/10 ps-1 pe-5 text-sm font-semibold tracking-wide text-blue-300 transition-colors hover:bg-blue-400/20 hover:text-blue-200 disabled:cursor-not-allowed disabled:opacity-40"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-400/15"><Mail size={18} /></span>{busyId === `proposal-${projectId}` ? "Sending…" : "Email Invoice"}</button>
                    <span className="text-[20px] font-[400] text-[#bbff00]">{projectInvoices.length} invoice{projectInvoices.length === 1 ? "" : "s"} · {currency.format(projectInvoices.reduce((sum, invoice) => sum + (Number(invoice.amount) || 0), 0))}</span>
                  </div>
                </div>
              </th>
            </tr>
            {projectInvoices.map((invoice) => <InvoiceTableRow key={invoice.id} invoice={invoice} milestoneName={milestoneName} busyId={busyId} onSend={onSend} onMarkPaid={onMarkPaid} onDelete={onDelete} onPreview={onPreview} onDownload={onDownload} onEditCategories={onEditCategories} />)}
          </tbody>;
        })}
      </table>
    </div> : <EmptyState title={projectFilter ? "Project not found" : "No projects yet"} detail="Create a project before generating an invoice." />}
    <TablePagination page={pagination.page} pageCount={pagination.pageCount} total={pagination.total} onPageChange={pagination.setPage} />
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
  const isEditableIndividualInvoice = invoice.status !== "Paid" && invoice.invoiceType !== "proposal" && (invoice.milestoneIds?.length ?? 1) <= 1;
  return <tr className={AOS_TABLE_ROW}>
    <td className="px-4 py-4 font-semibold text-white">{invoice.number}</td>
    <td className="px-4 py-4 text-white/65"><p>{invoice.milestoneIds?.length && invoice.milestoneIds.length > 1 ? `${invoice.milestoneIds.length} milestones · ${invoice.invoiceType === "proposal" ? "Proposal invoice" : "Combined invoice"}` : milestoneName(invoice.milestoneId)}</p>{invoice.serviceBreakdown?.length > 0 && <p className="mt-1 max-w-[260px] text-sm font-semibold text-white/45">{invoice.serviceBreakdown.map((line) => line.category).filter(Boolean).join(" · ")}</p>}</td>
    <td className="px-4 py-4 text-white/55">{invoice.issueDate || "—"}</td>
    <td className="px-4 py-4 text-white/55">{invoice.dueDate || "—"}</td>
    <td className="px-4 py-4 font-semibold text-white">{currency.format(Number(invoice.amount) || 0)}</td>
    <td className="px-4 py-4"><div className="flex items-center gap-2"><Tag tone={invoice.status === "Paid" ? "green" : late ? "amber" : invoice.status === "Sent" ? "lime" : "default"}>{late ? "Overdue" : invoice.status}</Tag>{invoice.status === "Paid" && <span className="text-sm font-semibold text-white/45">{invoice.paidDate || "—"}</span>}</div></td>
    <td className="px-4 py-3 text-right"><RowActionMenu label={`invoice ${invoice.number}`}>
      {isEditableIndividualInvoice && <MenuAction tone="info" onClick={() => onEditCategories(invoice)}><ListPlus size={15} />{invoice.serviceBreakdown?.length ? "Edit categories" : "Add categories"}</MenuAction>}
      <MenuAction tone="info" onClick={() => onPreview(invoice)}><Eye size={15} />View invoice</MenuAction>
      <MenuAction tone="orange" onClick={() => onDownload(invoice)}><Download size={15} />Download PDF</MenuAction>
      {invoice.status === "Draft" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "invoice")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Email invoice"}</MenuAction>}
      {invoice.status === "Sent" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "invoice")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Resend invoice"}</MenuAction>}
      {invoice.status === "Sent" && <MenuAction tone="success" disabled={busyId === invoice.id} onClick={() => onMarkPaid(invoice)}><Check size={15} />{busyId === invoice.id ? "Sending receipt…" : "Mark paid & email"}</MenuAction>}
      {invoice.status === "Paid" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "receipt")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Resend receipt"}</MenuAction>}
      <MenuAction tone="danger" onClick={() => onDelete(invoice.id)}><Trash2 size={15} />Delete invoice</MenuAction>
    </RowActionMenu></td>
  </tr>;
}
