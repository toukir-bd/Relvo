import "server-only";
import { caseStudies, type CaseStudy } from "@/data/cases";

export async function getProjectCases(): Promise<CaseStudy[]> {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return caseStudies;

  try {
    const response = await fetch(`${url}/rest/v1/aos_workspace_data?select=data&id=eq.owner&limit=1`, {
      headers: { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) },
      cache: "no-store",
    });
    if (!response.ok) return caseStudies;
    const rows = await response.json() as { data?: { cases?: unknown } }[];
    const cases = rows[0]?.data?.cases;
    if (!Array.isArray(cases)) return caseStudies;
    return cases.filter((item): item is CaseStudy => Boolean(item) && typeof item === "object" && ["slug", "title", "description", "badge", "image"].every((field) => typeof (item as Record<string, unknown>)[field] === "string"));
  } catch {
    return caseStudies;
  }
}
