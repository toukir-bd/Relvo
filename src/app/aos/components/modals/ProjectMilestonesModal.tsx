"use client";

import { useState, type FormEvent } from "react";
import { Check, X } from "lucide-react";
import type { AosData, Milestone } from "@/app/aos/lib/types";
import { AddButton, AOS_TABLE_HEAD, AOS_TABLE_WRAP, currency, Tag } from "@/app/aos/components/AosUI";
import { TablePagination, useTablePagination } from "@/app/aos/components/shared/TablePagination";

type MilestoneDraft = { id?: string; name: string; dueDate: string; amount: string; deliveryStatus: Milestone["deliveryStatus"] };

export function ProjectMilestonesModal({ data, projectId, onClose, onSave }: { data: AosData; projectId: string; onClose: () => void; onSave: (projectId: string, rows: MilestoneDraft[]) => void }) {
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
    data.invoices.some((invoice) => invoice.milestoneId === row.id || invoice.milestoneIds?.includes(row.id!))
    || data.proposals.some((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(row.id!) || proposal.milestoneId === row.id))
  ));
  const hasActionColumn = drafts.some((row) => !milestoneIsLocked(row));
  const pagination = useTablePagination(drafts, projectId);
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
          <span className="mt-2 text-[20px] font-[500] text-white/60 tracking-wide">{data.clients.find((client) => client.id === project.clientId)?.name ?? "Client"}</span>
        </h4>
        <div className="relative top-1">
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
          {pagination.pageRows.map((row, pageIndex) => {
          const index = (pagination.page - 1) * 10 + pageIndex;
          const invoice = row.id ? data.invoices.find((item) => item.milestoneId === row.id || item.milestoneIds?.includes(row.id!)) : undefined;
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
                {projectHasApprovedProposal ? <p className="rounded-full border border-orange-400/15 bg-orange-400/10 px-4 py-2 text-sm font-semibold text-orange-200">An approved proposal locks this project’s milestone plan. Create a new project for additional work.</p> : <AddButton compact onClick={addMilestone}>Add More Milestone</AddButton>}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <TablePagination page={pagination.page} pageCount={pagination.pageCount} total={pagination.total} onPageChange={pagination.setPage} />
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

