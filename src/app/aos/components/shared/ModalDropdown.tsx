"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export function ModalDropdown({ ariaLabel, value, placeholder, options, onChange, required = false }: { ariaLabel: string; value: string; placeholder: string; options: { value: string; label: string }[]; onChange: (value: string) => void; required?: boolean }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const anchor = triggerRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const width = Math.min(Math.max(anchor.width, 220), window.innerWidth - 24);
      const left = Math.max(12, Math.min(window.innerWidth - width - 12, anchor.left));
      const menuHeight = menuRef.current?.offsetHeight ?? 260;
      const below = anchor.bottom + 8;
      const top = below + menuHeight <= window.innerHeight - 12 ? below : Math.max(12, anchor.top - menuHeight - 8);
      setPosition({ top, left, width });
    };
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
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

  return <>
    <button ref={triggerRef} type="button" role="combobox" aria-label={ariaLabel} aria-controls={listboxId} aria-haspopup="listbox" aria-expanded={open} aria-required={required} onClick={() => {
      if (!open) {
        const anchor = triggerRef.current?.getBoundingClientRect();
        if (anchor) setPosition({ top: anchor.bottom + 8, left: Math.max(12, anchor.left), width: anchor.width });
      }
      setOpen((current) => !current);
    }} className={`flex h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-full border border-white/10 bg-black/20 px-4 text-left text-sm font-semibold text-white outline-none transition-colors hover:border-white/15 hover:bg-white/[.025] focus-visible:border-primary/45 focus-visible:ring-2 focus-visible:ring-primary/20 ${open ? "border-primary/40" : ""}`}>
      <span className={selected ? "truncate text-white" : "truncate text-white/40"}>{selected?.label ?? placeholder}</span>
      <ChevronDown aria-hidden="true" size={16} className={`shrink-0 text-white/55 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && typeof document !== "undefined" && createPortal(<div ref={menuRef} id={listboxId} role="listbox" aria-label={ariaLabel} style={{ position: "fixed", top: position.top, left: position.left, width: position.width, zIndex: 10010 }} className="flex max-h-[min(50vh,320px)] flex-col gap-1 overflow-y-auto rounded-[24px] border border-white/[.08] bg-secondary p-2 shadow-xl shadow-black/45">
      {options.length ? options.map((option) => <button key={option.value} type="button" role="option" aria-selected={value === option.value} onClick={() => { onChange(option.value); setOpen(false); triggerRef.current?.focus(); }} className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-full px-4 text-left text-sm font-semibold transition-colors ${value === option.value ? "bg-primary/10 text-primary" : "text-white/80 hover:bg-white/[.08] hover:text-white"}`}><span className="truncate">{option.label}</span>{value === option.value && <Check aria-hidden="true" size={15} className="shrink-0" />}</button>) : <p className="px-4 py-3 text-sm font-semibold text-white/50">No options available</p>}
    </div>, document.body)}
  </>;
}
