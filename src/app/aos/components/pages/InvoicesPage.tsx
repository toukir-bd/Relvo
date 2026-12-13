"use client";
import { Check, Download, Eye, Mail, Trash2 } from "lucide-react";
import type { Invoice, Milestone, Proposal } from "@/app/aos/lib/types";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, AddButton, currency, EmptyState, Panel, Tag, today } from "@/app/aos/components/AosUI";
import { MenuAction, RowActionMenu } from "@/app/aos/components/shared/RowActionMenu";
export function InvoicesPage({ rows, projectFilter, milestones, proposals, invoiceFor, clientName, projectName, milestoneName, busyId, onCreateInvoice, onCreateAllInvoices, onSend, onMarkPaid, onDelete, onPreview, onDownload }: { rows: Invoice[]; projectFilter: string; milestones: Milestone[]; proposals: Proposal[]; invoiceFor: (id: string) => Invoice | undefined; clientName: (id: string) => string; projectName: (id: string) => string; milestoneName: (id: string) => string; busyId: string; onCreateInvoice: (milestone: Milestone) => void; onCreateAllInvoices: (proposals: Proposal[]) => void; onSend: (invoice: Invoice, action: "invoice" | "receipt") => void; onMarkPaid: (invoice: Invoice) => void; onDelete: (id: string) => void; onPreview: (invoice: Invoice) => void; onDownload: (invoice: Invoice) => void }) {
  const visibleRows = projectFilter ? rows.filter((invoice) => invoice.projectId === projectFilter) : rows;
  const invoicedMilestone = (id: string) => Boolean(invoiceFor(id));
  const readyProposals = proposals.filter((proposal) => {
    const proposalMilestones = proposal.milestoneIds.map((id) => milestones.find((item) => item.id === id)).filter((item): item is Milestone => Boolean(item));
    return proposal.status === "Approved" && (!projectFilter || proposal.projectId === projectFilter) && proposalMilestones.length > 0
      && !visibleRows.some((invoice) => invoice.proposalId === proposal.id && invoice.invoiceType === "proposal")
      && proposalMilestones.some((milestone) => !invoicedMilestone(milestone.id));
  });
  const invoicesByProject = Array.from(visibleRows.reduce((groups, invoice) => {
    const projectInvoices = groups.get(invoice.projectId) ?? [];
    projectInvoices.push(invoice);
    groups.set(invoice.projectId, projectInvoices);
    return groups;
  }, new Map<string, Invoice[]>()));
  const proposalsByProject = Array.from(readyProposals.reduce((groups, proposal) => {
    const projectProposals = groups.get(proposal.projectId) ?? [];
    projectProposals.push(proposal);
    groups.set(proposal.projectId, projectProposals);
    return groups;
  }, new Map<string, Proposal[]>()));
  return <div id="aos-invoices-content" className="space-y-5">{proposalsByProject.length > 0 && <Panel id="aos-ready-invoices" title="Milestones ready to invoice" showHeading={false}>
    <div className={AOS_TABLE_WRAP}>
      <table className="w-full min-w-[850px] text-left">
        <thead className={AOS_TABLE_HEAD}>
          <tr>
            <th colSpan={5} className="px-4 py-3 normal-case">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-white">Approved proposals ready to invoice</h3>
                <AddButton onClick={() => onCreateAllInvoices(readyProposals)}>Create proposal invoices</AddButton>
              </div>
            </th>
          </tr>
          <tr>
            <th className="px-4 py-3">Milestone</th>
            <th className="px-4 py-3">Due date</th>
            <th className="px-4 py-3">Amount</th>
            <th className="px-4 py-3">Status</th>
            <th className="w-44 px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        {proposalsByProject.map(([projectId, projectProposals]) => {
          const approvedProposal = projectProposals[0];
          return <tbody key={projectId} className={AOS_TABLE_BODY}>
            <tr className="bg-primary/[.045]">
              <th colSpan={5} className="px-4 py-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-base font-semibold text-white">{projectName(projectId)}</span>
                    <span className="ml-3 text-sm font-medium text-white/55">{clientName(approvedProposal?.clientId ?? "")}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Tag tone="green">Proposal approved</Tag>
                    <span className="text-sm font-semibold text-white/65">{projectProposals.length} proposal{projectProposals.length === 1 ? "" : "s"}</span>
                  </div>
                </div>
              </th>
            </tr>
            {projectProposals.flatMap((proposal) => {
              const proposalMilestones = proposal.milestoneIds.map((id) => milestones.find((item) => item.id === id)).filter((item): item is Milestone => Boolean(item));
              const canCreateProposalInvoice = proposalMilestones.every((milestone) => !invoicedMilestone(milestone.id));
              return [<tr key={`proposal-${proposal.id}`} className="bg-white/[.025]">
                <td colSpan={5} className="px-4 py-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold text-white">{proposal.title} <span className="ml-1 text-sm font-medium text-white/50">v{proposal.version || 1}</span></p><p className="mt-1 text-sm font-medium text-white/55">{proposalMilestones.length} milestones · {currency.format(Number(proposal.amount) || 0)}</p>{!canCreateProposalInvoice && <p className="mt-1 text-sm font-semibold text-amber-200/80">Some milestones already have individual invoices; continue with the unbilled milestones below.</p>}</div><AddButton disabled={!canCreateProposalInvoice} onClick={() => onCreateAllInvoices([proposal])}>Create one invoice · all milestones</AddButton></div></td>
              </tr>, ...proposalMilestones.filter((milestone) => !invoicedMilestone(milestone.id)).map((milestone) => <tr key={milestone.id} className={AOS_TABLE_ROW}>
              <td className="px-4 py-4 font-semibold text-white">{milestone.name}</td>
              <td className="px-4 py-4 text-white/60">{milestone.dueDate || "—"}</td>
              <td className="px-4 py-4 font-semibold text-white">{currency.format(Number(milestone.amount) || 0)}</td>
              <td className="px-4 py-4"><Tag tone="lime">Ready</Tag></td>
              <td className="px-4 py-3 text-right"><AddButton onClick={() => onCreateInvoice(milestone)}>Individual invoice</AddButton></td>
            </tr>)];
            })}
          </tbody>;
        })}
      </table>
    </div>
  </Panel>}
    <Panel title="Invoices" subtitle="Invoice every milestone together by proposal or send milestones individually; track due dates and payments." showHeading={false}>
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
      <EmptyState title={projectFilter ? "No invoices for this project" : readyProposals.length ? "Create your first invoice" : "No invoices yet"} detail={projectFilter && !readyProposals.length ? "No invoices or approved proposals are ready for this project yet." : readyProposals.length ? "Choose one invoice for a whole proposal or invoice milestones individually." : "When a proposal is approved, its milestones will appear here for invoicing."} />}
    </Panel></div>;
}

function InvoiceTableRow({ invoice, milestoneName, busyId, onSend, onMarkPaid, onDelete, onPreview, onDownload }: { invoice: Invoice; milestoneName: (id: string) => string; busyId: string; onSend: (invoice: Invoice, action: "invoice" | "receipt") => void; onMarkPaid: (invoice: Invoice) => void; onDelete: (id: string) => void; onPreview: (invoice: Invoice) => void; onDownload: (invoice: Invoice) => void }) {
  const late = invoice.status !== "Paid" && Boolean(invoice.dueDate) && invoice.dueDate < today();
  return <tr className={AOS_TABLE_ROW}>
    <td className="px-4 py-4 font-semibold text-white">{invoice.number}</td>
    <td className="px-4 py-4 text-white/65"><p>{invoice.milestoneIds?.length && invoice.milestoneIds.length > 1 ? `${invoice.milestoneIds.length} milestones · ${invoice.invoiceType === "proposal" ? "Proposal invoice" : "Combined invoice"}` : milestoneName(invoice.milestoneId)}</p>{invoice.serviceBreakdown?.length > 0 && <p className="mt-1 max-w-[260px] text-sm font-semibold text-white/45">{invoice.serviceBreakdown.map((line) => line.category).filter(Boolean).join(" · ")}</p>}</td>
    <td className="px-4 py-4 text-white/55">{invoice.issueDate || "—"}</td>
    <td className="px-4 py-4 text-white/55">{invoice.dueDate || "—"}</td>
    <td className="px-4 py-4 font-semibold text-white">{currency.format(Number(invoice.amount) || 0)}</td>
    <td className="px-4 py-4"><div className="flex items-center gap-2"><Tag tone={invoice.status === "Paid" ? "green" : late ? "amber" : invoice.status === "Sent" ? "lime" : "default"}>{late ? "Overdue" : invoice.status}</Tag>{invoice.status === "Paid" && <span className="text-sm font-semibold text-white/45">{invoice.paidDate || "—"}</span>}</div></td>
    <td className="px-4 py-3 text-right"><RowActionMenu label={`invoice ${invoice.number}`}><MenuAction tone="info" onClick={() => onPreview(invoice)}><Eye size={15} />View invoice</MenuAction><MenuAction tone="orange" onClick={() => onDownload(invoice)}><Download size={15} />Download PDF</MenuAction>{invoice.status === "Draft" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "invoice")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Email invoice"}</MenuAction>}{invoice.status === "Sent" && <MenuAction tone="success" disabled={busyId === invoice.id} onClick={() => onMarkPaid(invoice)}><Check size={15} />{busyId === invoice.id ? "Sending receipt…" : "Mark paid & email"}</MenuAction>}{invoice.status === "Paid" && <MenuAction tone="purple" disabled={busyId === invoice.id} onClick={() => onSend(invoice, "receipt")}><Mail size={15} />{busyId === invoice.id ? "Sending…" : "Resend receipt"}</MenuAction>}<MenuAction tone="danger" onClick={() => onDelete(invoice.id)}><Trash2 size={15} />Delete invoice</MenuAction></RowActionMenu></td>
  </tr>;
}
