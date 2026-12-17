"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowDownToLine, ArrowUpRight, Check, KeyRound, Mail, Monitor, ShieldCheck, X } from "lucide-react";

type EmailSettings = { fromName: string; fromEmail: string; replyTo: string };
type EmailAttempt = { status: "accepted" | "failed"; at: string; recipient: string; providerId?: string };
type Session = { id: string; createdAt: string; expiresAt: string; userAgent: string; current: boolean };

const defaultEmailSettings: EmailSettings = { fromName: "Relvo Accounts", fromEmail: "hello@relvodev.com", replyTo: "hello@relvodev.com" };
const cardClass = "relative flex min-h-[220px] min-w-0 flex-col gap-4 rounded-[36px] bg-white/3 p-5 backdrop-blur-[.55px] sm:p-7";
const inputClass = "mt-2 h-11 min-w-0 w-full rounded-full border border-white/10 bg-black/20 px-4 text-sm font-semibold text-white outline-none focus:border-[#bbff00]/55 disabled:opacity-60";

export function SettingsPage({ onDownload, onImport }: { onDownload: () => void; onImport: (file?: File) => void }) {
  const [emailSettings, setEmailSettings] = useState<EmailSettings>(defaultEmailSettings);
  const [emailLocked, setEmailLocked] = useState(false);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false);
  const [lastAttempt, setLastAttempt] = useState<EmailAttempt | null>(null);
  const [testRecipient, setTestRecipient] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailLoading, setEmailLoading] = useState(true);
  const [securityLoading, setSecurityLoading] = useState(true);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [securityMessage, setSecurityMessage] = useState("");
  const [securityBusy, setSecurityBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [emailResponse, securityResponse] = await Promise.all([
        fetch("/aos/api/settings/email", { cache: "no-store" }),
        fetch("/aos/api/settings/security", { cache: "no-store" }),
      ]);
      const [emailResult, securityResult] = await Promise.all([
        emailResponse.json() as Promise<{ settings?: EmailSettings; settingsLocked?: boolean; apiKeyConfigured?: boolean; lastAttempt?: EmailAttempt | null; error?: string }>,
        securityResponse.json() as Promise<{ sessions?: Session[]; error?: string }>,
      ]);
      if (!active) return;
      if (emailResponse.ok) {
        setEmailSettings(emailResult.settings ?? defaultEmailSettings);
        setEmailLocked(Boolean(emailResult.settingsLocked));
        setApiKeyConfigured(Boolean(emailResult.apiKeyConfigured));
        setLastAttempt(emailResult.lastAttempt ?? null);
      } else setEmailMessage(emailResult.error ?? "Could not load email settings.");
      if (securityResponse.ok) setSessions(securityResult.sessions ?? []);
      else setSecurityMessage(securityResult.error ?? "Could not load active sessions.");
      setEmailLoading(false);
      setSecurityLoading(false);
    };
    void load().catch(() => {
      if (!active) return;
      setEmailMessage("Could not load email settings.");
      setSecurityMessage("Could not load active sessions.");
      setEmailLoading(false);
      setSecurityLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function saveEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailBusy(true);
    setEmailMessage("");
    try {
      const response = await fetch("/aos/api/settings/email", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(emailSettings) });
      const result = await response.json() as { settings?: EmailSettings; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save sender details.");
      setEmailSettings(result.settings ?? emailSettings);
      setEmailMessage("Sender details saved.");
    } catch (error) { setEmailMessage(error instanceof Error ? error.message : "Could not save sender details."); }
    finally { setEmailBusy(false); }
  }

  async function sendTestEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailBusy(true);
    setEmailMessage("");
    try {
      if (!emailLocked) {
        const saveResponse = await fetch("/aos/api/settings/email", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(emailSettings) });
        const saveResult = await saveResponse.json() as { settings?: EmailSettings; error?: string };
        if (!saveResponse.ok) throw new Error(saveResult.error ?? "Save the sender details before testing email.");
        setEmailSettings(saveResult.settings ?? emailSettings);
      }
      const response = await fetch("/aos/api/settings/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipient: testRecipient }) });
      const result = await response.json() as { accepted?: boolean; lastAttempt?: EmailAttempt; error?: string };
      if (result.lastAttempt) setLastAttempt(result.lastAttempt);
      if (!response.ok) throw new Error(result.error ?? "Test email could not be sent.");
      setEmailMessage("Resend accepted the test email request. Check the recipient inbox and spam folder.");
    } catch (error) { setEmailMessage(error instanceof Error ? error.message : "Test email could not be sent."); }
    finally { setEmailBusy(false); }
  }

  async function refreshSessions() {
    const response = await fetch("/aos/api/settings/security", { cache: "no-store" });
    const result = await response.json() as { sessions?: Session[]; error?: string };
    if (!response.ok) throw new Error(result.error ?? "Could not refresh sessions.");
    setSessions(result.sessions ?? []);
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSecurityBusy(true);
    setSecurityMessage("");
    if (newPassword !== confirmPassword) { setSecurityMessage("The new passwords do not match."); setSecurityBusy(false); return; }
    try {
      const response = await fetch("/aos/api/settings/security", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword, newPassword }) });
      const result = await response.json() as { changed?: boolean; currentSessionKept?: boolean; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not change the password.");
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      if (!result.currentSessionKept) {
        await fetch("/aos/api/auth/logout", { method: "POST" });
        window.location.reload();
        return;
      }
      await refreshSessions();
      setSecurityMessage("Password changed. Other active sessions were revoked.");
    } catch (error) { setSecurityMessage(error instanceof Error ? error.message : "Could not change the password."); }
    finally { setSecurityBusy(false); }
  }

  async function revokeSession(session: Session) {
    if (!window.confirm(session.current ? "Sign out this browser?" : "Revoke this active session?")) return;
    setSecurityBusy(true);
    setSecurityMessage("");
    try {
      const response = await fetch("/aos/api/settings/security", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: session.id }) });
      const result = await response.json() as { currentRevoked?: boolean; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not revoke that session.");
      if (result.currentRevoked) {
        await fetch("/aos/api/auth/logout", { method: "POST" });
        window.location.reload();
        return;
      }
      await refreshSessions();
      setSecurityMessage("Session revoked.");
    } catch (error) { setSecurityMessage(error instanceof Error ? error.message : "Could not revoke that session."); }
    finally { setSecurityBusy(false); }
  }

  return <section aria-label="Workspace settings" className="grid gap-2 grid-cols-1 sm:grid-cols-4 2xl:grid-cols-6">
    <article className={`${cardClass} col-span-1 sm:col-span-2`}>
      <div className="w-full border-b border-white/10 pb-2">
        <h4 className="flex items-center text-[26px] leading-[28px] font-[300] tracking-[.5px] pr-14">Account Security</h4>
        <p className="mt-1 text-[16px] font-[500] text-white/50 tracking-wide">Change your password and review signed-in browsers.</p>
      </div>
      <form onSubmit={changePassword} className="grid gap-3 md:grid-cols-1">
        <label className="block min-w-0 text-sm font-semibold text-white/75">
          <span className="ms-4">Current password</span>
          <input required autoComplete="current-password" type="password" value={currentPassword} disabled={securityBusy} onChange={(event) => setCurrentPassword(event.target.value)} className={inputClass}/>
        </label>
        <label className="block min-w-0 text-sm font-semibold text-white/75">
          <span className="ms-4">New password</span>
          <input required minLength={12} autoComplete="new-password" type="password" value={newPassword} disabled={securityBusy} onChange={(event) => setNewPassword(event.target.value)} className={inputClass}/>
        </label>
        <label className="block min-w-0 text-sm font-semibold text-white/75">
          <span className="ms-4">Confirm new password</span>
          <input required minLength={12} autoComplete="new-password" type="password" value={confirmPassword} disabled={securityBusy} onChange={(event) => setConfirmPassword(event.target.value)} className={inputClass}/>
        </label>
        <div className="flex items-center justify-end">
          <button disabled={securityBusy} className="aos-button-text group inline-flex w-fit cursor-pointer items-center rounded-full bg-orange-400/10 ps-1 text-orange-200 hover:bg-orange-400/20 disabled:cursor-not-allowed disabled:opacity-50 md:col-span-3">
            <span className="grid size-10 place-items-center rounded-full bg-orange-400/15">
              <KeyRound size={17} />
            </span>
            Change password
          </button>
        </div>
      </form>
    </article>
    <article className={`${cardClass} col-span-1 sm:col-span-2`}>
      <div className="w-full border-b border-white/10 pb-2">
        <h4 className="flex items-center text-[26px] leading-[28px] font-[300] tracking-[.5px] pr-14">Email Delivery</h4>
        <p className="mt-1 text-[16px] font-[500] text-white/50 tracking-wide">AOS invoices, proposals, and receipts through Resend.</p>
      </div>
      {emailLoading ? <p className="text-sm text-white/55">Loading email configuration…</p> : <>
        <form onSubmit={saveEmail} className="grid gap-3">
          <label className="block min-w-0 text-sm font-semibold text-white/75">
            <span className="ms-4">Sender name</span>
            <input required maxLength={80} value={emailSettings.fromName} disabled={emailLocked || emailBusy} onChange={(event) => setEmailSettings((current) => ({ ...current, fromName: event.target.value }))} className={inputClass} />
          </label>
          <label className="block min-w-0 text-sm font-semibold text-white/75">
            <span className="ms-4">Sender email</span>
            <input required type="email" maxLength={254} value={emailSettings.fromEmail} disabled={emailLocked || emailBusy} onChange={(event) => setEmailSettings((current) => ({ ...current, fromEmail: event.target.value }))} className={inputClass} />
          </label>
          <label className="block min-w-0 text-sm font-semibold text-white/75">
            <span className="ms-4">Reply-to email</span>
            <input required type="email" maxLength={254} value={emailSettings.replyTo} disabled={emailLocked || emailBusy} onChange={(event) => setEmailSettings((current) => ({ ...current, replyTo: event.target.value }))} className={inputClass} />
          </label>
          <span className={`flex items-center gap-2 text-[14px] font-[600] tracking-wide ms-4 ${apiKeyConfigured ? "text-green-400" : "text-amber-200"}`}>
            <span className={`size-2 rounded-full ${apiKeyConfigured ? "bg-green-400" : "bg-amber-300"}`} />
            {apiKeyConfigured ? "Resend API key configured" : "Resend API key missing"}
          </span>
          {emailLocked ? <p className="text-sm leading-relaxed text-white/45">Sender details are controlled by deployment environment variables.</p> :
            <div className="flex items-center justify-end">
              <button disabled={emailBusy} className="aos-button-text group inline-flex w-fit cursor-pointer items-center rounded-full bg-emerald-400/10 ps-1 text-emerald-200 hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-50">
                <span className="grid size-10 place-items-center rounded-full bg-emerald-400/15">
                  <Check size={17} />
                </span>
                Save Sender Details
              </button>
            </div>}
        </form>
      </>}
    </article>
    <article className={`${cardClass} col-span-1 sm:col-span-2`}>
      <div className="w-full border-b border-white/10 pb-2">
        <h4 className="flex items-center text-[26px] leading-[28px] font-[300] tracking-[.5px] pr-14">Test Email</h4>
        <p className="mt-1 text-[16px] font-[500] text-white/50 tracking-wide">Check Email Request by Send A Test Email</p>
      </div>
      <form onSubmit={sendTestEmail} className="grid gap-2">
        <label className="block min-w-0 text-sm font-semibold text-white/75">
          <span className="ms-4">Send a test email to</span>
          <input required type="email" value={testRecipient} disabled={emailBusy || !apiKeyConfigured} onChange={(event) => setTestRecipient(event.target.value)} placeholder="you@example.com" className={inputClass} />
        </label>
        <div className="flex items-center justify-end">
          <button disabled={emailBusy || !apiKeyConfigured} className="aos-button-text group inline-flex w-fit cursor-pointer items-center rounded-full bg-blue-400/10 ps-1 text-blue-200 hover:bg-blue-400/20 disabled:cursor-not-allowed disabled:opacity-50">
            <span className="grid size-10 place-items-center rounded-full bg-blue-400/15">
              <Mail size={17} />
            </span>
            {emailBusy ? "Sending…" : "Send Test Email"}
          </button>
        </div>
      </form>
      {lastAttempt && <div className="rounded-2xl bg-black/15 p-3 text-sm tracking-wide text-white/60">
        <p className={lastAttempt.status === "accepted" ? "font-semibold text-emerald-200" : "font-semibold text-red-300"}>
          Latest Email Request: {lastAttempt.status === "accepted" ? "Accepted by Resend" : "Failed"}
        </p>
        <p className="mt-1 font-[600]">
          {lastAttempt.recipient} · {new Date(lastAttempt.at).toLocaleString()}
        </p>
        <p className="mt-1 text-white/40 font-[500]">Provider acceptance does not guarantee inbox delivery.</p>
      </div>}
      {emailMessage && <p role="status" className="text-sm font-semibold text-white/70">{emailMessage}</p>}
    </article>
    <article className={`${cardClass} col-span-1 sm:col-span-2 lg:col-span-3`}>
      <div className="w-full border-b border-white/10 pb-2 mb-5">
        <h4 className="flex items-center text-[26px] leading-[28px] font-[300] tracking-[.5px] pr-14">Active Sessions</h4>
        <p className="mt-1 text-[16px] font-[500] text-white/50 tracking-wide">Changing your password revokes other sessions.</p>
      </div>
      {securityLoading ? <p className="text-sm text-white/50">Loading sessions…</p> : sessions.length ?
      <ul className="grid gap-2 md:grid-cols-1">{sessions.map((session) =>
        <li key={session.id} className="flex min-w-0 items-center gap-3 rounded-full bg-white/[.025] p-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-white/65">
            <Monitor size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white tracking-wide">{session.current ? "This Browser" : session.userAgent}</p>
            <p className="text-sm font-[600] text-white/45 tracking-wide">Signed in {new Date(session.createdAt).toLocaleString()}{session.current ? " · Current" : ""}</p>
          </div>
          <button type="button" disabled={securityBusy} onClick={() => void revokeSession(session)} aria-label={`Revoke ${session.current ? "this" : "other"} session`} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-red-400/20 text-red-400 hover:bg-red-400/30 disabled:opacity-40">{session.current ? <X size={16} /> : <ShieldCheck size={16} />}</button>
        </li>)}
      </ul> : <p className="text-sm text-white/50">No tracked sessions found. Sign in again to register this browser.</p>}
      {securityMessage && <p role="status" className="mt-3 text-sm font-semibold text-white/70">{securityMessage}</p>}
    </article>
    <article className={`${cardClass} col-span-1 sm:col-span-2 lg:col-span-3`}>
      <div className="w-full border-b border-white/10 pb-2">
        <h4 className="flex items-center text-[26px] leading-[28px] font-[300] tracking-[.5px] pr-14">Data &amp; Account</h4>
        <p className="mt-1 text-[16px] font-[500] text-white/50 tracking-wide">Manage your workspace backups.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={onDownload} className="aos-button-text group inline-flex cursor-pointer items-center rounded-full bg-green-400/15 ps-1 text-green-300 transition hover:bg-green-400/20 hover:text-green-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-green-400/20 text-green-300"><ArrowDownToLine size={19} /></span>Download backup</button>
        <label className="aos-button-text group inline-flex cursor-pointer items-center rounded-full bg-blue-400/15 ps-1 text-blue-300 transition hover:bg-blue-400/20 hover:text-blue-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-400/20 text-blue-300"><ArrowUpRight size={19} /></span>Import backup<input type="file" accept="application/json,.json" className="sr-only" onChange={(event) => { onImport(event.target.files?.[0]); event.target.value = ""; }} /></label>
      </div>
    </article>
  </section>;
}
