"use client";

import { Pencil, Trash2 } from "lucide-react";
import type { ProjectCase } from "@/app/aos/lib/types";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, EmptyState, Panel } from "@/app/aos/components/AosUI";
import { MenuAction, RowActionMenu } from "@/app/aos/components/shared/RowActionMenu";

export function ProjectCasesPage({ rows, onEdit, onDelete }: { rows: ProjectCase[]; onEdit: (slug: string) => void; onDelete: (slug: string) => void }) {
  return <Panel title="Project cases" subtitle="These entries appear in the selected work and projects sections on your public website." showHeading={false}>
    {rows.length ? <div className={AOS_TABLE_WRAP}><table className="w-full min-w-[900px] text-left"><thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Case</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Slug</th><th className="px-4 py-3">Image URL</th><th className="w-20 px-4 py-3 text-right">Actions</th></tr></thead><tbody className={AOS_TABLE_BODY}>{rows.map((item) => <tr key={item.slug} className={AOS_TABLE_ROW}><td className="max-w-[440px] px-4 py-4"><p className="font-semibold text-white">{item.title}</p><p className="mt-1 line-clamp-2 text-sm text-white/55">{item.description}</p></td><td className="px-4 py-4 text-white/75">{item.badge}</td><td className="px-4 py-4 text-white/60">{item.slug}</td><td className="max-w-[260px] truncate px-4 py-4 text-white/50">{item.image}</td><td className="px-4 py-3 text-right"><RowActionMenu label={`project case ${item.title}`}><MenuAction tone="info" onClick={() => onEdit(item.slug)}><Pencil size={15} />Edit case</MenuAction><MenuAction tone="danger" onClick={() => onDelete(item.slug)}><Trash2 size={15} />Delete case</MenuAction></RowActionMenu></td></tr>)}</tbody></table></div> : <EmptyState title="No project cases yet" detail="Add a project case to feature it on your public website." />}
  </Panel>;
}
