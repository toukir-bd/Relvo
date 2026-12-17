import { NextResponse, type NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import {
  AOS_SESSION_COOKIE,
  createAosSessionToken,
  isAosAuthConfigured,
  verifyAosLoginCredentials,
} from "@/app/aos/lib/auth";
import { readAosAuthState, writeAosAuthState } from "@/app/aos/lib/authStore";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isAosAuthConfigured()) {
    return NextResponse.json(
      { error: "AOS admin credentials are not configured." },
      { status: 503 },
    );
  }

  let body: { username?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (typeof body.username !== "string" || typeof body.password !== "string") {
    return NextResponse.json({ error: "The username or password is incorrect." }, { status: 401 });
  }

  let validCredentials = false;
  try { validCredentials = await verifyAosLoginCredentials(body.username, body.password); }
  catch { return NextResponse.json({ error: "Private authentication storage is unavailable." }, { status: 503 }); }
  if (!validCredentials) return NextResponse.json({ error: "The username or password is incorrect." }, { status: 401 });

  const createdAt = new Date();
  const session = { id: randomUUID(), createdAt: createdAt.toISOString(), expiresAt: new Date(createdAt.getTime() + 12 * 60 * 60 * 1000).toISOString(), userAgent: (request.headers.get("user-agent") || "Unknown browser").slice(0, 300) };
  try {
    const state = await readAosAuthState();
    const activeSessions = state.sessions.filter((item) => new Date(item.expiresAt).getTime() > createdAt.getTime() && item.id !== session.id);
    await writeAosAuthState({ ...state, sessions: [...activeSessions, session] });
  } catch {
    return NextResponse.json({ error: "Could not register the private workspace session." }, { status: 503 });
  }

  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(AOS_SESSION_COOKIE, createAosSessionToken(session.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/aos",
    maxAge: 60 * 60 * 12,
  });
  return response;
}
