"use client";

import { ArrowDownToLine, ArrowUpRight } from "lucide-react";
import { Panel } from "@/app/aos/components/AosUI";

export function SettingsPage({ onDownload, onImport }: { onDownload: () => void; onImport: (file?: File) => void }) {
  return <Panel title="Data & account" titleClassName="mt-5 text-[42px] leading-[60px] font-[200] capitalize tracking-wide" subtitle="Manage your workspace backups.">
    <div className="flex flex-wrap gap-2">
      <button onClick={onDownload} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-green-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-green-300 transition hover:bg-green-400/20 hover:text-green-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-green-400/20 text-green-300"><ArrowDownToLine size={19} /></span>Download backup</button>
      <label className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-blue-300 transition hover:bg-blue-400/20 hover:text-blue-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-400/20 text-blue-300"><ArrowUpRight size={19} /></span>Import backup<input type="file" accept="application/json,.json" className="sr-only" onChange={(event) => { onImport(event.target.files?.[0]); event.target.value = ""; }} /></label>
    </div>
    <p className="mt-4 text-base font-semibold leading-relaxed text-white/40">Profit shown on the Account page is cash collected minus recorded expenses, not an accounting or tax report.</p>
  </Panel>;
}
