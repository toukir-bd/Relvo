"use client";
import { Pencil, Plus, Trash2 } from "lucide-react";
import type { Client } from "@/app/aos/lib/types";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, EmptyState, NextStep, Panel } from "@/app/aos/components/AosUI";
import { MenuAction, RowActionMenu } from "@/app/aos/components/shared/RowActionMenu";
import { TablePagination, useTablePagination } from "@/app/aos/components/shared/TablePagination";
export function ClientsPage({ clients, onAddProject, onEdit, onDelete, onNext }: { clients: Client[]; onAddProject: (id: string) => void; onEdit: (id: string) => void; onDelete: (id: string) => void; onNext: () => void }) {
  const pagination = useTablePagination(clients, clients.map((client) => client.id).join("|"));
  return <Panel title="Clients" subtitle="Add the client after your first conversation, then create their project." showHeading={false}>
    {clients.length ? <div className={AOS_TABLE_WRAP}>
      <table className="w-full min-w-[720px] text-left">
        <thead className={AOS_TABLE_HEAD}>
          <tr>
            <th className="px-4 py-3">Client</th>
            <th className="px-4 py-3">Contact</th>
            <th className="px-4 py-3">Email</th>
            <th className="px-4 py-3">Phone</th>
            <th className="w-20 px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className={AOS_TABLE_BODY}>
          {pagination.pageRows.map((client) =>
            <tr key={client.id} className={AOS_TABLE_ROW}>
              <td className="px-4 py-4">
                <p className="font-semibold text-white">
                  {client.name}, <span className="mt-1 text-sm font-semibold text-white/50 tracking-wide">{client.country || "Client"}</span>
                </p>
              </td>
              <td className="px-4 py-4 text-white/75">{client.contact || "—"}</td>
              <td className="px-4 py-4 text-white/75 tracking-wider">{client.email || "—"}</td>
              <td className="px-4 py-4 text-white/75">{client.phone || "—"}</td>
              <td className="px-4 py-3 text-right">
                <RowActionMenu label={`client ${client.name}`}>
                  <MenuAction tone="success" onClick={() => onAddProject(client.id)}>
                    <Plus size={15} />Create project
                  </MenuAction>
                  <MenuAction tone="info" onClick={() => onEdit(client.id)}>
                    <Pencil size={15} />Edit client
                  </MenuAction>
                  <MenuAction tone="danger" onClick={() => onDelete(client.id)}>
                    <Trash2 size={15} />Delete client
                  </MenuAction>
                </RowActionMenu>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div> : <EmptyState title="Start with your first client" detail="Add their name and email address. Then create their first project." />}
    <TablePagination page={pagination.page} pageCount={pagination.pageCount} total={pagination.total} onPageChange={pagination.setPage} />
    {clients.length > 0 && <NextStep text="Next step: create a project for a client." onClick={onNext} />}
  </Panel>;
}
