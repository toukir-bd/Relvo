import { caseStudies } from "@/data/cases";

export type RecordBase = { id: string; createdAt: string };

export type Client = RecordBase & {
  name: string;
  contact: string;
  email: string;
  phone: string;
  country: string;
  notes: string;
};

export type ProjectStatus = "Planning" | "In Progress" | "On Hold" | "Done";
export type Project = RecordBase & {
  name: string;
  clientId: string;
  service: string;
  status: ProjectStatus;
  startDate: string;
  dueDate: string;
};

export type DeliveryStatus = "Planned" | "In Progress" | "Done";
export type Milestone = RecordBase & {
  name: string;
  projectId: string;
  amount: string;
  dueDate: string;
  deliveryStatus: DeliveryStatus;
};

export type ProposalStatus = "Draft" | "Sent" | "Approved" | "Declined";
export type Proposal = RecordBase & {
  title: string;
  clientId: string;
  version: number;
  projectId: string;
  /** @deprecated Kept for reading older workspace records. */
  milestoneId: string;
  milestoneIds: string[];
  milestoneAmounts: Record<string, string>;
  amount: string;
  scope: string;
  terms: string;
  validUntil: string;
  dueDate: string;
  status: ProposalStatus;
};

export type InvoiceStatus = "Draft" | "Sent" | "Paid";
export type InvoiceServiceLine = { category: string; amount: string };
export type Invoice = RecordBase & {
  number: string;
  proposalId: string;
  projectId: string;
  milestoneId: string;
  /** All milestones covered by this invoice; milestoneId remains for older records. */
  milestoneIds?: string[];
  invoiceType?: "milestone" | "proposal";
  clientId: string;
  amount: string;
  serviceBreakdown: InvoiceServiceLine[];
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  paidDate: string;
  invoiceSentAt: string;
  receiptSentAt: string;
};

export type Expense = RecordBase & {
  name: string;
  category: string;
  amount: string;
  date: string;
  notes: string;
};

export type ProjectCase = { slug: string; title: string; description: string; badge: string; image: string };

export type AosData = {
  clients: Client[];
  projects: Project[];
  milestones: Milestone[];
  proposals: Proposal[];
  invoices: Invoice[];
  expenses: Expense[];
  cases: ProjectCase[];
};

export type WorkflowPage = "dashboard" | "buyer-requests" | "clients" | "projects" | "project-cases" | "proposals" | "invoices" | "account" | "statements" | "settings";

function projectStatus(value: unknown): ProjectStatus {
  const normalized = String(value ?? "Planning").trim().toLowerCase();
  if (normalized === "in progress") return "In Progress";
  if (normalized === "on hold") return "On Hold";
  if (normalized === "done" || normalized === "complete" || normalized === "completed") return "Done";
  return "Planning";
}

function deliveryStatus(value: unknown): DeliveryStatus {
  const normalized = String(value ?? "Planned").trim().toLowerCase();
  if (normalized === "in progress") return "In Progress";
  if (normalized === "done" || normalized === "complete" || normalized === "completed") return "Done";
  return "Planned";
}

function proposalStatus(value: unknown): ProposalStatus {
  const normalized = String(value ?? "Draft").trim().toLowerCase();
  if (normalized === "sent") return "Sent";
  if (normalized === "approved" || normalized === "accepted") return "Approved";
  if (normalized === "declined" || normalized === "rejected") return "Declined";
  return "Draft";
}

function invoiceStatus(value: unknown): InvoiceStatus {
  const normalized = String(value ?? "Draft").trim().toLowerCase();
  if (normalized === "paid") return "Paid";
  if (normalized === "sent" || normalized === "partially paid" || normalized === "overdue") return "Sent";
  return "Draft";
}

export const WORKFLOW_PAGES: { id: WorkflowPage; label: string; description: string }[] = [
  { id: "dashboard", label: "Dashboard", description: "A clear overview of clients, projects, proposals, invoices, and sales." },
  { id: "buyer-requests", label: "Requests", description: "Messages and project inquiries submitted through the website." },
  { id: "clients", label: "Clients", description: "Start with the people and companies you work with." },
  { id: "projects", label: "Projects", description: "Create and organize projects for each client." },
  { id: "project-cases", label: "Project Cases", description: "Manage the case studies shown on your public website." },
  { id: "proposals", label: "Proposals", description: "Write, revise, download, and send proposal with milestones." },
  { id: "invoices", label: "Invoices", description: "Create one proposal invoice with every milestone or invoice milestones individually." },
  { id: "account", label: "Account", description: "Review cash flow, costs, and account backups." },
  { id: "statements", label: "Statements", description: "Review and export invoice and expense activity by date range." },
  { id: "settings", label: "Settings", description: "Manage workspace backups and account data." },
];

export const emptyAosData = (): AosData => ({ clients: [], projects: [], milestones: [], proposals: [], invoices: [], expenses: [], cases: caseStudies.map((item) => ({ ...item })) });

function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function base(item: Record<string, unknown>, index: number): RecordBase {
  return {
    id: typeof item.id === "string" ? item.id : `migrated-${index}-${crypto.randomUUID()}`,
    createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString(),
  };
}

export function normalizeAosData(input?: Partial<AosData> | Record<string, unknown>): AosData {
  const raw = (input ?? {}) as Record<string, unknown>;
  const clients = list<Record<string, unknown>>(raw.clients).map((item, index) => ({
    ...base(item, index), name: String(item.name ?? item.company ?? ""), contact: String(item.contact ?? ""),
    email: String(item.email ?? ""), phone: String(item.phone ?? ""), country: String(item.country ?? ""), notes: String(item.notes ?? ""),
  }));
  const projects = list<Record<string, unknown>>(raw.projects).map((item, index) => ({
    ...base(item, index), name: String(item.name ?? ""),
    clientId: String(item.clientId ?? clients.find((client) => client.name === item.client)?.id ?? ""),
    service: String(item.service ?? ""), status: projectStatus(item.status),
    startDate: String(item.startDate ?? ""), dueDate: String(item.dueDate ?? ""),
  }));
  const milestones = list<Record<string, unknown>>(raw.milestones).map((item, index) => ({
    ...base(item, index), name: String(item.name ?? ""),
    projectId: String(item.projectId ?? projects.find((project) => project.name === item.project)?.id ?? ""),
    amount: String(item.amount ?? "0"), dueDate: String(item.dueDate ?? ""),
    deliveryStatus: deliveryStatus(item.deliveryStatus ?? item.status),
  }));
  const proposals = list<Record<string, unknown>>(raw.proposals).map((item, index) => {
    const projectId = String(item.projectId ?? projects.find((project) => project.name === item.project)?.id ?? "");
    return {
      ...base(item, index), title: String(item.title ?? item.name ?? ""),
      clientId: String(item.clientId ?? projects.find((project) => project.id === projectId)?.clientId ?? clients[0]?.id ?? ""),
      version: Math.max(1, Number(item.version) || 1), projectId,
      milestoneId: String(item.milestoneId ?? milestones.find((milestone) => milestone.projectId === projectId && milestone.name === item.milestone)?.id ?? ""),
      milestoneIds: Array.isArray(item.milestoneIds)
        ? item.milestoneIds.filter((id): id is string => typeof id === "string")
        : milestones.filter((milestone) => milestone.projectId === projectId).map((milestone) => milestone.id),
      milestoneAmounts: item.milestoneAmounts && typeof item.milestoneAmounts === "object" && !Array.isArray(item.milestoneAmounts)
        ? Object.fromEntries(Object.entries(item.milestoneAmounts as Record<string, unknown>).map(([id, amount]) => [id, String(amount ?? "0")]))
        : Object.fromEntries(milestones.filter((milestone) => milestone.projectId === projectId).map((milestone) => [milestone.id, milestone.id === String(item.milestoneId ?? "") ? String(item.amount ?? milestone.amount) : milestone.amount])),
      amount: String(item.amount ?? item.value ?? "0"), scope: String(item.scope ?? item.description ?? ""),
      terms: String(item.terms ?? ""), validUntil: String(item.validUntil ?? ""), dueDate: String(item.dueDate ?? ""),
      status: proposalStatus(item.status),
    };
  });
  const invoices = list<Record<string, unknown>>(raw.invoices).map((item, index) => {
    const clientId = String(item.clientId ?? clients.find((client) => client.name === item.client)?.id ?? "");
    return {
      ...base(item, index), number: String(item.number ?? item.name ?? `INV-${index + 1}`),
      proposalId: String(item.proposalId ?? proposals.find((proposal) => proposal.title === item.proposal)?.id ?? ""),
      projectId: String(item.projectId ?? projects.find((project) => project.name === item.project)?.id ?? ""),
      milestoneId: String(item.milestoneId ?? milestones.find((milestone) => milestone.name === item.milestone)?.id ?? ""),
      milestoneIds: Array.isArray(item.milestoneIds)
        ? item.milestoneIds.filter((id): id is string => typeof id === "string")
        : [String(item.milestoneId ?? milestones.find((milestone) => milestone.name === item.milestone)?.id ?? "")].filter(Boolean),
      invoiceType: item.invoiceType === "proposal" ? "proposal" as const : "milestone" as const,
      clientId, amount: String(item.amount ?? "0"), issueDate: String(item.issueDate ?? ""), dueDate: String(item.dueDate ?? ""),
      serviceBreakdown: Array.isArray(item.serviceBreakdown)
        ? item.serviceBreakdown.filter((line): line is Record<string, unknown> => Boolean(line) && typeof line === "object").map((line) => ({ category: String(line.category ?? ""), amount: String(line.amount ?? "0") }))
        : [],
      status: invoiceStatus(item.status),
      paidDate: String(item.paidDate ?? ""), invoiceSentAt: String(item.invoiceSentAt ?? ""), receiptSentAt: String(item.receiptSentAt ?? ""),
    };
  });
  const expenses = list<Record<string, unknown>>(raw.expenses).map((item, index) => ({
    ...base(item, index), name: String(item.name ?? ""), category: String(item.category ?? ""),
    amount: String(item.amount ?? "0"), date: String(item.date ?? ""), notes: String(item.notes ?? ""),
  }));
  const syncedProjects = projects.map((project) => {
    const projectMilestones = milestones.filter((milestone) => milestone.projectId === project.id);
    const fullyPaid = projectMilestones.length > 0 && projectMilestones.every((milestone) => invoices.some((invoice) => (invoice.milestoneId === milestone.id || invoice.milestoneIds?.includes(milestone.id)) && invoice.status === "Paid"));
    const proposalApproved = proposals.some((proposal) => proposal.projectId === project.id && proposal.status === "Approved");
    const status: ProjectStatus = fullyPaid ? "Done" : proposalApproved || project.status === "Done" ? "In Progress" : project.status;
    return { ...project, status };
  });
  const cases = list<Record<string, unknown>>(raw.cases ?? caseStudies).filter((item) => item && typeof item === "object").map((item) => ({
    slug: String(item.slug ?? ""), title: String(item.title ?? ""), description: String(item.description ?? ""), badge: String(item.badge ?? item.type ?? ""), image: String(item.image ?? ""),
  }));
  return { clients, projects: syncedProjects, milestones, proposals, invoices, expenses, cases };
}
