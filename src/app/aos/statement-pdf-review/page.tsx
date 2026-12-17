"use client";

import { previewStatementPdf, type StatementPdfData } from "@/app/aos/lib/pdf";

const sample: StatementPdfData = {
  periodStart: "2026-01-20",
  periodEnd: "2026-12-10",
  generated: "2026-12-17",
  transactionFilter: "all",
  transactionCount: 2,
  paidInvoices: 0,
  expenses: 1250,
  netCashMovement: -1250,
  rows: [
    { date: "2026-12-16", transaction: "Website Design", clientPurpose: "Oprafin", type: "Income", amount: 100, balance: 200 },
    { date: "2026-12-16", transaction: "Website Design", clientPurpose: "Oprafin", type: "Income", amount: 100, balance: 200 },
    { date: "2026-12-16", transaction: "Salary Given", clientPurpose: "Employee Salary", type: "Expense", amount: -100, balance: 100 },
    { date: "2026-12-16", transaction: "Bought Chair", clientPurpose: "Office Setup", type: "Expense", amount: -100, balance: 0 },
  ],
};

export default function StatementPdfReviewPage() {
  return <main className="grid min-h-screen place-items-center bg-white p-8 text-black">
    <button type="button" onClick={() => void previewStatementPdf(sample)} className="rounded bg-black px-6 py-3 font-semibold text-white">Open sample statement PDF</button>
  </main>;
}
