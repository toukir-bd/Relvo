export type EditorKind = "clients" | "projects" | "project-cases" | "proposals" | "invoices" | "expenses";
export type EditorState = { kind: EditorKind; id?: string; prefill?: Record<string, string> } | null;

export const singular: Record<EditorKind, string> = {
  clients: "Client",
  projects: "Project",
  "project-cases": "Project case",
  proposals: "Proposal",
  invoices: "Invoice",
  expenses: "Expense",
};
