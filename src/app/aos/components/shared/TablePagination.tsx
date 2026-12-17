"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const TABLE_PAGE_SIZE = 10;

export function useTablePagination<T>(rows: T[], resetKey = "") {
  const [pagination, setPagination] = useState({ page: 1, resetKey });
  const pageCount = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE));
  const page = Math.min(pagination.resetKey === resetKey ? pagination.page : 1, pageCount);
  const setPage = (nextPage: number) => setPagination({ page: nextPage, resetKey });
  return { page, pageCount, total: rows.length, pageRows: rows.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE), setPage };
}

export function TablePagination({ page, pageCount, total, onPageChange }: { page: number; pageCount: number; total: number; onPageChange: (page: number) => void }) {
  if (total <= TABLE_PAGE_SIZE) return null;
  const first = (page - 1) * TABLE_PAGE_SIZE + 1;
  const last = Math.min(page * TABLE_PAGE_SIZE, total);
  const pages = Array.from(new Set([1, page - 1, page, page + 1, pageCount].filter((number) => number >= 1 && number <= pageCount))).sort((a, b) => a - b);
  return <nav aria-label="Table pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/[.025] px-4 py-3 text-sm font-semibold text-white/60">
    <span>Showing {first}–{last} of {total}</span>
    <div className="flex items-center gap-1">
      <button type="button" aria-label="Previous page" title="Previous page" disabled={page === 1} onClick={() => onPageChange(page - 1)} className="aos-button aos-button--neutral aos-button--icon"><ChevronLeft aria-hidden="true" size={18} /></button>
      {pages.map((number, index) => <span key={number} className="flex items-center gap-1">{index > 0 && pages[index - 1] < number - 1 && <span aria-hidden="true" className="px-1 text-white/35">…</span>}<button type="button" aria-label={`Page ${number}`} aria-current={page === number ? "page" : undefined} onClick={() => onPageChange(number)} className={`aos-button aos-button--page ${page === number ? "aos-button--primary" : "aos-button--neutral"}`}>{number}</button></span>)}
      <button type="button" aria-label="Next page" title="Next page" disabled={page === pageCount} onClick={() => onPageChange(page + 1)} className="aos-button aos-button--neutral aos-button--icon"><ChevronRight aria-hidden="true" size={18} /></button>
    </div>
  </nav>;
}
