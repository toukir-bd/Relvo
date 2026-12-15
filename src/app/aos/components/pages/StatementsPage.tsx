"use client";
import { useState } from "react";
import { Download, Eye } from "lucide-react";
import type { AosData, Invoice } from "@/app/aos/lib/types";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, currency, Panel, Tag } from "@/app/aos/components/AosUI";
import { ModalDropdown } from "@/app/aos/components/shared/ModalDropdown";
export function StatementsPage({ data, onPreview, onDownload }: { data: AosData; onPreview: (contentLines: string[]) => void; onDownload: (filename: string, contentLines: string[]) => void }) {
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
  const chronologicalStatementRows = [
    ...data.invoices.map((invoice) => {
      const client = data.clients.find((item) => item.id === invoice.clientId);
      const project = data.projects.find((item) => item.id === invoice.projectId);
      const date = invoice.status === "Paid" ? invoice.paidDate || invoiceDate(invoice) : invoiceDate(invoice);
      return { id: `invoice-${invoice.id}`, date, kind: "Invoice" as const, title: `${project?.name || "Service"} · ${client?.name ?? "Client"}`, detail: invoice.number, clientCategory: client?.name ?? "Client", status: invoice.status, amount: Number(invoice.amount) || 0 };
    }),
    ...data.expenses.map((expense) => ({ id: `expense-${expense.id}`, date: expense.date || expense.createdAt.slice(0, 10), kind: "Expense" as const, title: expense.name, detail: expense.category || "General", clientCategory: expense.category || "General", status: "Recorded", amount: -(Number(expense.amount) || 0) })),
  ].filter((row) => validStatementRange && row.date >= periodStart && row.date <= periodEnd).sort((first, second) => first.date.localeCompare(second.date));
  let runningBalance = 0;
  const statementRows = chronologicalStatementRows.map((row) => {
    runningBalance += row.amount;
    return { ...row, balance: runningBalance };
  }).sort((first, second) => second.date.localeCompare(first.date));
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
    ...(statementRows.length ? statementRows.flatMap((row) => [`${row.date} | ${row.kind} | ${row.status} | ${currency.format(row.amount)} | Balance: ${currency.format(row.balance)}`, `${row.title} | ${row.detail}`]) : ["No transactions found for this period."]),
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

  return <div className="space-y-12">
    <Panel title="Transaction Statement" titleClassName="text-[47px] leading-[60px] font-[200] tracking-wide" subtitle="Statements and expense activity for a year or custom date range." action={<div className="flex flex-wrap items-end justify-end gap-2 self-end">
        <label className="block w-[150px] text-sm font-semibold text-white/70"><span className="ms-4">Date Range</span><div className="mt-1"><ModalDropdown ariaLabel="Statement date range" value={statementRange} placeholder="Choose range" options={[{ value: "year", label: "Yearly" }, { value: "custom", label: "Custom dates" }]} onChange={setStatementRange} /></div></label>
        {statementRange === "year" ? <label className="block w-[130px] text-sm font-semibold text-white/70"><span className="ms-4">Year</span><div className="mt-1"><ModalDropdown ariaLabel="Statement year" value={statementYear} placeholder="Select year" options={statementYearOptions} onChange={setStatementYear} /></div></label> : <>
          <label className="block w-[145px] text-sm font-semibold text-white/70"><span className="ms-4">From Date</span><input aria-label="Statement start date" type="date" value={statementStart} onChange={(event) => setStatementStart(event.target.value)} style={{ colorScheme: "dark", accentColor: "#bbff00" }} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-[#101b16] px-3 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/50" /></label>
          <label className="block w-[145px] text-sm font-semibold text-white/70"><span className="ms-4">To Date</span><input aria-label="Statement end date" type="date" value={statementEnd} onChange={(event) => setStatementEnd(event.target.value)} style={{ colorScheme: "dark", accentColor: "#bbff00" }} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-[#101b16] px-3 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/50" /></label>
        </>}
          <button type="button" disabled={!validStatementRange} onClick={() => onPreview(statementPdfLines)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-blue-300 transition hover:bg-blue-400/20 hover:text-blue-200 disabled:cursor-not-allowed disabled:opacity-40"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-400/20 text-blue-300"><Eye size={19} /></span>View statement</button>
          <button type="button" disabled={!validStatementRange} onClick={() => onDownload(`Account-Statement-${statementPeriodLabel}`, statementPdfLines)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-green-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-green-300 transition hover:bg-green-400/20 hover:text-green-200 disabled:cursor-not-allowed disabled:opacity-40"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-green-400/20 text-green-300"><Download size={19} /></span>Download PDF</button>
      </div>}>
      {statementRange === "custom" && statementStart && statementEnd && statementStart > statementEnd && <p role="alert" className="mt-3 text-sm font-semibold text-orange-300">The start date must be on or before the end date.</p>}
      <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl bg-white/[.025] p-4"><p className="text-sm font-semibold text-white/50">Transactions</p><p className="mt-2 text-xl font-semibold text-white">{statementRows.length}</p></div>
        <div className="rounded-2xl bg-emerald-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Paid invoices</p><p className="mt-2 text-xl font-semibold text-emerald-200">{currency.format(statementPaid)}</p></div>
        <div className="rounded-2xl bg-orange-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Awaiting invoices</p><p className="mt-2 text-xl font-semibold text-orange-200">{currency.format(statementAwaiting)}</p></div>
        <div className="rounded-2xl bg-red-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Expenses</p><p className="mt-2 text-xl font-semibold text-red-200">{currency.format(statementExpenses)}</p></div>
        <div className="rounded-2xl bg-sky-400/[.06] p-4"><p className="text-sm font-semibold text-white/50">Net cash movement</p><p className="mt-2 text-xl font-semibold text-sky-200">{currency.format(statementPaid - statementExpenses)}</p></div>
      </div>
      <div className={`mt-5 ${AOS_TABLE_WRAP}`}><table className="w-full min-w-[980px] text-left text-sm"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Transaction</th><th className="px-4 py-3">Client / category</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3 text-right">Balance</th></tr></thead><tbody className={AOS_TABLE_BODY}>{statementRows.map((row) => <tr key={row.id} className={AOS_TABLE_ROW}><td className="whitespace-nowrap px-4 py-4 text-white/60">{row.date || "—"}</td><td className="px-4 py-4 font-semibold text-white">{row.title}<span className="mt-1 block text-sm font-medium text-white/45">{row.detail}</span></td><td className="px-4 py-4 text-white/65">{row.clientCategory}</td><td className="px-4 py-4 text-white/65">{row.kind}</td><td className="px-4 py-4"><Tag tone={row.kind === "Expense" ? "red" : row.status === "Paid" ? "green" : row.status === "Sent" ? "orange" : "default"}>{row.status}</Tag></td><td className={`whitespace-nowrap px-4 py-4 text-right font-semibold ${row.amount < 0 ? "text-red-200" : "text-white"}`}>{row.amount < 0 ? `-${currency.format(Math.abs(row.amount))}` : `+${currency.format(row.amount)}`}</td><td className={`whitespace-nowrap px-4 py-4 text-right font-semibold ${row.balance < 0 ? "text-red-200" : "text-white"}`}>{currency.format(row.balance)}</td></tr>)}{!statementRows.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm font-semibold text-white/55">{validStatementRange ? "No transactions found for this period." : "Choose a valid date range to view transactions."}</td></tr>}</tbody></table></div>
    </Panel>
    <Panel title="Expenses" titleClassName="text-[47px] leading-[60px] font-[200] tracking-wide" subtitle="The list of the costs you have added to your expenses" actionAbsolute action={<div className="flex flex-wrap items-end gap-2">
      <div className="flex items-end gap-2">
        <label className="flex flex-col text-sm font-semibold text-white/70" htmlFor="aos-expense-start">
          <span className="ms-4">From Date</span>
          <div className="mt-1">
            <input id="aos-expense-start" type="date" value={expenseStart} onChange={(event) => setExpenseStart(event.target.value)} style={{ colorScheme: "dark", accentColor: "#60a5fa" }} className="h-11 w-[145px] rounded-full bg-blue-400/15 px-3 text-sm font-semibold text-blue-300 outline-none transition focus-visible:ring-2 focus-visible:ring-blue-400/50" />
          </div>
        </label>
        <label className="flex flex-col text-sm font-semibold text-white/70" htmlFor="aos-expense-end">
          <span className="ms-4">To Date</span>
          <div className="mt-1">
            <input id="aos-expense-end" type="date" value={expenseEnd} onChange={(event) => setExpenseEnd(event.target.value)} style={{ colorScheme: "dark", accentColor: "#60a5fa" }} className="h-11 w-[145px] rounded-full bg-blue-400/15 px-3 text-sm font-semibold text-blue-300 outline-none transition focus-visible:ring-2 focus-visible:ring-blue-400/50" />
          </div>
        </label>
        <button type="button" disabled={!validExpenseRange} onClick={() => onDownload(`Expense-Statement-${expenseStart}-to-${expenseEnd}`, expensePdfLines)} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-orange-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-orange-300 transition hover:bg-orange-400/20 hover:text-orange-200 disabled:cursor-not-allowed disabled:opacity-40">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-orange-400/20 text-orange-300">
            <Download size={19} />
          </span>
          Download expense statement
        </button>
      </div>
    </div>}><div className={AOS_TABLE_WRAP}>{data.expenses.length ? <table className="w-full min-w-[640px] text-left text-base"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Expense</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-right">Amount</th></tr></thead><tbody className={AOS_TABLE_BODY}>{data.expenses.map((expense) => <tr key={expense.id} className={AOS_TABLE_ROW}><td className="px-4 py-4 font-semibold text-white">{expense.name}</td><td className="px-4 py-4 text-white/55">{expense.category || "General"}</td><td className="px-4 py-4 text-white/55">{expense.date || "—"}</td><td className="px-4 py-4 text-right font-semibold text-white">{currency.format(Number(expense.amount) || 0)}</td></tr>)}</tbody></table> : <div className="grid min-h-[120px] place-items-center text-center"><div><p className="text-base font-semibold text-white/85">No expenses recorded</p><p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-relaxed text-white/65">Track operating costs here; they will appear in the account summary.</p></div></div>}</div></Panel>
  </div>;
}
