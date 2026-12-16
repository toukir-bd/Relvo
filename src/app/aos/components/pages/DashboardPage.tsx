"use client";
import type { AosData, Invoice, Proposal, WorkflowPage } from "@/app/aos/lib/types";
import { currency, DashboardCardAction, EmptyState, projectStatusTone, Tag } from "@/app/aos/components/AosUI";
type SalesMonth = { key: string; label: string; invoiced: number; target: number; collected: number };

function buildSalesMonths(invoices: Invoice[], proposals: Proposal[]): SalesMonth[] {
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, index) => new Date(now.getFullYear(), now.getMonth() - 11 + index, 1));
  const keys = new Set(months.map((date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`));
  const totals = new Map(months.map((date) => [
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
    { invoiced: 0, target: 0, collected: 0 },
  ]));

  invoices.forEach((invoice) => {
    const issuedDate = invoice.issueDate || invoice.createdAt.slice(0, 10);
    const issuedKey = issuedDate.slice(0, 7);
    if (keys.has(issuedKey)) totals.get(issuedKey)!.invoiced += Number(invoice.amount) || 0;

    if (invoice.status === "Paid") {
      const collectedDate = invoice.paidDate || issuedDate;
      const collectedKey = collectedDate.slice(0, 7);
      if (keys.has(collectedKey)) totals.get(collectedKey)!.collected += Number(invoice.amount) || 0;
    }
  });

  proposals.filter((proposal) => proposal.status === "Approved").forEach((proposal) => {
    const approvedKey = proposal.createdAt.slice(0, 7);
    if (keys.has(approvedKey)) totals.get(approvedKey)!.target += Number(proposal.amount) || 0;
  });

  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "short" });
  return months.map((date) => {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const label = `${monthLabel.format(date)}${date.getFullYear() !== now.getFullYear() ? ` '${String(date.getFullYear()).slice(-2)}` : ""}`;
    return { key, label, ...totals.get(key)! };
  });
}

export function DashboardPage({ data, collected, outstanding, costs, onNavigate }: { data: AosData; collected: number; outstanding: number; costs: number; onNavigate: (page: WorkflowPage) => void }) {
  const months = buildSalesMonths(data.invoices, data.proposals);
  const maxValue = Math.max(0, ...months.flatMap((month) => [month.invoiced, month.target, month.collected]));
  const rawStep = maxValue > 0 ? maxValue / 4 : 1;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const tickStep = Math.ceil(rawStep / magnitude) * magnitude;
  const chartMax = tickStep * 4;
  const chart = { left: 62, right: 880, top: 20, bottom: 232 };
  const chartHeight = chart.bottom - chart.top;
  const chartWidth = chart.right - chart.left;
  const compactCurrency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 0 });
  const projectValue = (projectId: string) => {
    const milestoneTotal = data.milestones
      .filter((milestone) => milestone.projectId === projectId)
      .reduce((total, milestone) => total + (Number(milestone.amount) || 0), 0);
    if (milestoneTotal > 0) return milestoneTotal;
    const latestProposal = data.proposals
      .filter((proposal) => proposal.projectId === projectId)
      .sort((a, b) => b.version - a.version || b.createdAt.localeCompare(a.createdAt))[0];
    return Number(latestProposal?.amount) || 0;
  };
  const topClients = [...data.clients]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 1);
  const topProjects = [...data.projects]
    .sort((a, b) => projectValue(b.id) - projectValue(a.id) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 1);
  const recentInvoices = [...data.invoices].sort((a, b) => (b.issueDate || b.createdAt).localeCompare(a.issueDate || a.createdAt)).slice(0, 2);
  const sent = data.invoices.filter((invoice) => invoice.status === "Sent").length;
  const projectName = (id: string) => data.projects.find((project) => project.id === id)?.name || "Project";
  const metrics = [
    { title: "Collected Funds", value: currency.format(collected), note: "Paid", tone: "green" as const, accent: "text-white" },
    { title: "Sent Invoices Payment", value: currency.format(outstanding), note: `${sent} Awaiting ${sent === 1 ? "" : "s"}`, tone: "orange" as const, accent: "text-white" },
    { title: "Expenses Costs", value: currency.format(costs), note: "Recorded", tone: "red" as const, accent: "text-white" },
  ];
  const summaryCards = [
    { title: "Proposals", value: String(data.proposals.length).padStart(2, "0"), badge: "Approved", tone: "green" as const, accent: "text-white", page: "proposals" as const },
    { title: "Invoices", value: String(data.invoices.length).padStart(2, "0"), badge: "Awaiting", tone: "orange" as const, accent: "text-white", page: "invoices" as const },
    { title: "Available funds", value: currency.format(collected - costs), badge: "Available", tone: "lime" as const, accent: "text-primary", page: "account" as const },
  ];
  const chartPoints = (key: "invoiced" | "target" | "collected") => months.map((month, index) => ({
    x: chart.left + (chartWidth * index) / Math.max(1, months.length - 1),
    y: chart.bottom - ((month[key] || 0) / chartMax) * chartHeight,
  }));
  const smoothPath = (points: { x: number; y: number }[]) => points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const beforePrevious = points[index - 2] ?? previous;
    const next = points[index + 1] ?? point;
    const firstControl = {
      x: previous.x + (point.x - beforePrevious.x) / 6,
      y: previous.y + (point.y - beforePrevious.y) / 6,
    };
    const secondControl = {
      x: point.x - (next.x - previous.x) / 6,
      y: point.y - (next.y - previous.y) / 6,
    };
    return `${path} C ${firstControl.x} ${firstControl.y}, ${secondControl.x} ${secondControl.y}, ${point.x} ${point.y}`;
  }, "");
  const salesPath = smoothPath(chartPoints("invoiced"));
  const targetPath = smoothPath(chartPoints("target"));
  const collectedPath = smoothPath(chartPoints("collected"));

  return <div className="space-y-4">
    <div className="grid min-w-0 gap-2 2xl:grid-cols-[minmax(260px,0.78fr)_minmax(0,2fr)]">
      <div className="grid min-w-0 content-start gap-2">
        <section aria-labelledby="aos-client-card-title" className="relative flex min-h-[220px] flex-col rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
          <div className="flex absolute items-center top-3 right-3">
            <DashboardCardAction label="clients" page="clients" onNavigate={onNavigate} />
          </div>
          <h4 id="aos-client-card-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Clients</h4>
          {topClients.length ? <div className="mt-7 mb-6 min-w-0">
            {topClients.map((client) => <div key={client.id} className="min-w-0">
              <p className="truncate text-[2rem] leading-[38px] font-[200] tracking-wider text-white">{client.name}</p>
              <span className="truncate text-[14px] font-[500] tracking-wider text-white/65">Last Added</span>
            </div>)}
          </div> : <EmptyState title="No clients yet" detail="Clients you add will appear in this overview." />}
          <div className="mt-auto flex items-end justify-between pt-4">
            <p className="text-[47px] leading-none font-[600] text-white">{String(data.clients.length).padStart(2, "0")}</p>
            <span className="inline-flex rounded-full px-3 py-1 text-sm font-semibold tracking-wide bg-white/8 text-white/60">Total Clients</span>
          </div>
        </section>
        <section aria-labelledby="aos-projects-title" className="relative flex min-h-[220px] flex-col rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
          <div className="flex absolute items-center top-3 right-3">
            <DashboardCardAction label="projects" page="projects" onNavigate={onNavigate} />
          </div>
          <h4 id="aos-projects-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Projects</h4>
          {topProjects.length ? <div className="mt-7 mb-6 min-w-0">
            {topProjects.map((project) => <div key={project.id} className="min-w-0">
              <p className="truncate text-[25px] leading-[2rem] font-[300] tracking-wide text-white">{project.name}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="truncate text-[14px] font-[500] tracking-wider text-white/65">{data.clients.find((client) => client.id === project.clientId)?.name || "Client not set"}</span>
                <div className="flex items-center justify-end"><Tag tone={projectStatusTone(project.status)}>{project.status}</Tag></div>
              </div>
            </div>)}
          </div> : <EmptyState title="No projects yet" detail="Create a project to track its progress here." />}
          <div className="mt-auto flex items-end justify-between pt-4">
            <p className="text-[47px] leading-none font-[600] text-white">{String(data.projects.length).padStart(2, "0")}</p>
            <span className="inline-flex rounded-full px-3 py-1 text-sm font-semibold tracking-wide bg-white/8 text-white/60">Total Projects</span>
          </div>
        </section>
        <section aria-labelledby="aos-activity-title" className="rounded-[40px] bg-primary/6 backdrop-blur-[.55px] p-2">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-3 pt-3 sm:px-6 sm:pt-6">
            <h4 id="aos-activity-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Recent Invoices</h4>
            <div className="flex absolute items-center top-3 right-3">
              <DashboardCardAction label="invoices" page="invoices" onNavigate={onNavigate} />
            </div>
          </div>
          {recentInvoices.length ? <div className="mt-5 flex flex-col gap-2">
            {recentInvoices.map((invoice) => {
              const client = data.clients.find((item) => item.id === invoice.clientId)?.name || "Client not set";
              const milestoneIds = invoice.milestoneIds?.length ? invoice.milestoneIds : [invoice.milestoneId];
              const milestone = invoice.invoiceType === "proposal" ? `${milestoneIds.length} milestones · proposal invoice` : data.milestones.find((item) => item.id === invoice.milestoneId)?.name || "Milestone not set";
              return <article key={invoice.id} className="relative flex min-w-0 flex-col rounded-[36px] bg-white/.8 p-5 backdrop-blur-[.55px] sm:p-6">
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-[14px] font-[600] tracking-wide text-white/80">{projectName(invoice.projectId)}
                    <span className="truncate text-[14px] font-[600] text-white/70 tracking-wide">. {client}</span>
                  </p>
                  <p className="truncate text-[14px] font-[500] text-white/50 tracking-wider">{milestone}</p>
                </div>
                <div className="mt-auto flex min-w-0 items-end justify-between gap-3 pt-4">
                  <span className="truncate text-2xl leading-[1] font-semibold tracking-wide sm:text-[22px] text-white">{currency.format(Number(invoice.amount) || 0)}</span>
                  <span className="inline-flex rounded-full px-3 py-1 text-sm font-semibold tracking-wide bg-white/8 text-white/60">{invoice.number}</span>
                </div>
              </article>;
            })}
          </div> : <EmptyState title="No invoices yet" detail="Invoices and payment activity will appear here." />}
        </section>
      </div>
      <div className="grid min-w-0 content-start gap-2">
        <section aria-label="Proposal, invoice and available funds summary" className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
          {summaryCards.map((card) => <article key={card.title} className="relative flex min-h-[180px] min-w-0 flex-col rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">{card.title}</h4>
              <div className="flex absolute items-center top-3 right-3">
                <DashboardCardAction label={card.title.toLowerCase()} page={card.page} onNavigate={onNavigate} />
              </div>
            </div>
            <div className="mt-auto flex items-end justify-between gap-3 pt-6">
              <p className={`truncate text-2xl leading-[1] font-semibold tracking-tight sm:text-[clamp(1.5rem,2vw,2rem)] ${card.accent}`}>{card.value}</p>
              <Tag tone={card.tone}>{card.badge}</Tag>
            </div>
          </article>)}
        </section>
        <section aria-labelledby="aos-sales-title" className="min-w-0 rounded-[36px] bg-white/3 backdrop-blur-[.55px] p-5 sm:p-8">
          <div className="flex absolute items-center top-3 right-3">
            <DashboardCardAction label="account" page="account" onNavigate={onNavigate} />
          </div>
          <div>
            <h4 id="aos-sales-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Sales preview</h4>
          </div>
          <div className="mt-6 w-full">
            <svg role="img" aria-label="Monthly sales, approved proposal value, and collections for the past twelve months" viewBox="0 0 900 290" className="h-auto w-full overflow-visible">
              {[0, 1, 2, 3, 4].map((tick) => {
                const y = chart.bottom - (chartHeight * tick) / 4;
                return <g key={tick}>
                  <line x1={chart.left} x2={chart.right} y1={y} y2={y} stroke="rgb(255 255 255 / 10%)" strokeDasharray={tick === 0 ? undefined : "4 7"} />
                  <text x={chart.left - 12} y={y + 4} textAnchor="end" fill="rgb(255 255 255 / 45%)" fontSize="11">{compactCurrency.format(tickStep * tick)}</text>
                </g>;
              })}
              {months.map((month, index) => {
                const x = chart.left + (chartWidth * index) / Math.max(1, months.length - 1);
                return <text key={month.key} x={x} y={chart.bottom + 26} textAnchor="middle" fill="rgb(255 255 255 / 50%)" fontSize="11">{month.label}</text>;
              })}
              <path d={salesPath} fill="none" stroke="#bbff00" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d={targetPath} fill="none" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d={collectedPath} fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              {months.map((month, index) => {
                const x = chart.left + (chartWidth * index) / Math.max(1, months.length - 1);
                return <g key={`${month.key}-points`}>
                  <circle cx={x} cy={chart.bottom - (month.invoiced / chartMax) * chartHeight} r="3" fill="#bbff00"><title>{`${month.label}: Sales ${currency.format(month.invoiced)}`}</title></circle>
                  <circle cx={x} cy={chart.bottom - (month.target / chartMax) * chartHeight} r="3" fill="#fb7185"><title>{`${month.label}: Approved proposals ${currency.format(month.target)}`}</title></circle>
                  <circle cx={x} cy={chart.bottom - (month.collected / chartMax) * chartHeight} r="3" fill="#fbbf24"><title>{`${month.label}: Collections ${currency.format(month.collected)}`}</title></circle>
                </g>;
              })}
            </svg>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-white/55">Monthly invoicing, approved proposal value, and payments received.</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-white/60">
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-primary" />Sales</span>
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-red-400" />Approved proposals</span>
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-amber-400" />Collections</span>
            </div>
          </div>
          {!data.invoices.length && !data.proposals.length && <p className="mt-2 text-sm font-semibold text-white/45">Your sales chart will fill in as proposals are approved and invoices are recorded.</p>}
        </section>
        <section aria-labelledby="aos-account-title" className="rounded-[40px] bg-white/3 backdrop-blur-[.55px] p-2">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-3 pt-3 sm:px-6 sm:pt-6">
            <h4 id="aos-account-title" className="text-[15px] leading-[15px] uppercase font-[600] tracking-[.5px]">Account Snapshot</h4>
            <div className="flex absolute items-center top-3 right-3">
              <DashboardCardAction label="account" page="account" onNavigate={onNavigate} />
            </div>
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
            {metrics.map((metric) => <article key={metric.title} className="relative min-w-0 min-h-[160px] flex flex-col rounded-[36px] bg-white/.6 backdrop-blur-[.55px] p-5 sm:p-7">
              <div className="flex items-start justify-between gap-1">
                <h4 className="text-[14px] leading-[13px] uppercase font-[600] tracking-[.5px]">{metric.title}</h4>
                <div className="flex absolute items-center top-3 right-3">
                  <DashboardCardAction label={metric.title.toLowerCase()} page="account" onNavigate={onNavigate} />
                </div>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <p className={`truncate text-2xl leading-[1] font-semibold tracking-normal sm:text-[clamp(1.5rem,2vw,1.7rem)] ${metric.accent}`}>{metric.value}</p>
                <Tag tone={metric.tone}>{metric.note}</Tag>
              </div>
            </article>)}
          </div>
        </section>
      </div>
    </div>
  </div>;
}
