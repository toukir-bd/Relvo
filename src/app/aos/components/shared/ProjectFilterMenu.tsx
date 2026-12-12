"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import type { Project } from "@/app/aos/lib/types";

export function ProjectFilterMenu({ projects, value, onChange }: { projects: Project[]; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      const menu = menuRef.current;
      if (!anchor || !menu) return;
      const left = Math.max(12, Math.min(window.innerWidth - menu.offsetWidth - 12, anchor.right - menu.offsetWidth));
      const below = anchor.bottom + 8;
      const top = below + menu.offsetHeight <= window.innerHeight - 12 ? below : Math.max(12, anchor.top - menu.offsetHeight - 8);
      setPosition({ top, left });
    };
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  const options = [{ id: "", label: "All projects" }, ...projects.map((project) => ({ id: project.id, label: project.name }))];
  const selectedLabel = options.find((option) => option.id === value)?.label ?? "All projects";

  return <div className="relative inline-flex">
    <button ref={triggerRef} type="button" aria-label="Filter invoices by project" aria-haspopup="menu" aria-expanded={open} onClick={() => {
      if (!open) {
        const anchor = triggerRef.current?.getBoundingClientRect();
        if (anchor) setPosition({ top: anchor.bottom + 8, left: Math.max(12, anchor.right - 230) });
      }
      setOpen((current) => !current);
    }} className="flex h-12 w-full min-w-[176px] cursor-pointer items-center justify-between gap-3 rounded-full bg-sky-400/15 px-4 text-left text-sm font-semibold text-sky-100 transition-colors hover:bg-sky-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/50 sm:w-44">
      <span className="truncate">{selectedLabel}</span>
      <ChevronDown aria-hidden="true" size={16} className={`shrink-0 text-sky-300 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && typeof document !== "undefined" && createPortal(<div ref={menuRef} role="menu" aria-label="Filter invoices by project" style={{ position: "fixed", top: position.top, left: position.left, zIndex: 9999 }} className="flex max-h-[min(60vh,420px)] min-w-[230px] flex-col gap-1.5 overflow-y-auto rounded-[24px] border border-white/[.06] bg-secondary p-2 text-left shadow-xl shadow-black/40">
      {options.map((option) => <button key={option.id || "all-projects"} type="button" role="menuitemradio" aria-checked={value === option.id} onClick={() => { onChange(option.id); setOpen(false); }} className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-full px-4 text-left text-sm font-semibold capitalize transition-colors ${value === option.id ? "bg-sky-400/15 text-sky-200" : "bg-white/[.035] text-white/75 hover:bg-white/[.09] hover:text-white"}`}>
        <span className="truncate">{option.label}</span>{value === option.id && <Check size={15} className="shrink-0" />}
      </button>)}
    </div>, document.body)}
  </div>;
}
