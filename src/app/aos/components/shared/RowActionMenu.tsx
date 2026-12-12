"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Ellipsis } from "lucide-react";

export function RowActionMenu({ label, children }: { label: string; children: ReactNode }) {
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
      const top = below + menu.offsetHeight <= window.innerHeight - 12
        ? below
        : Math.max(12, anchor.top - menu.offsetHeight - 8);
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

  return <div className="relative inline-flex justify-end">
    <button ref={triggerRef} type="button" aria-label={`Actions for ${label}`} aria-haspopup="menu" aria-expanded={open} onClick={() => {
      if (!open) {
        const anchor = triggerRef.current?.getBoundingClientRect();
        if (anchor) setPosition({ top: anchor.bottom + 8, left: Math.max(12, anchor.right - 230) });
      }
      setOpen((current) => !current);
    }} className="grid size-9 cursor-pointer place-items-center rounded-full text-primary/75 transition-colors bg-primary/10 hover:bg-primary/20 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#bbff00]/60"><Ellipsis size={19} /></button>
    {open && typeof document !== "undefined" && createPortal(<div ref={menuRef} role="menu" aria-label={`${label} actions`} onClick={(event) => { if ((event.target as HTMLElement).closest("[role='menuitem']:not(:disabled)")) setOpen(false); }} style={{ position: "fixed", top: position.top, left: position.left, zIndex: 9999 }} className="flex min-w-[230px] flex-col gap-1.5 rounded-[24px] border border-white/[.06] bg-secondary p-2 text-left shadow-xl shadow-black/40">{children}</div>, document.body)}
  </div>;
}

export function MenuAction({ children, onClick, disabled = false, tone = "default" }: { children: ReactNode; onClick: () => void; disabled?: boolean; tone?: "default" | "success" | "danger" | "info" | "orange" | "purple" }) {
  const toneClass = tone === "danger" ? "text-red-400 hover:bg-red-400/15" : tone === "success" ? "text-green-400 hover:bg-green-400/15" : tone === "info" ? "text-sky-400 hover:bg-sky-400/15" : tone === "orange" ? "text-orange-400 hover:bg-orange-400/15" : tone === "purple" ? "text-purple-400 hover:bg-purple-400/15" : "text-white/75 hover:bg-white/[.09] hover:text-white";
  return <button type="button" role="menuitem" disabled={disabled} onClick={onClick} className={`flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-full bg-white/[.035] px-4 text-left text-sm font-[600] capitalize transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${toneClass}`}>{children}</button>;
}
