export type EditorKind = "clients" | "projects" | "proposals" | "invoices" | "expenses";
export type EditorState = { kind: EditorKind; id?: string; prefill?: Record<string, string> } | null;

export const singular: Record<EditorKind, string> = {
  clients: "Client",
  projects: "Project",
  proposals: "Proposal",
  invoices: "Invoice",
  expenses: "Expense",
};
