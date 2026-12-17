import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { AOS_SESSION_COOKIE, isAosSessionActive } from "@/app/aos/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  if (!await isAosSessionActive(request.cookies.get(AOS_SESSION_COOKIE)?.value)) return json({ error: "Unauthorized." }, 401);

  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: "Hosted database is not configured." }, 503);

  try {
    const headers = { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) };
    if (request.nextUrl.searchParams.get("count") === "unread") {
      const countResponse = await fetch(`${url}/rest/v1/aos_buyer_requests?select=id&read_at=is.null`, {
        headers: { ...headers, Prefer: "count=exact", Range: "0-0" }, cache: "no-store",
      });
      if (countResponse.ok) {
        const total = Number(countResponse.headers.get("content-range")?.split("/").at(-1) ?? 0);
        return json({ count: Number.isFinite(total) ? total : 0 });
      }
      const countError = await countResponse.text();
      if (!/read_at/i.test(countError) || !/column|schema cache|does not exist|could not find/i.test(countError)) {
        console.error("Could not count unread AOS requests:", countResponse.status, countError);
        return json({ error: "Could not count unread requests." }, 502);
      }
      // On an older table without read tracking, treat every saved request as unchecked.
      const legacyCount = await fetch(`${url}/rest/v1/aos_buyer_requests?select=id`, { headers: { ...headers, Prefer: "count=exact", Range: "0-0" }, cache: "no-store" });
      if (!legacyCount.ok) return json({ error: "Could not count requests." }, 502);
      const total = Number(legacyCount.headers.get("content-range")?.split("/").at(-1) ?? 0);
      return json({ count: Number.isFinite(total) ? total : 0, readTrackingUnavailable: true });
    }
    const baseQuery = "select=id,name,email,phone,request_type,services,message,created_at&order=created_at.desc&limit=1000";
    const response = await fetch(`${url}/rest/v1/aos_buyer_requests?select=id,name,email,phone,country,request_type,services,message,created_at,read_at&order=created_at.desc&limit=1000`, { headers, cache: "no-store" });
    if (response.ok) return json({ requests: await response.json() });

    const errorText = await response.text();
    // Existing projects may have the table from the earlier setup script but not
    // the later country column. Keep those requests visible until the migration runs.
    if (/country|read_at/i.test(errorText) && /column|schema cache|does not exist|could not find/i.test(errorText)) {
      const legacyResponse = await fetch(`${url}/rest/v1/aos_buyer_requests?${baseQuery}`, { headers, cache: "no-store" });
      if (legacyResponse.ok) {
        const requests = await legacyResponse.json() as Record<string, unknown>[];
        return json({ requests: requests.map((request) => ({ ...request, country: "", read_at: null })) });
      }
    }

    console.error("Could not load AOS buyer requests:", response.status, errorText);
    const tableMissing = /aos_buyer_requests|buyer.request/i.test(errorText) && /does not exist|could not find|schema cache|relation/i.test(errorText);
    return json({ error: tableMissing
      ? "The requests table is missing from this Supabase project. Run the updated supabase/aos_buyer_requests.sql script in this project’s SQL Editor."
      : "Could not load requests. Check the Supabase database connection and table permissions." }, 502);
  } catch {
    return json({ error: "Could not connect to the hosted database." }, 502);
  }
}

export async function PATCH(request: NextRequest) {
  if (!await isAosSessionActive(request.cookies.get(AOS_SESSION_COOKIE)?.value)) return json({ error: "Unauthorized." }, 401);
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: "Hosted database is not configured." }, 503);

  try {
    const response = await fetch(`${url}/rest/v1/aos_buyer_requests?read_at=is.null`, {
      method: "PATCH",
      headers: {
        apikey: key,
        ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ read_at: new Date().toISOString() }),
      cache: "no-store",
    });
    if (!response.ok) {
      const error = await response.text();
      console.error("Could not mark AOS requests as read:", response.status, error);
      return json({ error: /read_at/i.test(error)
        ? "Run the updated supabase/aos_buyer_requests.sql script to enable read tracking."
        : "Could not mark requests as read." }, 502);
    }
    return json({ markedRead: true });
  } catch {
    return json({ error: "Could not connect to the hosted database." }, 502);
  }
}
