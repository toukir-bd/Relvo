"use client";
import { useState, type ReactNode } from "react";
import { ArrowDownToLine, ArrowUpRight } from "lucide-react";
import type { AosData, Invoice, WorkflowPage } from "@/app/aos/lib/types";
import { currency, DashboardCardAction, Panel, Tag } from "@/app/aos/components/AosUI";
import { ModalDropdown } from "@/app/aos/components/shared/ModalDropdown";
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
export function AccountPage({ data, collected, outstanding, costs, onDownload, onImport, onNavigate }: { data: AosData; collected: number; outstanding: number; costs: number; onDownload: () => void; onImport: (file?: File) => void; onNavigate: (page: WorkflowPage) => void }) {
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
