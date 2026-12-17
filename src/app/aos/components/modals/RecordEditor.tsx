"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import type { AosData, InvoiceServiceLine } from "@/app/aos/lib/types";
import { AddButton, AOS_TABLE_HEAD, AOS_TABLE_WRAP, currency } from "@/app/aos/components/AosUI";
import { ModalDropdown } from "@/app/aos/components/shared/ModalDropdown";
import { serviceOptions } from "@/data/services";
import { today, plusDays } from "@/app/aos/lib/date";
import { TablePagination, useTablePagination } from "@/app/aos/components/shared/TablePagination";
import { singular, type EditorKind } from "@/app/aos/lib/editor";

const callingCodeCountries: Record<string, string> = {
  "1": "United States", "20": "Egypt", "27": "South Africa", "30": "Greece", "31": "Netherlands", "32": "Belgium", "33": "France", "34": "Spain", "36": "Hungary", "39": "Italy", "40": "Romania", "41": "Switzerland", "43": "Austria", "44": "United Kingdom", "45": "Denmark", "46": "Sweden", "47": "Norway", "48": "Poland", "49": "Germany", "51": "Peru", "52": "Mexico", "54": "Argentina", "55": "Brazil", "56": "Chile", "57": "Colombia", "58": "Venezuela", "60": "Malaysia", "61": "Australia", "62": "Indonesia", "63": "Philippines", "64": "New Zealand", "65": "Singapore", "66": "Thailand", "81": "Japan", "82": "South Korea", "84": "Vietnam", "86": "China", "90": "Turkey", "91": "India", "92": "Pakistan", "93": "Afghanistan", "94": "Sri Lanka", "95": "Myanmar",
  "98": "Iran", "211": "South Sudan", "212": "Morocco", "213": "Algeria", "216": "Tunisia", "218": "Libya", "220": "Gambia", "221": "Senegal", "234": "Nigeria", "254": "Kenya", "351": "Portugal", "353": "Ireland", "358": "Finland", "380": "Ukraine", "420": "Czechia", "852": "Hong Kong", "880": "Bangladesh", "886": "Taiwan", "966": "Saudi Arabia", "971": "United Arab Emirates", "972": "Israel", "977": "Nepal",
};

function countryFromPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const international = phone.trim().startsWith("+") ? digits : "";
  if (!international) return "";
  const callingCode = Object.keys(callingCodeCountries).sort((a, b) => b.length - a.length).find((code) => international.startsWith(code));
  return callingCode ? callingCodeCountries[callingCode] : "";
}

export function RecordEditor({ kind, id, prefill, data, onClose, onSave }: { kind: EditorKind; id?: string; prefill?: Record<string, string>; data: AosData; onClose: () => void; onSave: (values: Record<string, string>) => void }) {
  const [portalReady, setPortalReady] = useState(false);
  useEffect(() => setPortalReady(true), []);
  useEffect(() => {
    const scrollY = window.scrollY;
    const body = document.body;
    const previousStyles = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
    };
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";

    return () => {
      body.style.position = previousStyles.position;
      body.style.top = previousStyles.top;
      body.style.width = previousStyles.width;
      body.style.overflow = previousStyles.overflow;
      window.scrollTo(0, scrollY);
    };
  }, []);
  const existing = id ? (kind === "project-cases" ? data.cases.find((item) => item.slug === id) : data[kind].find((item) => item.id === id)) as unknown as Record<string, string> | undefined : undefined;
  const existingInvoiceLines = kind === "invoices" ? (existing as unknown as { serviceBreakdown?: InvoiceServiceLine[] } | undefined)?.serviceBreakdown : undefined;
  const hasExistingInvoiceCategories = Boolean(existingInvoiceLines?.length);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = { ...editorDefaults(kind, data), ...existing, ...(kind === "project-cases" && existing ? { type: existing.badge } : {}), ...prefill };
    if (kind === "proposals") {
      const project = data.projects.find((item) => item.id === initial.projectId);
      const milestones = data.milestones.filter((item) => item.projectId === project?.id);
      const savedAmounts = existing?.milestoneAmounts && typeof existing.milestoneAmounts === "object" ? existing.milestoneAmounts as Record<string, string> : {};
      milestones.forEach((milestone) => { initial[`milestoneAmount:${milestone.id}`] = savedAmounts[milestone.id] ?? milestone.amount; });
    }
    return initial;
  });
  const [invoiceLines, setInvoiceLines] = useState<InvoiceServiceLine[]>(() => {
    if (kind !== "invoices") return [];
    const saved = (existing as unknown as { serviceBreakdown?: InvoiceServiceLine[] } | undefined)?.serviceBreakdown;
    if (Array.isArray(saved) && saved.length) return saved.map((line) => ({ category: line.category ?? "", amount: String(line.amount ?? "0") }));
    return [{ category: "", amount: String(values.amount ?? "0") }];
  });
  const categoryPagination = useTablePagination(invoiceLines);
  const [buyerRequests, setBuyerRequests] = useState<{ id: string; name: string; email: string; phone: string; country: string; request_type: string; created_at: string }[]>([]);
  const [selectedBuyerRequest, setSelectedBuyerRequest] = useState("");
  const [buyerRequestsLoading, setBuyerRequestsLoading] = useState(kind === "clients" && !id);
  const set = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));
  useEffect(() => {
    if (kind !== "clients" || id) return;
    let active = true;
    fetch("/aos/api/buyer-requests", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { requests?: typeof buyerRequests; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load buyer requests.");
        if (active) setBuyerRequests(result.requests ?? []);
      })
      .catch((error: unknown) => { if (active) console.error("Could not load buyer requests for client form:", error); })
      .finally(() => { if (active) setBuyerRequestsLoading(false); });
    return () => { active = false; };
  }, [kind, id]);
  const projectMilestones = data.milestones.filter((milestone) => milestone.projectId === values.projectId);
  const selectedMilestone = data.milestones.find((milestone) => milestone.id === values.milestoneId);
  const invoiceLineTotal = invoiceLines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
  const invoiceLineMatchesMilestone = Boolean(selectedMilestone) && Math.round(invoiceLineTotal * 100) === Math.round(Number(selectedMilestone?.amount) * 100);
  const invoiceCanSave = invoiceLineMatchesMilestone && invoiceLines.every((line) => line.category && Number.isFinite(Number(line.amount)) && Number(line.amount) >= 0);
  const availableMilestones = data.milestones.filter((milestone) => (id && milestone.id === existing?.milestoneId) || (!data.invoices.some((invoice) => invoice.milestoneId === milestone.id || invoice.milestoneIds?.includes(milestone.id)) && data.proposals.some((proposal) => proposal.status === "Approved" && (proposal.milestoneIds.includes(milestone.id) || proposal.milestoneId === milestone.id))));
  const fields: ReactNode[] = [];
  const input = (key: string, label: string, options: { type?: string; required?: boolean; placeholder?: string; wide?: boolean } = {}) => <TextField key={key} label={label} type={options.type} required={options.required} placeholder={options.placeholder} value={values[key] ?? ""} onChange={(value) => set(key, value)} wide={options.wide} />;
  const select = (key: string, label: string, options: { value: string; label: string }[], required = true) => <SelectField key={key} label={label} value={values[key] ?? ""} options={options} required={required} onChange={(value) => {
    if (kind === "proposals" && key === "clientId") setValues((current) => ({ ...current, clientId: value, projectId: "", milestoneId: "" }));
    else if (kind === "proposals" && key === "projectId") {
      const project = data.projects.find((item) => item.id === value);
      const projectMilestones = data.milestones.filter((milestone) => milestone.projectId === value);
      setValues((current) => ({ ...current, projectId: value, clientId: project?.clientId ?? "", ...Object.fromEntries(projectMilestones.map((milestone) => [`milestoneAmount:${milestone.id}`, current[`milestoneAmount:${milestone.id}`] ?? milestone.amount])) }));
    } else if (kind === "invoices" && key === "milestoneId") {
      const milestone = data.milestones.find((item) => item.id === value);
      const project = data.projects.find((item) => item.id === milestone?.projectId);
      const projectCategory = serviceOptions.find((service) => service.name === project?.service)?.name ?? "";
      setValues((current) => ({ ...current, milestoneId: value, amount: milestone?.amount ?? current.amount, dueDate: milestone?.dueDate || current.dueDate }));
      setInvoiceLines([{ category: projectCategory, amount: milestone?.amount ?? "0" }]);
    } else set(key, value);
  }} />;
  const area = (key: string, label: string, wide = true) => <TextArea key={key} label={label} value={values[key] ?? ""} onChange={(value) => set(key, value)} wide={wide} />;

  if (kind === "clients") {
    fields.push(input("name", "Client / company name", { required: true }), input("contact", "Contact person"), input("email", "Email", { type: "email" }), input("phone", "Phone"), input("country", "Country"));
  } else if (kind === "projects") {
    fields.push(select("clientId", "Client", data.clients.map((client) => ({ value: client.id, label: client.name }))), input("name", "Project name", { required: true }), input("startDate", "Start date", { type: "date" }), input("dueDate", "Due date", { type: "date" }));
  } else if (kind === "proposals") {
    const projectOptions = data.projects.filter((project) => !values.clientId || project.clientId === values.clientId).map((project) => ({ value: project.id, label: `${project.name} · ${data.clients.find((client) => client.id === project.clientId)?.name ?? "Client"}` }));
    const sum = projectMilestones.reduce((amount, milestone) => amount + (Number(values[`milestoneAmount:${milestone.id}`] ?? milestone.amount) || 0), 0);
    fields.push(
      select("clientId", "Client", data.clients.map((client) => ({ value: client.id, label: client.name }))),
      select("projectId", "Project", projectOptions),
      input("title", "Proposal title", { required: true }),
      input("validUntil", "Proposal valid until", { type: "date" }),
      !id && (
        <div key="proposal-milestones" className="rounded-2xl border border-white/10 bg-black/15 p-4 sm:col-span-2">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
            <h4 className="text-[18px] font-[500] text-white">Milestones</h4>
            <span className="text-sm font-semibold text-white/55">{projectMilestones.length} included</span>
          </div>
          {projectMilestones.length ?
          <div className="divide-y divide-white/[.05]">{projectMilestones.map((milestone, index) =>
          <div key={milestone.id} className="grid gap-3 py-1 first:pt-0 last:pb-0 sm:grid-cols-[28px_minmax(0,1fr)_200px]">
            <span className="pt-2 text-sm font-bold text-white/45">{String(index + 1).padStart(2, "0")}</span>
            <p className="pt-2 text-sm font-semibold text-white">{milestone.name}</p>
            <label className="flex min-w-0 items-center gap-2">
              <span className="ms-4 text-sm font-bold uppercase tracking-wide text-white/50">USD</span>
              <input aria-label={`Agreed amount in USD for ${milestone.name}`} type="text" min="0" step="0.01" value={values[`milestoneAmount:${milestone.id}`] ?? milestone.amount} onChange={(event) => set(`milestoneAmount:${milestone.id}`, event.target.value)} className="h-11 min-w-0 w-full text-end rounded-full border border-white/10 bg-black/20 px-4 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/55"/>
            </label>
          </div>)}</div> : <p className="text-sm font-semibold text-amber-100">Add all project milestones before creating its proposal.</p>}
          <div className="mt-1 flex justify-between border-t border-white/10 pt-4 text-sm font-[600]">
            <span className="text-white/50">Total Price of Project</span>
            <span className="text-[#bbff00]">{currency.format(sum)}</span>
          </div>
        </div>
      ),
      area("scope", "Project Scopes"),
      area("terms", "Conditions/Notes"),
    );
  } else if (kind === "invoices") {
    fields.push(
      select("milestoneId", "Project milestone", availableMilestones.map((milestone) => ({ value: milestone.id, label: `${data.projects.find((project) => project.id === milestone.projectId)?.name ?? "Project"} · ${milestone.name}` }))),
      input("number", "Invoice number", { required: true }), input("issueDate", "Issue date", { type: "date", required: true }), input("dueDate", "Due date", { type: "date" }),
      <section key="invoice-breakdown" className="sm:col-span-2">
        <div className={AOS_TABLE_WRAP}>
          <table className="w-full min-w-[560px] text-left text-base">
            <thead className={AOS_TABLE_HEAD}><tr><th className="w-16 px-3 py-2 text-center">No.</th><th className="px-3 py-2 ps-5">Category Name</th><th className="w-40 px-3 py-2 ps-5">Amount</th><th className="w-20 px-3 py-2 text-center">Action</th></tr></thead>
            <tbody className="bg-primary/1.5">{categoryPagination.pageRows.map((line, pageIndex) => { const index = (categoryPagination.page - 1) * 10 + pageIndex; return <tr key={`invoice-line-${index}`} className="border-t border-primary/5 bg-secondary/30 [&_td]:!py-1.5">
              <td className="px-1 py-2 text-center text-sm font-medium text-white/55">{String(index + 1).padStart(2, "0")}</td>
              <td className="px-1 py-2"><input required aria-label={`Category name ${index + 1}`} value={line.category} onChange={(event) => setInvoiceLines((current) => current.map((item, row) => row === index ? { ...item, category: event.target.value } : item))} placeholder="Category name" className="h-11 w-full rounded-full border border-white/10 bg-black/20 px-4 text-sm font-medium text-white outline-none placeholder:text-white/35 focus:border-[#bbff00]/50" /></td>
              <td className="px-1 py-2"><input required aria-label={`Amount for category ${index + 1}`} type="text" min="0" step="0.01" value={line.amount} onChange={(event) => setInvoiceLines((current) => current.map((item, row) => row === index ? { ...item, amount: event.target.value } : item))} className="h-11 w-full rounded-full border border-white/10 bg-black/20 px-4 text-right text-sm font-medium text-white outline-none focus:border-[#bbff00]/50" /></td>
              <td className="px-1 py-2 text-center"><button type="button" disabled={invoiceLines.length < 2} aria-label={`Remove category ${index + 1}`} onClick={() => setInvoiceLines((current) => current.filter((_, row) => row !== index))} className="mx-auto grid size-8 cursor-pointer place-items-center rounded-full bg-red-400/20 text-red-400/70 transition-colors hover:bg-red-400/30 hover:text-red-500 disabled:cursor-not-allowed disabled:opacity-30"><X size={18} /></button></td>
            </tr>; })}</tbody>
            <tfoot className="border-t border-primary/5 bg-secondary/30"><tr><td colSpan={4} className="px-3 py-2"><AddButton compact onClick={() => setInvoiceLines((current) => [...current, { category: "", amount: "0" }])}>Add More Category</AddButton></td></tr></tfoot>
          </table>
        </div>
        <TablePagination page={categoryPagination.page} pageCount={categoryPagination.pageCount} total={categoryPagination.total} onPageChange={categoryPagination.setPage} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div className="flex items-center gap-3"><p className="text-sm font-semibold text-white/75">Milestone total</p><p className="text-sm font-bold text-white">{currency.format(Number(selectedMilestone?.amount) || 0)}</p></div>
          <div className="flex items-center gap-3"><p className="text-sm font-semibold text-white/75">Added total</p><p className="text-sm font-bold text-white">{currency.format(invoiceLineTotal)}</p></div>
        </div>
        {selectedMilestone && <p aria-live="polite" className={`mt-2 text-sm font-semibold ${invoiceLineMatchesMilestone ? "text-emerald-200" : "text-amber-100"}`}>{invoiceLineMatchesMilestone ? "Breakdown matches the agreed milestone amount." : `Adjust the allocation by ${currency.format(Math.abs(Number(selectedMilestone.amount) - invoiceLineTotal))} to match the milestone amount.`}</p>}
      </section>,
    );
  } else if (kind === "project-cases") {
    fields.push(input("slug", "Slug", { required: true, placeholder: "project-case-slug" }), input("type", "Type", { required: true }), input("title", "Title", { required: true, wide: true }), input("image", "Image URL", { required: true, wide: true }), area("description", "Description"));
  } else {
    fields.push(input("name", "Expense name", { required: true }), input("category", "Category"), input("amount", "Amount (USD)", { type: "text", required: true }), input("date", "Date", { type: "date", required: true }), area("notes", "Notes"));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind === "project-cases" && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug.trim()) || data.cases.some((item) => item.slug === values.slug.trim() && item.slug !== id))) return;
    if (kind === "projects" && !data.clients.some((client) => client.id === values.clientId)) return;
    if (kind === "proposals" && (!data.clients.some((client) => client.id === values.clientId) || !data.projects.some((project) => project.id === values.projectId) || !projectMilestones.length)) return;
    if (kind === "invoices" && (!selectedMilestone || !invoiceCanSave)) return;
    onSave(kind === "invoices" ? { ...values, amount: invoiceLineTotal.toFixed(2), serviceBreakdown: JSON.stringify(invoiceLines) } : values);
  }

  if (!portalReady) return null;

  return createPortal(<div className="fixed inset-0 z-[100]">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-primary/1 backdrop-blur-[30px]" />
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-25"
      style={{
        backgroundImage: `linear-gradient(rgb(187 255 0 / 15%) 1px, transparent 1px), linear-gradient(90deg, rgb(187 255 0 / 15%) 1px, transparent 1px)`,
        backgroundSize: "3px 3px",
      }}
    />
    <div className="absolute inset-0 overflow-y-auto overscroll-contain" onMouseDown={(event) => { if (!(event.target as HTMLElement).closest('[role="dialog"]')) onClose(); }}>
    <div className="flex min-h-full items-start justify-center p-4">
    <section role="dialog" aria-modal="true" aria-labelledby="aos-editor-title" className="my-auto w-full max-w-[700px] shrink-0 rounded-[26px] bg-black/45 p-5 backdrop-blur-[40px] sm:rounded-[42px] sm:p-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-4">
          <h4 id="aos-editor-title" className="text-[36px] capitalize font-[300]">{kind === "invoices" ? hasExistingInvoiceCategories ? "Edit Categories" : "Add Categories" : id ? `Edit ${singular[kind].toLowerCase()}` : `Add ${singular[kind].toLowerCase()}`}</h4>
    {kind === "clients" && !id && <div className="w-full min-w-[220px] sm:w-[300px]"><ModalDropdown ariaLabel="Optional request" value={selectedBuyerRequest} placeholder={buyerRequestsLoading ? "Loading requests…" : "Select request (optional)"} options={buyerRequests.map((request) => ({ value: request.id, label: `${request.name} · ${request.email} · ${request.request_type}` }))} onChange={(value) => {
            setSelectedBuyerRequest(value);
            const request = buyerRequests.find((item) => item.id === value);
            if (request) setValues((current) => ({ ...current, name: "", contact: request.name, email: request.email, phone: request.phone, country: request.country || countryFromPhone(request.phone) }));
          }} /></div>}
        </div>
        <button onClick={onClose} aria-label="Close form" className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-red-400/20 text-red-400/70 hover:bg-red-400/30 hover:text-red-500">
          <X size={21} />
        </button>
      </div>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">{fields}
        <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
          <button type="button" onClick={onClose} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-red-400/10 ps-1 pe-6 text-base font-semibold capitalize text-red-300 transition-colors hover:bg-red-400/20 hover:text-red-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-red-400/15"><X size={17} /></span>Cancel</button>
          <button disabled={kind === "invoices" && !invoiceCanSave} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-emerald-400/10 ps-1 pe-6 text-base font-semibold capitalize text-emerald-300 transition-colors hover:bg-emerald-400/20 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-400/15"><Check size={17} /></span>Save {singular[kind].toLowerCase()}
          </button>
        </div>
      </form>
    </section>
    </div>
    </div>
  </div>, document.body);
}

function editorDefaults(kind: EditorKind, data: AosData): Record<string, string> {
  if (kind === "projects") return { clientId: data.clients[0]?.id ?? "", startDate: today() };
  if (kind === "proposals") {
    const project = data.projects.find((item) => data.milestones.some((milestone) => milestone.projectId === item.id)) ?? data.projects[0];
    const milestones = data.milestones.filter((item) => item.projectId === project?.id);
    return { clientId: project?.clientId ?? data.clients[0]?.id ?? "", projectId: project?.id ?? "", ...Object.fromEntries(milestones.map((milestone) => [`milestoneAmount:${milestone.id}`, milestone.amount])), title: project?.name ?? "", status: "Draft", version: "1" };
  }
  if (kind === "invoices") return { proposalId: "", amount: "0", number: `REL-${new Date().getFullYear()}-${String(data.invoices.length + 1).padStart(4, "0")}`, issueDate: today(), dueDate: plusDays(14) };
  if (kind === "expenses") return { amount: "0", date: today() };
  return {};
}

function TextField({ label, value, onChange, type = "text", required = false, placeholder, wide = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; placeholder?: string; wide?: boolean }) {
  return <label className={`block min-w-0 text-sm font-semibold text-white/75 ${wide ? "sm:col-span-2" : ""}`}><span className="ms-4">{label}</span><input type={type} required={required} min={type === "number" ? "0" : undefined} step={type === "number" ? "0.01" : undefined} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} style={type === "date" ? { colorScheme: "dark", accentColor: "#bbff00" } : undefined} className="mt-2 h-11 w-full rounded-full border border-white/10 bg-black/20 px-4 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/55" /></label>;
}

function TextArea({ label, value, onChange, wide = true }: { label: string; value: string; onChange: (value: string) => void; wide?: boolean }) {
  return <label className={`block min-w-0 text-sm font-semibold text-white/75 ${wide ? "sm:col-span-2" : ""}`}><span className="ms-4">{label}</span><textarea value={value} onChange={(event) => onChange(event.target.value)} rows={3} className="mt-2 w-full rounded-[24px] border border-white/10 bg-black/20 px-4 py-3 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/55" /></label>;
}

function SelectField({ label, value, options, onChange, required = true }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; required?: boolean }) {
  return <label className="block min-w-0 text-sm font-semibold text-white/75"><span className="ms-4">{label}</span><div className="mt-2"><ModalDropdown ariaLabel={label} value={value} placeholder={`Select ${label.toLowerCase()}`} options={options} onChange={onChange} required={required} /></div></label>;
}
