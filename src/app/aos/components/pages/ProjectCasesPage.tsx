"use client";

import { Pencil, Trash2 } from "lucide-react";
import type { ProjectCase } from "@/app/aos/lib/types";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, EmptyState, Panel } from "@/app/aos/components/AosUI";
import { MenuAction, RowActionMenu } from "@/app/aos/components/shared/RowActionMenu";
import { TablePagination, useTablePagination } from "@/app/aos/components/shared/TablePagination";

export function ProjectCasesPage({ rows, onEdit, onDelete }: { rows: ProjectCase[]; onEdit: (slug: string) => void; onDelete: (slug: string) => void }) {
  const pagination = useTablePagination(rows, rows.map((item) => item.slug).join("|"));
  return <Panel title="Project cases" subtitle="These entries appear in the selected work and projects sections on your public website." showHeading={false}>
    {rows.length ? <div className={AOS_TABLE_WRAP}><table className="w-full min-w-[900px] text-left"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Title</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Slug</th><th className="px-4 py-3">Image URL</th><th className="w-20 px-4 py-3 text-right">Actions</th></tr></thead><tbody className={AOS_TABLE_BODY}>{pagination.pageRows.map((item) => <tr key={item.slug} className={AOS_TABLE_ROW}><td className="max-w-[440px] px-4 py-4 font-semibold text-white">{item.title}</td><td className="px-4 py-4 text-white/75">{item.badge}</td><td className="px-4 py-4 text-white/60">{item.slug}</td><td className="max-w-[260px] truncate px-4 py-4 text-white/50">{item.image}</td><td className="px-4 py-3 text-right"><RowActionMenu label={`project case ${item.title}`}><MenuAction tone="info" onClick={() => onEdit(item.slug)}><Pencil size={15} />Edit case</MenuAction><MenuAction tone="danger" onClick={() => onDelete(item.slug)}><Trash2 size={15} />Delete case</MenuAction></RowActionMenu></td></tr>)}</tbody></table></div> : <EmptyState title="No project cases yet" detail="Add a project case to feature it on your public website." />}
    <TablePagination page={pagination.page} pageCount={pagination.pageCount} total={pagination.total} onPageChange={pagination.setPage} />
  </Panel>;
}
