import { NextResponse, type NextRequest } from "next/server";
import { AOS_SESSION_COOKIE, sessionIdFromToken } from "@/app/aos/lib/auth";
import { readAosAuthState, writeAosAuthState } from "@/app/aos/lib/authStore";

export async function POST(request: NextRequest) {
  const sessionId = sessionIdFromToken(request.cookies.get(AOS_SESSION_COOKIE)?.value);
  if (sessionId) {
    try {
      const state = await readAosAuthState();
      await writeAosAuthState({ ...state, sessions: state.sessions.filter((session) => session.id !== sessionId) });
    } catch {
      // Clearing the browser cookie still ends this browser's session if private storage is unavailable.
    }
  }
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(AOS_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/aos",
    maxAge: 0,
  });
  return response;
}
