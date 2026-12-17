"use client";

import { ArrowDownToLine, ArrowUpRight } from "lucide-react";

export function SettingsPage({ onDownload, onImport }: { onDownload: () => void; onImport: (file?: File) => void }) {
  return <section aria-labelledby="settings-data-title" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    <article className="relative flex min-h-[180px] flex-col gap-4 rounded-[36px] bg-white/3 p-5 backdrop-blur-[.55px] sm:p-8">
      <div>
        <h2 id="settings-data-title" className="text-[26px] font-[400] tracking-wide text-white">Data &amp; Account</h2>
        <p className="mt-1 text-sm font-semibold text-white/55">Manage your workspace backups.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={onDownload} className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-green-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-green-300 transition hover:bg-green-400/20 hover:text-green-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-green-400/20 text-green-300"><ArrowDownToLine size={19} /></span>Download backup</button>
        <label className="group inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-400/15 ps-1 pe-6 text-[14px] font-[600] tracking-wide text-blue-300 transition hover:bg-blue-400/20 hover:text-blue-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-400/20 text-blue-300"><ArrowUpRight size={19} /></span>Import backup<input type="file" accept="application/json,.json" className="sr-only" onChange={(event) => { onImport(event.target.files?.[0]); event.target.value = ""; }} /></label>
      </div>
      <p className="mt-auto text-sm font-semibold leading-relaxed text-white/40">Account profit is cash collected minus recorded expenses.</p>
    </article>
  </section>;
}
