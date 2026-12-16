import { emptyAosData, normalizeAosData, type AosData, type Invoice, type InvoiceServiceLine, type Milestone, type Project, type WorkflowPage } from "@/app/aos/lib/types";

const STORAGE_KEY = "relvo-aos-workspace-v1";

export function readSavedData(): AosData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeAosData(JSON.parse(saved) as Record<string, unknown>) : emptyAosData();
  } catch {
    return emptyAosData();
  }
}

export async function saveWorkspaceData(data: AosData) {
  const response = await fetch("/aos/api/data", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }),
  });
  const result = await response.json() as { error?: string };
  if (!response.ok) throw new Error(result.error ?? "Could not save the hosted workspace.");
}

export async function loadWorkspaceData(): Promise<AosData> {
  const response = await fetch("/aos/api/data", { cache: "no-store" });
  const result = await response.json() as { initialized?: boolean; data?: Record<string, unknown> | null; error?: string };
  if (!response.ok) throw new Error(result.error ?? "Could not open the hosted workspace.");

  if (result.initialized && result.data) {
    localStorage.removeItem(STORAGE_KEY);
    return normalizeAosData(result.data);
  }

  const localData = readSavedData();
  const hasLocalRecords = Object.values(localData).some((records) => records.length > 0);
  if (hasLocalRecords) {
    try {
      await saveWorkspaceData(localData);
    } catch {
      throw new Error("Could not move this PC’s workspace data to secure storage.");
    }
  }
  localStorage.removeItem(STORAGE_KEY);
  return localData;
}

export function makeId() {
  return crypto.randomUUID();
}

export function recordBase(existing?: { id: string; createdAt: string }) {
  return existing ?? { id: makeId(), createdAt: new Date().toISOString() };
}

export function total(rows: { amount: string }[]) {
  return rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
}

export function feedbackTone(message: string): "warning" | "error" | "success" | "danger" | "info" {
  if (/could not|failed|unable|error|cannot/i.test(message)) return "error";
  if (/deleted|removed/i.test(message)) return "danger";
  if (/linked records|add an email address|before sending|adjust the allocation/i.test(message)) return "warning";
  if (/saved|approved|emailed|sent to|recorded|imported|updated/i.test(message)) return "success";
  return "info";
}

export const feedbackToneClasses = {
  warning: "bg-orange-400/10 text-orange-300",
  error: "bg-red-400/10 text-red-300",
  success: "bg-emerald-400/10 text-emerald-300",
  danger: "bg-red-400/10 text-red-300",
  info: "bg-sky-400/10 text-sky-300",
} satisfies Record<ReturnType<typeof feedbackTone>, string>;

export function parseInvoiceServiceBreakdown(value: string | undefined): InvoiceServiceLine[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((line): line is InvoiceServiceLine => Boolean(line) && typeof line === "object" && typeof line.category === "string" && typeof line.amount === "string");
  } catch {
    return [];
  }
}

export function upsert<T extends { id: string }>(rows: T[], item: T): T[] {
  return rows.some((row) => row.id === item.id) ? rows.map((row) => row.id === item.id ? item : row) : [item, ...rows];
}

export function syncProjectPaymentStatus(projects: Project[], milestones: Milestone[], invoices: Invoice[], ...projectIds: (string | undefined)[]): Project[] {
  const affected = new Set(projectIds.filter(Boolean));
  return projects.map((project) => {
    if (!affected.has(project.id)) return project;
    const children = milestones.filter((milestone) => milestone.projectId === project.id);
    const fullyPaid = children.length > 0 && children.every((milestone) => invoices.some((invoice) => (invoice.milestoneId === milestone.id || invoice.milestoneIds?.includes(milestone.id)) && invoice.status === "Paid"));
    if (fullyPaid) return { ...project, status: "Done" };
    return project.status === "Done" ? { ...project, status: "In Progress" } : project;
  });
}

export function canCreate(page: WorkflowPage, data: AosData) {
  if (page === "projects") return data.clients.length > 0;
  if (page === "proposals") return data.milestones.length > 0;
  return page === "clients";
}
