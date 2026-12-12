"use client";

import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import type { WorkflowPage } from "@/app/aos/lib/types";

export const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
export function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function Panel({ title, subtitle, action, actionAbsolute = false, children, showHeading = true, id, titleClassName }: { title: string; subtitle?: string; action?: ReactNode; actionAbsolute?: boolean; children: ReactNode; showHeading?: boolean; id?: string; titleClassName?: string }) {
  return (
    <section id={id} className={`${actionAbsolute ? "relative" : ""} min-w-0`}>
      {showHeading &&
        <div className={`mb-5 flex flex-wrap items-center justify-between gap-3 ${actionAbsolute ? "xl:relative" : ""}`}>
          <div className={actionAbsolute ? "xl:w-full xl:pr-[620px]" : ""}>
            <h4 className={titleClassName ?? "text-xl font-semibold"}>{title}</h4>
            {subtitle && <p className="max-w-5xl text-[17px] font-[500] leading-relaxed text-white/65 tracking-wide">{subtitle}</p>}
          </div>
          {action && <div className={actionAbsolute ? "xl:absolute xl:right-0 xl:bottom-0" : ""}>{action}</div>}
        </div>
      }{children}
    </section>
  );
}

export function AddButton({ children, onClick, disabled = false, compact = false }: { children: ReactNode; onClick: () => void; disabled?: boolean; compact?: boolean }) {
  return <button disabled={disabled} onClick={onClick} className={`group flex cursor-pointer items-center rounded-full bg-orange-400/15 backdrop-blur-[.55px] ps-1 font-[600] tracking-wide capitalize text-orange-300 transition-colors hover:text-orange-400 hover:bg-orange-400/20 disabled:cursor-not-allowed disabled:opacity-40 ${compact ? "min-h-9 gap-1 pe-3 text-[12px]" : "min-h-12 gap-2 pe-6 text-[14px]"}`}>
    <span className={`grid shrink-0 place-items-center rounded-full bg-orange-400/20 text-orange-300 group-hover:text-orange-400 ${compact ? "size-7" : "size-10"}`}><Plus size={compact ? 14 : 22} /></span>
    {children}
  </button>;
}

export function EmptyState({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="grid min-h-36 place-items-center py-8 text-center"><div>
    <p className="text-base font-semibold text-white/85">{title}</p>
    <p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-relaxed text-white/65">{detail}</p>
    {action && <h4 className="mt-4 flex justify-center">{action}</h4>}
  </div></div>;
}

export function Tag({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "lime" | "amber" | "orange" | "green" | "red" }) {
  const toneClass = tone === "lime" ? "bg-[#bbff00]/10 text-[#bbff00]" : tone === "orange" ? "bg-orange-400/10 text-orange-300" : tone === "amber" ? "bg-orange-400/15 text-orange-300" : tone === "green" ? "bg-green-400/10 text-green-400" : tone === "red" ? "bg-red-400/15 text-red-400" : "bg-white/[.06] text-white/55";
  return <span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold tracking-wide ${toneClass}`}>{children}</span>;
}

export function projectStatusTone(status: "Planning" | "In Progress" | "On Hold" | "Done"): "default" | "orange" | "amber" | "green" {
  if (status === "Done") return "green";
  if (status === "In Progress") return "orange";
  if (status === "On Hold") return "amber";
  return "default";
}

export const AOS_TABLE_WRAP = "overflow-x-auto rounded-2xl bg-white/1.5 backdrop-blur-[.80px] text-sm tracking-wide";
export const AOS_TABLE_HEAD = "bg-primary/6 backdrop-blur-[.55px] text-[13px] font-[400] uppercase tracking-[.5px] text-white";
export const AOS_TABLE_BODY = "divide-y divide-primary/5";
export const AOS_TABLE_ROW = "transition-colors font-[500] tracking-wider hover:bg-white/1.5 backdrop-blur-[.55px] [&_td]:!py-2";

export function NextStep({ text, onClick }: { text: string; onClick: () => void }) {
  return <button onClick={onClick} className="mt-5 flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-full bg-blue-400/10 px-6 text-left text-[14px] capitalize font-[600] tracking-wide text-blue-400/90 transition hover:text-blue-500 hover:bg-blue-500/15"><span>{text}</span><ArrowRight size={16} className="shrink-0 text-blue-300/80" /></button>;
}

export function DashboardCardAction({ label, page, onNavigate }: { label: string; page: WorkflowPage; onNavigate: (page: WorkflowPage) => void }) {
  return <button type="button" aria-label={`Open ${label}`} title={`Open ${label}`} onClick={() => onNavigate(page)} className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-primary/10 text-white/85 transition hover:border-primary/35 hover:bg-primary/20 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"><ArrowUpRight aria-hidden="true" size={20} /></button>;
}
