"use client";

import { useEffect, useMemo, useState } from "react";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, EmptyState, Tag } from "@/app/aos/components/AosUI";

type BuyerRequest = {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  request_type: "Project Inquiry" | "AI Services" | "Question";
  services: string[];
  message: string;
  created_at: string;
  read_at: string | null;
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function BuyerRequestsPage({ query = "", onRequestsRead }: { query?: string; onRequestsRead: () => void }) {
  const [requests, setRequests] = useState<BuyerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/aos/api/buyer-requests", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { requests?: BuyerRequest[]; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not load requests.");
        if (!active) return;
        const loadedRequests = result.requests ?? [];
        setRequests(loadedRequests);
        if (loadedRequests.some((request) => !request.read_at)) {
          const readResponse = await fetch("/aos/api/buyer-requests", { method: "PATCH" });
          if (readResponse.ok) {
            const readAt = new Date().toISOString();
            setRequests((current) => current.map((request) => ({ ...request, read_at: request.read_at ?? readAt })));
            onRequestsRead();
          } else {
            const readResult = await readResponse.json() as { error?: string };
            setReadError(readResult.error ?? "Could not mark requests as read.");
          }
        }
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load requests."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [onRequestsRead]);

  const visibleRequests = useMemo(() => {
    const key = query.trim().toLowerCase();
    return key ? requests.filter((item) => [item.name, item.email, item.phone, item.request_type, item.services.join(" "), item.message].some((value) => value.toLowerCase().includes(key))) : requests;
  }, [query, requests]);

  return <>
    {loading ? <p className="py-10 text-center text-sm font-semibold text-white/55">Loading requests…</p>
        : error ? <div role="alert" className="rounded-2xl border border-red-400/20 bg-red-400/[.06] p-5 text-sm font-semibold text-red-200">{error}</div>
        : <>
          {readError && <div role="status" className="mb-4 rounded-2xl border border-orange-400/20 bg-orange-400/[.06] p-4 text-sm font-semibold text-orange-200">{readError}</div>}
          {visibleRequests.length ? <div className={AOS_TABLE_WRAP}><table className="w-full min-w-[980px] text-left">
            <thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Received</th><th className="px-4 py-3">Buyer</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Request</th><th className="px-4 py-3">Interested in</th><th className="px-4 py-3">Message</th></tr></thead>
            <tbody className={AOS_TABLE_BODY}>{visibleRequests.map((request) => <tr key={request.id} className={AOS_TABLE_ROW}>
              <td className="whitespace-nowrap px-4 py-4 text-white/55">{formatDate(request.created_at)}</td>
              <td className="px-4 py-4 font-semibold text-white">{request.name}</td>
              <td className="px-4 py-4"><a className="block text-white/75 hover:text-primary" href={`mailto:${request.email}`}>{request.email}</a><a className="mt-1 block text-sm text-white/50 hover:text-primary" href={`tel:${request.phone}`}>{request.phone}</a>{request.country && <span className="mt-1 block text-sm text-white/40">{request.country}</span>}</td>
              <td className="px-4 py-4"><Tag tone={request.request_type === "AI Services" ? "green" : request.request_type === "Question" ? "orange" : "lime"}>{request.request_type}</Tag></td>
              <td className="max-w-52 px-4 py-4 text-white/65">{request.services.length ? request.services.join(", ") : request.request_type === "AI Services" ? "Wanted AI powered service" : "—"}</td>
              <td className="max-w-[28rem] whitespace-pre-wrap px-4 py-4 text-white/75">{request.message}</td>
            </tr>)}</tbody>
          </table></div> : <EmptyState title={query.trim() ? "No matching requests" : "No requests yet"} detail={query.trim() ? "Try another search term." : "New website contact form messages will appear here and be emailed to hello@relvodev.com."} />}
        </>}
  </>;
}
