"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { emptyAosData, type AosData } from "@/app/aos/lib/types";
import { loadWorkspaceData, saveWorkspaceData } from "@/app/aos/lib/workspace";

export function useAosSession() {
  const [configured, setConfigured] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [dataReady, setDataReady] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [data, setData] = useState<AosData>(emptyAosData);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    fetch("/aos/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((result: { configured?: boolean; authenticated?: boolean }) => {
        if (!active) return;
        setConfigured(Boolean(result.configured));
        if (result.authenticated) {
          setAuthenticated(true);
          void loadWorkspaceData()
            .then((savedData) => { if (active) { setData(savedData); setDataReady(true); setStorageError(""); } })
            .catch((error: unknown) => { if (active) setStorageError(error instanceof Error ? error.message : "Could not open hosted storage."); });
        } else setAuthenticated(false);
      })
      .catch(() => { if (active) setConfigured(false); })
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authenticated || !dataReady) return;
    const snapshot = data;
    const timer = window.setTimeout(() => {
      saveQueue.current = saveQueue.current.catch(() => undefined).then(async () => {
        await saveWorkspaceData(snapshot);
        setStorageError("");
      }).catch((error: unknown) => {
        setStorageError(error instanceof Error ? error.message : "Could not save the hosted workspace.");
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [authenticated, dataReady, data]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const response = await fetch("/aos/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Sign in failed.");
      setAuthenticated(true);
      setPassword("");
      try {
        const savedData = await loadWorkspaceData();
        setData(savedData);
        setDataReady(true);
        setStorageError("");
      } catch (error) {
        setStorageError(error instanceof Error ? error.message : "Could not open hosted storage.");
      }
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Sign in failed.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function signOut() {
    await fetch("/aos/api/auth/logout", { method: "POST" });
    setAuthenticated(false);
    setDataReady(false);
    setStorageError("");
    setData(emptyAosData());
  }

  async function retryConnection() {
    setStorageError("");
    try {
      const savedData = await loadWorkspaceData();
      setData(savedData);
      setDataReady(true);
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : "Could not open hosted storage.");
    }
  }

  return {
    configured, authenticated, checkingSession, dataReady, username, setUsername,
    password, setPassword, loginError, loginBusy, storageError, setStorageError,
    data, setData, signIn, signOut, retryConnection,
  };
}
