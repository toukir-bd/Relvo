import "server-only";

export type AosSessionRecord = { id: string; createdAt: string; expiresAt: string; userAgent: string };
export type AosEmailSettings = { fromName: string; fromEmail: string; replyTo: string };
export type EmailAttempt = { status: "accepted" | "failed"; at: string; recipient: string; providerId?: string };
export type AosAuthState = {
  passwordHash: string;
  passwordChangedAt: string;
  emailSettings: AosEmailSettings;
  sessions: AosSessionRecord[];
  lastEmailAttempt: EmailAttempt | null;
};

export const defaultAosEmailSettings: AosEmailSettings = { fromName: "Relvo Accounts", fromEmail: "hello@relvodev.com", replyTo: "hello@relvodev.com" };
const emptyState = (): AosAuthState => ({ passwordHash: "", passwordChangedAt: "", emailSettings: defaultAosEmailSettings, sessions: [], lastEmailAttempt: null });

function databaseConfig() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

function headers(key: string) {
  return { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}), "Content-Type": "application/json" };
}

export async function readAosAuthState(): Promise<AosAuthState> {
  const config = databaseConfig();
  if (!config) throw new Error("Hosted database is not configured.");
  const response = await fetch(`${config.url}/rest/v1/aos_workspace_data?select=data&id=eq.auth&limit=1`, { headers: headers(config.key), cache: "no-store" });
  if (!response.ok) throw new Error("Could not load private security settings.");
  const rows = await response.json() as { data?: unknown }[];
  const data = rows[0]?.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return emptyState();
  const raw = data as Record<string, unknown>;
  const email = raw.emailSettings && typeof raw.emailSettings === "object" ? raw.emailSettings as Record<string, unknown> : {};
  const attempt = raw.lastEmailAttempt && typeof raw.lastEmailAttempt === "object" ? raw.lastEmailAttempt as Record<string, unknown> : null;
  return {
    passwordHash: typeof raw.passwordHash === "string" ? raw.passwordHash : "",
    passwordChangedAt: typeof raw.passwordChangedAt === "string" ? raw.passwordChangedAt : "",
    emailSettings: {
      fromName: typeof email.fromName === "string" ? email.fromName : defaultAosEmailSettings.fromName,
      fromEmail: typeof email.fromEmail === "string" ? email.fromEmail : defaultAosEmailSettings.fromEmail,
      replyTo: typeof email.replyTo === "string" ? email.replyTo : defaultAosEmailSettings.replyTo,
    },
    sessions: Array.isArray(raw.sessions) ? raw.sessions.filter((item): item is AosSessionRecord => Boolean(item) && typeof item === "object" && typeof (item as AosSessionRecord).id === "string" && typeof (item as AosSessionRecord).createdAt === "string" && typeof (item as AosSessionRecord).expiresAt === "string" && typeof (item as AosSessionRecord).userAgent === "string") : [],
    lastEmailAttempt: attempt && (attempt.status === "accepted" || attempt.status === "failed") && typeof attempt.at === "string" && typeof attempt.recipient === "string" ? { status: attempt.status, at: attempt.at, recipient: attempt.recipient, ...(typeof attempt.providerId === "string" ? { providerId: attempt.providerId } : {}) } : null,
  };
}

export async function writeAosAuthState(state: AosAuthState) {
  const config = databaseConfig();
  if (!config) throw new Error("Hosted database is not configured.");
  const response = await fetch(`${config.url}/rest/v1/aos_workspace_data?on_conflict=id`, {
    method: "POST",
    headers: { ...headers(config.key), Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id: "auth", data: state, updated_at: new Date().toISOString() }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Could not save private security settings.");
}

export function configuredEmailSettings() {
  return process.env.AOS_EMAIL_FROM_NAME || process.env.AOS_EMAIL_FROM_EMAIL || process.env.AOS_EMAIL_REPLY_TO
    ? {
        fromName: process.env.AOS_EMAIL_FROM_NAME || defaultAosEmailSettings.fromName,
        fromEmail: process.env.AOS_EMAIL_FROM_EMAIL || defaultAosEmailSettings.fromEmail,
        replyTo: process.env.AOS_EMAIL_REPLY_TO || defaultAosEmailSettings.replyTo,
      }
    : null;
}

export function publicEmailSettings(state: AosAuthState) {
  return configuredEmailSettings() ?? state.emailSettings;
}
