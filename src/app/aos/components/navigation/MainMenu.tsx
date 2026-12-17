"use client";

import {
  CircleDollarSign,
  FileText,
  FolderKanban,
  Images,
  LayoutDashboard,
  MessageSquareText,
  ReceiptText,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { WorkflowPage } from "@/app/aos/lib/types";

const menuItems = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "buyer-requests", label: "Requests", Icon: MessageSquareText },
  { id: "clients", label: "Clients", Icon: Users },
  { id: "projects", label: "Projects", Icon: FolderKanban },
  { id: "proposals", label: "Proposals", Icon: FileText },
  { id: "invoices", label: "Invoices", Icon: ReceiptText },
  { id: "account", label: "Account", Icon: CircleDollarSign },
  { id: "statements", label: "Statements", Icon: FileText },
  { id: "project-cases", label: "Project Cases", Icon: Images },
  { id: "settings", label: "Settings", Icon: Settings },
] satisfies { id: WorkflowPage; label: string; Icon: LucideIcon }[];

export function MainMenu({ activePage, onNavigate }: { activePage: WorkflowPage; onNavigate: (page: WorkflowPage) => void }) {
  return <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto">
    {menuItems.map(({ id, label, Icon }) => {
      const active = activePage === id;
      return <button key={id} type="button" onClick={() => onNavigate(id)} aria-current={active ? "page" : undefined} className={`group flex min-h-12 w-full cursor-pointer items-center gap-2 px-1 text-left text-[14px] font-[600] tracking-[.8px] transition ${active ? "bg-[#bbff00]/10 text-[#bbff00]" : "text-white/65 bg-secondary hover:bg-secondary/65 hover:text-white"}`}>
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${active ? "bg-primary/20 text-primary" : "bg-primary/10 text-white/60 group-hover:text-white"}`}>
          <Icon size={18} strokeWidth={1.65} />
        </span>
        <span>{label}</span>
      </button>;
    })}
  </nav>;
}
