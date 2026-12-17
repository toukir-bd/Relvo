import { NextResponse, type NextRequest } from "next/server";
import { AOS_SESSION_COOKIE, isAosSessionActive } from "@/app/aos/lib/auth";
import { publicEmailSettings, readAosAuthState, writeAosAuthState } from "@/app/aos/lib/authStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet" } });
}

async function authorized(request: NextRequest) {
  return isAosSessionActive(request.cookies.get(AOS_SESSION_COOKIE)?.value);
}

function validEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

export async function GET(request: NextRequest) {
  if (!await authorized(request)) return json({ error: "Unauthorized." }, 401);
  try {
    const state = await readAosAuthState();
    return json({ provider: "Resend", apiKeyConfigured: Boolean(process.env.RESEND_API_KEY), settings: publicEmailSettings(state), settingsLocked: Boolean(process.env.AOS_EMAIL_FROM_NAME || process.env.AOS_EMAIL_FROM_EMAIL || process.env.AOS_EMAIL_REPLY_TO), lastAttempt: state.lastEmailAttempt });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not load email settings." }, 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!await authorized(request)) return json({ error: "Unauthorized." }, 401);
  if (process.env.AOS_EMAIL_FROM_NAME || process.env.AOS_EMAIL_FROM_EMAIL || process.env.AOS_EMAIL_REPLY_TO) return json({ error: "Email sender details are managed by the deployment environment." }, 409);
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return json({ error: "Invalid request." }, 400); }
  const fromName = typeof body.fromName === "string" ? body.fromName.trim().replace(/[\r\n<>]/g, "").slice(0, 80) : "";
  const fromEmail = typeof body.fromEmail === "string" ? body.fromEmail.trim() : "";
  const replyTo = typeof body.replyTo === "string" ? body.replyTo.trim() : "";
  if (!fromName || !validEmail(fromEmail) || !validEmail(replyTo)) return json({ error: "Enter a sender name and valid sender and reply-to email addresses." }, 400);
  try {
    const state = await readAosAuthState();
    const settings = { fromName, fromEmail, replyTo };
    await writeAosAuthState({ ...state, emailSettings: settings });
    return json({ saved: true, settings });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not save email settings." }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!await authorized(request)) return json({ error: "Unauthorized." }, 401);
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return json({ error: "Add RESEND_API_KEY to the deployment environment before testing email." }, 503);
  let body: { recipient?: unknown };
  try { body = await request.json(); }
  catch { return json({ error: "Invalid request." }, 400); }
  const recipient = typeof body.recipient === "string" ? body.recipient.trim() : "";
  if (!validEmail(recipient)) return json({ error: "Enter a valid test recipient email." }, 400);
  try {
    const state = await readAosAuthState();
    const settings = publicEmailSettings(state);
    const fromName = settings.fromName.replace(/[\r\n<>\"]/g, "").slice(0, 80);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `${fromName} <${settings.fromEmail}>`, to: [recipient], reply_to: settings.replyTo, subject: "Relvo AOS email delivery test", text: "This is a test email from Relvo AOS. If you received it, the sender configuration can send email through Resend." }),
      cache: "no-store",
    });
    if (!response.ok) {
      const detail = await response.text();
      const attempt = { status: "failed" as const, at: new Date().toISOString(), recipient };
      await writeAosAuthState({ ...state, lastEmailAttempt: attempt });
      console.error("Resend rejected AOS test email:", response.status, detail);
      return json({ error: "Resend rejected the test email. Check the verified sender domain and API key.", lastAttempt: attempt }, 502);
    }
    const result = await response.json() as { id?: string };
    const attempt = { status: "accepted" as const, at: new Date().toISOString(), recipient, ...(result.id ? { providerId: result.id } : {}) };
    await writeAosAuthState({ ...state, lastEmailAttempt: attempt });
    return json({ accepted: true, lastAttempt: attempt });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Email test failed." }, 502);
  }
}
