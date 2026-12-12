import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { AOS_SESSION_COOKIE, verifyAosSessionToken } from "@/app/aos/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  if (!verifyAosSessionToken(request.cookies.get(AOS_SESSION_COOKIE)?.value)) return json({ error: "Unauthorized." }, 401);

  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json({ error: "Hosted database is not configured." }, 503);

  try {
    const response = await fetch(`${url}/rest/v1/aos_buyer_requests?select=id,name,email,phone,country,request_type,services,message,created_at&order=created_at.desc&limit=1000`, {
      headers: { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) },
      cache: "no-store",
    });
    if (!response.ok) {
      console.error("Could not load AOS buyer requests:", response.status, await response.text());
      return json({ error: "Could not load buyer requests. Check that the Supabase buyer-request table has been created." }, 502);
    }
    return json({ requests: await response.json() });
  } catch {
    return json({ error: "Could not connect to the hosted database." }, 502);
  }
}
