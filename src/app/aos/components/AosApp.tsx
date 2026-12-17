"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, Menu, Users, X, Search } from "lucide-react";
import { ProjectFilterMenu } from "@/app/aos/components/shared/ProjectFilterMenu";
import { Login } from "@/app/aos/components/Login";
import { WorkspaceSidebar } from "@/app/aos/components/navigation/WorkspaceSidebar";
import { ProjectMilestonesModal } from "@/app/aos/components/modals/ProjectMilestonesModal";
import { RecordEditor } from "@/app/aos/components/modals/RecordEditor";
import { AccountPage } from "@/app/aos/components/pages/AccountPage";
import { ClientsPage } from "@/app/aos/components/pages/ClientsPage";
import { DashboardPage } from "@/app/aos/components/pages/DashboardPage";
import { InvoicesPage } from "@/app/aos/components/pages/InvoicesPage";
import { ProjectsPage } from "@/app/aos/components/pages/ProjectsPage";
import { ProposalsPage } from "@/app/aos/components/pages/ProposalsPage";
import { StatementsPage } from "@/app/aos/components/pages/StatementsPage";
import { BuyerRequestsPage } from "@/app/aos/components/pages/BuyerRequestsPage";
import { ProjectCasesPage } from "@/app/aos/components/pages/ProjectCasesPage";
import { SettingsPage } from "@/app/aos/components/pages/SettingsPage";
import { useAosSession } from "@/app/aos/hooks/useAosSession";
import { useAosActions } from "@/app/aos/hooks/useAosActions";
import { AddButton } from "@/app/aos/components/AosUI";
import { downloadInvoicePdf, downloadProposalPdf, previewInvoicePdf, previewStatementPdf, previewProposalPdf } from "@/app/aos/lib/pdf";
import { plusDays, today } from "@/app/aos/lib/date";
import type { EditorState } from "@/app/aos/lib/editor";
import { canCreate, feedbackTone, feedbackToneClasses, saveWorkspaceData, total } from "@/app/aos/lib/workspace";
import {
  WORKFLOW_PAGES, type Invoice, type WorkflowPage,
} from "@/app/aos/lib/types";

export default function AosApp() {
  const {
    configured, authenticated, checkingSession, dataReady,
    username, setUsername, password, setPassword, loginError, loginBusy,
    storageError, setStorageError, data, setData, signIn, signOut: signOutSession,
    retryConnection,
  } = useAosSession();
  const [activePage, setActivePage] = useState<WorkflowPage>("dashboard");
  const [dashboardDateTime, setDashboardDateTime] = useState("");
  const [invoiceProjectFilter, setInvoiceProjectFilter] = useState("");
  const [milestoneProjectId, setMilestoneProjectId] = useState("");
  const [editor, setEditor] = useState<EditorState>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [emailBusyId, setEmailBusyId] = useState("");
  const [query, setQuery] = useState("");
  const [unreadRequestCount, setUnreadRequestCount] = useState(0);
  const markRequestsRead = useCallback(() => setUnreadRequestCount(0), []);
  const { openEditor, saveRecord, saveProjectMilestones, updateProposalStatus, sendProposalEmail, sendInvoiceEmail, markInvoicePaid, deleteRecord, downloadBackup, importBackup } = useAosActions({ data, setData, setActivePage, setEditor, setMilestoneProjectId, setNotice, setEmailBusyId });

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 10_000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    const format = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
    const update = () => setDashboardDateTime(format.format(new Date()));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!authenticated || !dataReady) return;
    let active = true;
    const refreshUnreadCount = async () => {
      try {
        const response = await fetch("/aos/api/buyer-requests?count=unread", { cache: "no-store" });
        const result = await response.json() as { count?: number };
        if (active && response.ok) setUnreadRequestCount(result.count ?? 0);
      } catch {
        // Keep the last known count when the notification request is temporarily unavailable.
      }
    };
    void refreshUnreadCount();
    const interval = window.setInterval(() => { void refreshUnreadCount(); }, 30_000);
    window.addEventListener("focus", refreshUnreadCount);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshUnreadCount);
    };
  }, [authenticated, dataReady, activePage]);

  const collected = total(data.invoices.filter((invoice) => invoice.status === "Paid"));
  const outstanding = total(data.invoices.filter((invoice) => invoice.status !== "Paid"));
  const totalCosts = total(data.expenses);
  const currentClient = (id: string) => data.clients.find((client) => client.id === id);
  const proposalInvoiceForProject = (projectId: string): Invoice | undefined => {
    const proposal = data.proposals.filter((item) => item.projectId === projectId && item.status === "Approved").sort((a, b) => b.version - a.version)[0];
    if (!proposal) return undefined;
    const milestones = proposal.milestoneIds.map((id) => data.milestones.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
    if (!milestones.length) return undefined;
    const existing = data.invoices.find((invoice) => invoice.proposalId === proposal.id && invoice.invoiceType === "proposal");
    const year = new Date().getFullYear();
    const sequence = data.invoices.reduce((highest, invoice) => {
      const match = invoice.number.match(new RegExp(`^REL-${year}-(\\d+)$`));
      return Math.max(highest, match ? Number(match[1]) : 0);
    }, 0) + 1;
    return {
      id: `proposal-${projectId}`,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      number: existing?.number ?? `REL-${year}-${String(sequence).padStart(4, "0")}`,
      proposalId: proposal.id,
      projectId,
      milestoneId: milestones[0].id,
      milestoneIds: milestones.map((item) => item.id),
      invoiceType: "proposal",
      clientId: proposal.clientId,
      amount: milestones.reduce((sum, item) => sum + (Number(proposal.milestoneAmounts[item.id] ?? item.amount) || 0), 0).toFixed(2),
      serviceBreakdown: [],
      issueDate: existing?.issueDate || today(),
      dueDate: milestones.map((item) => item.dueDate).filter(Boolean).sort()[0] || plusDays(14),
      status: existing?.status ?? "Draft",
      paidDate: existing?.paidDate ?? "",
      invoiceSentAt: existing?.invoiceSentAt ?? "",
      receiptSentAt: existing?.receiptSentAt ?? "",
    };
  };
  const filteredRecords = useMemo(() => {
    const key = query.trim().toLowerCase();
    if (!key) return null;
    const matches = (...values: unknown[]) => values.some((value) => JSON.stringify(value ?? "").toLowerCase().includes(key));
    const projectFor = (id: string) => data.projects.find((project) => project.id === id);
    const clientFor = (id: string) => data.clients.find((client) => client.id === id);
    const milestoneFor = (id: string) => data.milestones.find((milestone) => milestone.id === id);
    const proposalForMilestone = (id: string) => data.proposals.filter((proposal) => proposal.milestoneIds.includes(id) || proposal.milestoneId === id);
    return {
      clients: data.clients.filter((row) => matches(row)),
      projects: data.projects.filter((row) => matches(row, clientFor(row.clientId))),
      milestones: data.milestones.filter((row) => matches(row, projectFor(row.projectId), clientFor(projectFor(row.projectId)?.clientId ?? ""), proposalForMilestone(row.id))),
      proposals: data.proposals.filter((row) => matches(row, projectFor(row.projectId), clientFor(row.clientId), row.milestoneIds.map(milestoneFor))),
      invoices: data.invoices.filter((row) => matches(row, projectFor(row.projectId), clientFor(row.clientId), row.milestoneIds?.map(milestoneFor) ?? milestoneFor(row.milestoneId), data.proposals.find((proposal) => proposal.id === row.proposalId))),
      expenses: data.expenses.filter((row) => matches(row)),
    };
  }, [data, query]);
  async function signOut() {
    await signOutSession();
    setActivePage("dashboard");
  }

  if (checkingSession) return <WorkspaceLoader message="Opening Private Workspace" />;
  if (!authenticated) return <Login configured={configured} username={username} password={password} error={loginError} busy={loginBusy} setUsername={setUsername} setPassword={setPassword} onSubmit={signIn} />;
  if (!dataReady && storageError) return <main className="grid min-h-screen place-items-center bg-[#07100d] px-5 text-white"><div className="max-w-xl rounded-3xl border border-red-400/20 bg-white/[.03] p-7"><h1 className="text-2xl font-semibold">Private storage isn’t connected</h1><p className="mt-3 text-base leading-relaxed text-white/65">AOS can’t open your hosted database yet, so it has stopped before showing or saving workspace data.</p><p role="alert" className="mt-4 text-sm text-red-300">{storageError}</p><div className="mt-6 flex gap-3"><button onClick={() => void retryConnection()} className="aos-button aos-button--primary">Retry connection</button><button onClick={() => void signOut()} className="aos-button aos-button--neutral">Sign out</button></div></div></main>;
  if (!dataReady) return <WorkspaceLoader message="Loading Private Workspace" />;

  const filtered = filteredRecords;

  return (
    <main id="aos-workspace" className="min-h-screen relative bg-secondary text-white bg-secondary">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 opacity-40"
        style={{
          backgroundImage: `linear-gradient(rgb(187 255 0 / 7%) 1px, transparent 1px), linear-gradient(90deg, rgb(187 255 0 / 7%) 1px, transparent 1px)`,
          backgroundSize: "3px 3px",
        }}
      />
      <div aria-hidden="true" className="pointer-events-none fixed z-1 left-0 top-0 h-[300px] w-[800px] rounded-full bg-primary/5 sm:h-[420px] sm:blur-[140px]" />
      <div aria-hidden="true" className="pointer-events-none fixed z-1 left-auto right-0 bottom-0 h-[300px] w-[800px] rounded-full bg-primary/5 sm:h-[420px] sm:blur-[140px]" />
      <div className="relative flex min-h-screen">
        <WorkspaceSidebar
          activePage={activePage}
          mobileOpen={mobileNavOpen}
          onNavigate={(page) => { setActivePage(page); setQuery(""); setMobileNavOpen(false); }}
          onClose={() => setMobileNavOpen(false)}
          onSignOut={() => void signOut()}
        />
        <div className="relative min-w-0 flex-1">
          <header className="sticky top-0 z-100 flex h-[72px] items-center justify-between bg-primary/5 border-b border-primary/1 px-4 backdrop-blur-[100px] sm:px-4 lg:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <button className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 text-white/75 lg:hidden" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={19} /></button>
              <div className="min-w-0">
                <p className="truncate text-[18px] font-[500] tracking-wide">{WORKFLOW_PAGES.find((page) => page.id === activePage)?.label}</p>
                <p className="hidden truncate text-sm font-[600] tracking-[.35px] text-white/60 sm:block">Relvo · Private workspace</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-2">
              <button type="button" onClick={() => setActivePage("buyer-requests")} aria-label={`Requests${unreadRequestCount ? `, ${unreadRequestCount} unchecked` : ""}`} title="Requests" className="relative grid size-11 cursor-pointer place-items-center rounded-full bg-primary/8 text-white/75 transition-colors hover:bg-primary/15 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                <Bell size={20} strokeWidth={1.7} />
                {unreadRequestCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold leading-none text-secondary">{unreadRequestCount > 99 ? "99+" : unreadRequestCount}</span>}
              </button>
              <label className="hidden h-12 w-[min(42vw,420px)] items-center gap-2 rounded-full border border-white/0 ps-1 pe-4 text-white/75 transition focus-within:border-primary/25 md:flex bg-secondary">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-white">
                  <Search size={20} strokeWidth={1.65} />
                </span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search here" className="w-full text-[14px] font-[600] tracking-[.8px] text-white outline-none placeholder:text-primary/40" />
              </label>
            </div>
          </header>
          <div className="relative mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:pb-30 lg:pt-12">
            {activePage !== "statements" && <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h4 className="text-[45px] leading-[60px] font-[200] tracking-wide">{pageTitle[activePage]}</h4>
                <p className="max-w-5xl text-[20px] font-[400] leading-relaxed text-white/65 tracking-wide">{WORKFLOW_PAGES.find((page) => page.id === activePage)?.description}</p>
              </div>
              <div className="flex w-full flex-wrap items-end justify-end gap-3 sm:w-auto">
                {activePage === "dashboard" && <time className="uppercase inline-flex rounded-full px-4 py-1 text-[14px] font-[600] tracking-wider bg-[#bbff00]/10 text-white/80">{dashboardDateTime}</time>}
                <label className="flex h-10 w-full min-w-[190px] items-center gap-2 rounded-xl border border-white/10 px-3 text-white/40 md:hidden sm:w-[220px]">
                  <Users size={15} />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search records" className="w-full bg-transparent text-base font-semibold text-white outline-none placeholder:text-white/35" />
                </label>
                {activePage === "invoices" ?
                  <div className="flex h-12 w-full items-center justify-end gap-2 sm:w-auto">
                    <ProjectFilterMenu projects={data.projects} value={invoiceProjectFilter} onChange={setInvoiceProjectFilter} />
                  </div> :
                  <>
                    {activePage === "clients" &&
                      <AddButton onClick={() => openEditor("clients")} disabled={!canCreate("clients", data)}>
                        Add client
                      </AddButton>
                    }
                    {activePage === "projects" &&
                      <AddButton onClick={() => openEditor("projects")} disabled={!canCreate("projects", data)}>
                        New project
                      </AddButton>
                    }
                    {activePage === "project-cases" &&
                      <AddButton onClick={() => openEditor("project-cases")}>
                        Add project case
                      </AddButton>
                    }
                    {activePage === "proposals" &&
                      <AddButton onClick={() => openEditor("proposals")} disabled={!canCreate("proposals", data)}>
                        Create proposal
                      </AddButton>
                    }
                    {activePage === "account" &&
                      <AddButton onClick={() => openEditor("expenses")}>
                        Add expense
                      </AddButton>
                    }
                  </>
                }
              </div>
            </div>}
            {storageError &&
              <div role="alert" className={`mb-5 flex items-center justify-between gap-3 rounded-full px-4 pe-2 py-2 text-sm font-semibold ${feedbackToneClasses.error}`}>
                <span className="min-w-0 flex-1">Cloud save failed: {storageError} Your latest changes are only in this open session until they save.</span>
                <button onClick={() => { const snapshot = data; setStorageError(""); void saveWorkspaceData(snapshot).catch((error: unknown) => setStorageError(error instanceof Error ? error.message : "Could not save the hosted workspace.")); }} className="aos-button aos-button--danger shrink-0">Retry save</button>
              </div>
            }
            {notice && (() => {
              const tone = feedbackTone(notice);
              return <div role={tone === "error" ? "alert" : "status"} className={`mb-5 flex items-center justify-between gap-3 rounded-full px-4 pe-2 py-2 text-sm font-semibold ${feedbackToneClasses[tone]}`}>
                <span className="min-w-0 flex-1">{notice}</span>
                <button onClick={() => setNotice("")} aria-label="Dismiss notice" className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-white/[.06] text-current transition hover:bg-white/[.12]">
                  <X size={20} />
                </button>
              </div>;
            })()}
            {activePage === "dashboard" && <DashboardPage data={data} collected={collected} outstanding={outstanding} costs={totalCosts} onNavigate={setActivePage} />}
            {activePage === "buyer-requests" && <BuyerRequestsPage query={query} onRequestsRead={markRequestsRead} />}
            {activePage === "clients" &&
              <ClientsPage clients={filtered?.clients ?? data.clients} onAddProject={(clientId) => { setActivePage("projects"); openEditor("projects", undefined, clientId ? { clientId } : undefined); }} onEdit={(id) => openEditor("clients", id)} onDelete={(id) => deleteRecord("clients", id)} onNext={() => setActivePage("projects")} />
            }
            {activePage === "projects" &&
              <ProjectsPage rows={filtered?.projects ?? data.projects} clientName={(id) => currentClient(id)?.name ?? "Unknown client"} milestoneCount={(id) => data.milestones.filter((milestone) => milestone.projectId === id).length} hasApprovedProposal={(id) => data.proposals.some((proposal) => proposal.projectId === id && proposal.status === "Approved")} onEdit={(id) => openEditor("projects", id)} onDelete={(id) => deleteRecord("projects", id)} onManageMilestones={(project) => setMilestoneProjectId(project.id)} onAddProposal={(project) => { setActivePage("proposals"); openEditor("proposals", undefined, { clientId: project.clientId, projectId: project.id, title: project.name }); }} onViewProposal={(project) => { const proposal = data.proposals.filter((row) => row.projectId === project.id && row.status === "Approved").sort((a, b) => b.version - a.version)[0]; if (proposal) previewProposalPdf(proposal, { client: currentClient(proposal.clientId), projectName: project.name, milestones: data.milestones }); }} onNext={() => { const project = data.projects[0]; if (project) setMilestoneProjectId(project.id); }} />
            }
            {activePage === "project-cases" &&
              <ProjectCasesPage rows={filtered ? data.cases.filter((item) => JSON.stringify(item).toLowerCase().includes(query.trim().toLowerCase())) : data.cases} onEdit={(slug) => openEditor("project-cases", slug)} onDelete={(slug) => deleteRecord("project-cases", slug)} />
            }
            {activePage === "proposals" &&
              <ProposalsPage data={data} rows={filtered?.proposals ?? data.proposals} clientName={(proposal) => currentClient(proposal.clientId)?.name ?? "Unknown client"} busyId={emailBusyId} onSend={(proposal) => void sendProposalEmail(proposal)} onPreview={(proposal) => previewProposalPdf(proposal, { client: currentClient(proposal.clientId), projectName: data.projects.find((project) => project.id === proposal.projectId)?.name || proposal.title, milestones: data.milestones })} onDownload={(proposal) => downloadProposalPdf(`Proposal-${proposal.title}`, proposal, { client: currentClient(proposal.clientId), projectName: data.projects.find((project) => project.id === proposal.projectId)?.name || proposal.title, milestones: data.milestones })} onEdit={(id) => openEditor("proposals", id)} onDelete={(id) => deleteRecord("proposals", id)} onStatus={updateProposalStatus} />
            }
            {activePage === "invoices" &&
              <InvoicesPage rows={filtered?.invoices ?? data.invoices} projects={data.projects.filter((project) => data.proposals.some((proposal) => proposal.projectId === project.id && proposal.status === "Approved" && proposal.milestoneIds.some((id) => data.milestones.some((milestone) => milestone.id === id && milestone.projectId === project.id))))} milestones={data.milestones.filter((milestone) => data.proposals.some((proposal) => proposal.projectId === milestone.projectId && proposal.status === "Approved" && (proposal.milestoneIds.includes(milestone.id) || proposal.milestoneId === milestone.id)))} invoicedMilestoneIds={data.invoices.flatMap((invoice) => invoice.milestoneIds?.length ? invoice.milestoneIds : [invoice.milestoneId]).filter(Boolean)} projectFilter={invoiceProjectFilter} clientName={(id) => currentClient(id)?.name ?? "Unknown client"} projectName={(id) => data.projects.find((project) => project.id === id)?.name ?? "Service"} milestoneName={(id) => data.milestones.find((milestone) => milestone.id === id)?.name ?? "—"} busyId={emailBusyId} onOpenProposalInvoice={(projectId) => {
                const invoice = proposalInvoiceForProject(projectId);
                if (!invoice) return;
                const milestones = invoice.milestoneIds?.map((id) => data.milestones.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item)) ?? [];
                void previewInvoicePdf(invoice, { client: currentClient(invoice.clientId), projectName: data.projects.find((item) => item.id === projectId)?.name, milestones, milestoneNames: milestones.map((item) => item.name) });
              }} onEmailProposalInvoice={(projectId) => {
                const invoice = proposalInvoiceForProject(projectId);
                if (invoice) void sendInvoiceEmail(invoice, "invoice");
              }} onCreateMilestoneInvoice={(milestoneId) => openEditor("invoices", undefined, { milestoneId })} onEditCategories={(invoice) => openEditor("invoices", invoice.id)} onSend={(invoice, action) => void sendInvoiceEmail(invoice, action)} onMarkPaid={markInvoicePaid} onDelete={(id) => deleteRecord("invoices", id)} onPreview={(invoice) => {
                const invoiceMilestones = (invoice.milestoneIds?.length ? invoice.milestoneIds : [invoice.milestoneId]).map((id) => data.milestones.find((milestone) => milestone.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
                previewInvoicePdf(invoice, { client: currentClient(invoice.clientId), projectName: data.projects.find((project) => project.id === invoice.projectId)?.name, milestones: invoiceMilestones, milestoneNames: invoiceMilestones.map((item) => item.name) });
              }} onDownload={(invoice) => {
                const invoiceMilestones = (invoice.milestoneIds?.length ? invoice.milestoneIds : [invoice.milestoneId]).map((id) => data.milestones.find((milestone) => milestone.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
                downloadInvoicePdf(`Invoice-${invoice.number}`, invoice, { client: currentClient(invoice.clientId), projectName: data.projects.find((project) => project.id === invoice.projectId)?.name, milestones: invoiceMilestones, milestoneNames: invoiceMilestones.map((item) => item.name) });
              }} />
            }
            {activePage === "account" &&
              <AccountPage data={data} collected={collected} outstanding={outstanding} costs={totalCosts} onNavigate={setActivePage} />
            }
            {activePage === "statements" &&
              <StatementsPage data={filtered ? { ...data, invoices: filtered.invoices, expenses: filtered.expenses } : data} onPreview={previewStatementPdf} />
            }
            {activePage === "settings" && <SettingsPage onDownload={downloadBackup} onImport={importBackup} />}
          </div>
        </div>
      </div>
      {editor &&
        <RecordEditor key={`${editor.kind}-${editor.id ?? "new"}`} kind={editor.kind} id={editor.id} prefill={editor.prefill} data={data} onClose={() => setEditor(null)} onSave={(values) => saveRecord(editor.kind, editor.id, values)} />
      }
      {milestoneProjectId &&
        <ProjectMilestonesModal key={milestoneProjectId} data={data} projectId={milestoneProjectId} onClose={() => setMilestoneProjectId("")} onSave={(projectId, rows) => { saveProjectMilestones(projectId, rows); setMilestoneProjectId(""); }} />
      }
    </main>
  );
}

function WorkspaceLoader({ message }: { message: string }) {
  return (
    <main aria-busy="true" className="relative grid min-h-screen place-items-center overflow-hidden bg-[#07100d] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-35" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, rgb(187 255 0 / 10%) .7px, transparent 1px)", backgroundSize: "4px 4px" }} />
      <div aria-hidden="true" className="pointer-events-none absolute size-[28rem] rounded-full bg-primary/[0.06] blur-[110px]" />
      <div role="status" aria-live="polite" className="relative flex flex-col items-center gap-5">
        <span className="sr-only">{message}</span>
        <span aria-hidden="true" className="relative grid size-16 place-items-center">
          <span className="absolute inset-0 rounded-full border-2 border-primary/15 border-t-primary animate-spin motion-reduce:animate-none" />
          <span className="size-3 rounded-full bg-primary shadow-[0_0_24px_rgba(187,255,0,0.8)] animate-pulse motion-reduce:animate-none" />
        </span>
      </div>
    </main>
  );
}

const pageTitle: Record<WorkflowPage, string> = { dashboard: "Dashboard", "buyer-requests": "Requests", clients: "Clients", projects: "Projects", "project-cases": "Project Cases", proposals: "Proposals & Revisions", invoices: "Invoices & Payments", account: "Account & Cash Flow", statements: "Statements", settings: "Settings" };
