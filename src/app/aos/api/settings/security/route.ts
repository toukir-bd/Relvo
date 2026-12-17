import { NextResponse, type NextRequest } from "next/server";
import { AOS_SESSION_COOKIE, hashAosPassword, isAosSessionActive, sessionIdFromToken, verifyAosLoginCredentials } from "@/app/aos/lib/auth";
import { readAosAuthState, writeAosAuthState } from "@/app/aos/lib/authStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet" } });
}

async function authorized(request: NextRequest) {
  return isAosSessionActive(request.cookies.get(AOS_SESSION_COOKIE)?.value);
}

export async function GET(request: NextRequest) {
  if (!await authorized(request)) return json({ error: "Unauthorized." }, 401);
  try {
    const state = await readAosAuthState();
    const now = Date.now();
    const currentSessionId = sessionIdFromToken(request.cookies.get(AOS_SESSION_COOKIE)?.value);
    const sessions = state.sessions.filter((session) => new Date(session.expiresAt).getTime() > now).map((session) => ({ ...session, current: session.id === currentSessionId }));
    return json({ username: process.env.AOS_ADMIN_USERNAME ?? "", sessions, passwordChangedAt: state.passwordChangedAt });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not load security settings." }, 503);
  }
}

export async function POST(request: NextRequest) {
  if (!await authorized(request)) return json({ error: "Unauthorized." }, 401);
  let body: { currentPassword?: unknown; newPassword?: unknown };
  try { body = await request.json(); }
  catch { return json({ error: "Invalid request." }, 400); }
  if (typeof body.currentPassword !== "string" || typeof body.newPassword !== "string") return json({ error: "Enter your current and new password." }, 400);
  if (body.newPassword.length < 12 || body.newPassword.length > 256) return json({ error: "Use a new password with at least 12 characters." }, 400);
  if (body.currentPassword === body.newPassword) return json({ error: "Choose a new password different from the current one." }, 400);

  try {
    const username = process.env.AOS_ADMIN_USERNAME ?? "";
    if (!await verifyAosLoginCredentials(username, body.currentPassword)) return json({ error: "The current password is incorrect." }, 401);
    const state = await readAosAuthState();
    const currentSessionId = sessionIdFromToken(request.cookies.get(AOS_SESSION_COOKIE)?.value);
    const sessions = currentSessionId ? state.sessions.filter((session) => session.id === currentSessionId && new Date(session.expiresAt).getTime() > Date.now()) : [];
    const passwordChangedAt = new Date().toISOString();
    await writeAosAuthState({ ...state, passwordHash: hashAosPassword(body.newPassword), passwordChangedAt, sessions });
    return json({ changed: true, currentSessionKept: sessions.length > 0 });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not change the password." }, 503);
  }
}

export async function DELETE(request: NextRequest) {
  if (!await authorized(request)) return json({ error: "Unauthorized." }, 401);
  let body: { sessionId?: unknown };
  try { body = await request.json(); }
  catch { return json({ error: "Invalid request." }, 400); }
  if (typeof body.sessionId !== "string") return json({ error: "Select a session to revoke." }, 400);
  try {
    const state = await readAosAuthState();
    if (!state.sessions.some((session) => session.id === body.sessionId)) return json({ error: "That session is no longer active." }, 404);
    const currentRevoked = body.sessionId === sessionIdFromToken(request.cookies.get(AOS_SESSION_COOKIE)?.value);
    await writeAosAuthState({ ...state, sessions: state.sessions.filter((session) => session.id !== body.sessionId) });
    const response = json({ revoked: true, currentRevoked });
    if (currentRevoked) response.cookies.set(AOS_SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/aos", maxAge: 0 });
    return response;
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not revoke the session." }, 503);
  }
}
