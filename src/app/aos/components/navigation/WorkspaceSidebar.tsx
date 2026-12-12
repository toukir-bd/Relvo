"use client";

import Image from "next/image";
import { LogOut, X } from "lucide-react";
import type { WorkflowPage } from "@/app/aos/lib/types";
import { MainMenu } from "./MainMenu";

export function WorkspaceSidebar({ activePage, mobileOpen, onNavigate, onClose, onSignOut }: {
  activePage: WorkflowPage;
  mobileOpen: boolean;
  onNavigate: (page: WorkflowPage) => void;
  onClose: () => void;
  onSignOut: () => void;
}) {
  return <>
    {mobileOpen && <button aria-label="Close navigation" className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={onClose} />}
    <aside className={`fixed inset-y-0 left-0 z-50 flex w-[258px] flex-col bg-primary/3 backdrop-blur-[50px] px-4 py-5 transition-transform shadow-xl lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="mb-8 flex items-center justify-between px-2">
        <div className="flex items-center justify-center gap-3">
          <Image src="/img/elements/mainLogo.webp" alt="Relvo" width={150} height={42} loading="eager" fetchPriority="high"
            style={{ width: "auto", height: "auto", maxWidth: "min(42vw, 150px)" }} />
        </div>
        <button className="grid size-9 place-items-center rounded-lg text-white/55 hover:bg-white/5 lg:hidden"
          aria-label="Close menu" onClick={onClose}><X size={18} />
        </button>
      </div>
      <MainMenu activePage={activePage} onNavigate={onNavigate} />
      <div className="mt-5 pt-4"><p className="px-3 text-sm font-semibold text-white/30 text-center tracking-wide">Owner Workspace</p>
        <button onClick={onSignOut} className="group mt-2 flex min-h-12 w-full cursor-pointer items-center gap-2 bg-secondary px-1 text-[14px] font-[600] text-white/70 transition-all duration-200 ease-in-out tracking-[.65px] hover:bg-secondary/75 hover:text-red-500"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-white/70 group-hover:text-red-500 group-hover:bg-red-500/20 transition-all duration-200 ease-in-out"><LogOut size={17} /></span>Sign Out</button></div>
    </aside>
  </>;
}
