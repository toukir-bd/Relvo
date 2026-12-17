"use client";
import { useState } from "react";
import { Eye } from "lucide-react";
import type { AosData, Invoice } from "@/app/aos/lib/types";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, currency, Panel, Tag } from "@/app/aos/components/AosUI";
import { ModalDropdown } from "@/app/aos/components/shared/ModalDropdown";
import { TablePagination, useTablePagination } from "@/app/aos/components/shared/TablePagination";
export function StatementsPage({ data, onPreview }: { data: AosData; onPreview: (contentLines: string[]) => void }) {
  const now = new Date();
  const [statementRange, setStatementRange] = useState("year");
  const [statementYear, setStatementYear] = useState(String(now.getFullYear()));
  const [statementStart, setStatementStart] = useState(`${now.getFullYear()}-01-01`);
  const [statementEnd, setStatementEnd] = useState(`${now.getFullYear()}-12-31`);
  const [transactionFilter, setTransactionFilter] = useState<"all" | "income" | "expense">("all");
  const invoiceDate = (invoice: Invoice) => invoice.issueDate || invoice.createdAt.slice(0, 10);
  const allTransactionYears = [
    String(now.getFullYear()),
    ...data.invoices.filter((invoice) => invoice.status === "Paid").map((invoice) => (invoice.paidDate || invoiceDate(invoice)).slice(0, 4)),
    ...data.expenses.map((expense) => (expense.date || expense.createdAt.slice(0, 10)).slice(0, 4)),
  ];
  const statementYearOptions = Array.from(new Set(allTransactionYears.filter((year) => /^\d{4}$/.test(year))))
    .sort((first, second) => Number(second) - Number(first))
    .map((year) => ({ value: year, label: year }));
  const periodStart = statementRange === "year" ? `${statementYear}-01-01` : statementStart;
  const periodEnd = statementRange === "year" ? `${statementYear}-12-31` : statementEnd;
  const validStatementRange = Boolean(periodStart && periodEnd && periodStart <= periodEnd);
  const chronologicalStatementRows = [
    ...data.invoices.filter((invoice) => invoice.status === "Paid").map((invoice) => {
      const client = data.clients.find((item) => item.id === invoice.clientId);
      const project = data.projects.find((item) => item.id === invoice.projectId);
      const date = invoice.status === "Paid" ? invoice.paidDate || invoiceDate(invoice) : invoiceDate(invoice);
      return { id: `invoice-${invoice.id}`, date, kind: "Invoice" as const, title: `${project?.name || "Service"} · ${client?.name ?? "Client"}`, detail: invoice.number, clientCategory: client?.name ?? "Client", status: invoice.status, amount: Number(invoice.amount) || 0 };
    }),
    ...data.expenses.map((expense) => ({ id: `expense-${expense.id}`, date: expense.date || expense.createdAt.slice(0, 10), kind: "Expense" as const, title: expense.name, detail: expense.category || "General", clientCategory: expense.category || "General", status: "Recorded", amount: -(Number(expense.amount) || 0) })),
  ].filter((row) => validStatementRange && row.date >= periodStart && row.date <= periodEnd).sort((first, second) => first.date.localeCompare(second.date));
  type StatementRow = (typeof chronologicalStatementRows)[number] & { balance: number };
  const statementRows = chronologicalStatementRows.reduce<{ balance: number; rows: StatementRow[] }>((summary, row) => {
    const balance = summary.balance + row.amount;
    return { balance, rows: [...summary.rows, { ...row, balance }] };
  }, { balance: 0, rows: [] }).rows.sort((first, second) => second.date.localeCompare(first.date));
  const visibleStatementRows = statementRows.filter((row) => transactionFilter === "all" || (transactionFilter === "income" ? row.kind === "Invoice" : row.kind === "Expense"));
  const pagination = useTablePagination(visibleStatementRows, `${statementRange}:${statementYear}:${statementStart}:${statementEnd}:${transactionFilter}`);
  const statementPaid = statementRows.filter((row) => row.kind === "Invoice" && row.status === "Paid").reduce((sum, row) => sum + row.amount, 0);
  const statementExpenses = Math.abs(statementRows.filter((row) => row.kind === "Expense").reduce((sum, row) => sum + row.amount, 0));
  const visiblePaid = visibleStatementRows.filter((row) => row.kind === "Invoice" && row.status === "Paid").reduce((sum, row) => sum + row.amount, 0);
  const visibleExpenses = Math.abs(visibleStatementRows.filter((row) => row.kind === "Expense").reduce((sum, row) => sum + row.amount, 0));
  const statementPeriodLabel = statementRange === "year" ? statementYear : `${statementStart || "Start date"} to ${statementEnd || "End date"}`;
  const statementPdfLines = [
    "RELVO AGENCY OS - ACCOUNT STATEMENT",
    `Period: ${statementPeriodLabel}`,
    `Generated: ${new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(now)}`,
    "",
    "SUMMARY",
    `Transactions: ${visibleStatementRows.length}`,
    `Paid invoices: ${currency.format(visiblePaid)}`,
    `Expenses: ${currency.format(visibleExpenses)}`,
    `Net cash movement: ${currency.format(visiblePaid - visibleExpenses)}`,
    "",
    "TRANSACTION DETAILS",
    ...(visibleStatementRows.length ? visibleStatementRows.flatMap((row) => [`${row.date} | ${row.kind} | ${row.status} | ${currency.format(row.amount)} | Balance: ${currency.format(row.balance)}`, `${row.title} | ${row.detail}`]) : ["No transactions found for this period."]),
  ];

  return <div className="space-y-12">
    <Panel title="Account Statement" titleClassName="text-[47px] leading-[60px] font-[200] tracking-wide" subtitle="Statements and expense activity for a year or custom date range." action={<div className="flex flex-wrap items-end justify-end gap-2 self-end">
        <div role="group" aria-label="Filter transactions" className="inline-flex h-11 items-center gap-1 rounded-full bg-white/6 p-1">
          {([ ["all", "All"], ["income", "Income"], ["expense", "Expense"] ] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={transactionFilter === value} onClick={() => setTransactionFilter(value)} className={`h-9 cursor-pointer rounded-full px-5 text-sm font-[600] tracking-wide transition ${transactionFilter === value ? "bg-primary/15 text-primary" : "text-white/65 hover:bg-white/[.06] hover:text-white"}`}>{label}</button>)}
        </div>
        <label className="block w-[150px] text-sm font-semibold text-white/70"><span className="ms-4">Date Range</span><div className="mt-1"><ModalDropdown ariaLabel="Statement date range" value={statementRange} placeholder="Choose range" options={[{ value: "year", label: "Yearly" }, { value: "custom", label: "Custom dates" }]} onChange={setStatementRange} /></div></label>
        {statementRange === "year" ? <label className="block w-[130px] text-sm font-semibold text-white/70"><span className="ms-4">Year</span><div className="mt-1"><ModalDropdown ariaLabel="Statement year" value={statementYear} placeholder="Select year" options={statementYearOptions} onChange={setStatementYear} /></div></label> : <>
          <label className="block w-[145px] text-sm font-semibold text-white/70"><span className="ms-4">From Date</span><input aria-label="Statement start date" type="date" value={statementStart} onChange={(event) => setStatementStart(event.target.value)} style={{ colorScheme: "dark", accentColor: "#bbff00" }} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-[#101b16] px-3 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/50" /></label>
          <label className="block w-[145px] text-sm font-semibold text-white/70"><span className="ms-4">To Date</span><input aria-label="Statement end date" type="date" value={statementEnd} onChange={(event) => setStatementEnd(event.target.value)} style={{ colorScheme: "dark", accentColor: "#bbff00" }} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-[#101b16] px-3 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/50" /></label>
        </>}
          <button type="button" disabled={!validStatementRange} onClick={() => onPreview(statementPdfLines)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-blue-300 transition hover:bg-blue-400/20 hover:text-blue-200 disabled:cursor-not-allowed disabled:opacity-40"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-400/20 text-blue-300"><Eye size={19} /></span>View statement</button>
      </div>}>
      {statementRange === "custom" && statementStart && statementEnd && statementStart > statementEnd && <p role="alert" className="mt-3 text-sm font-semibold text-orange-300">The start date must be on or before the end date.</p>}
      <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl bg-white/[.025] p-4"><p className="text-sm font-semibold text-white/50">Transactions</p><p className="mt-2 text-xl font-semibold text-white">{visibleStatementRows.length}</p></div>
        <div className="rounded-2xl bg-emerald-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Paid invoices</p><p className="mt-2 text-xl font-semibold text-emerald-200">{currency.format(statementPaid)}</p></div>
        <div className="rounded-2xl bg-red-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Expenses</p><p className="mt-2 text-xl font-semibold text-red-200">{currency.format(statementExpenses)}</p></div>
        <div className="rounded-2xl bg-sky-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Net cash movement</p><p className="mt-2 text-xl font-semibold text-sky-200">{currency.format(statementPaid - statementExpenses)}</p></div>
      </div>
      <div className={`mt-5 ${AOS_TABLE_WRAP}`}><table className="w-full min-w-[980px] text-left text-sm"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Transaction</th><th className="px-4 py-3">Client / category</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3 text-right">Balance</th></tr></thead><tbody className={AOS_TABLE_BODY}>{pagination.pageRows.map((row) => <tr key={row.id} className={AOS_TABLE_ROW}><td className="whitespace-nowrap px-4 py-4 text-white/60">{row.date || "—"}</td><td className="px-4 py-4 font-semibold text-white">{row.title}<span className="mt-1 block text-sm font-medium text-white/45">{row.detail}</span></td><td className="px-4 py-4 text-white/65">{row.clientCategory}</td><td className="px-4 py-4 text-white/65">{row.kind}</td><td className="px-4 py-4"><Tag tone={row.kind === "Expense" ? "red" : row.status === "Paid" ? "green" : row.status === "Sent" ? "orange" : "default"}>{row.status}</Tag></td><td className={`whitespace-nowrap px-4 py-4 text-right font-semibold ${row.amount < 0 ? "text-red-200" : "text-white"}`}>{row.amount < 0 ? `-${currency.format(Math.abs(row.amount))}` : `+${currency.format(row.amount)}`}</td><td className={`whitespace-nowrap px-4 py-4 text-right font-semibold ${row.balance < 0 ? "text-red-200" : "text-white"}`}>{currency.format(row.balance)}</td></tr>)}{!visibleStatementRows.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm font-semibold text-white/55">{validStatementRange ? "No transactions found for this selection." : "Choose a valid date range to view transactions."}</td></tr>}</tbody></table></div>
      <TablePagination page={pagination.page} pageCount={pagination.pageCount} total={pagination.total} onPageChange={pagination.setPage} />
    </Panel>
  </div>;
}
