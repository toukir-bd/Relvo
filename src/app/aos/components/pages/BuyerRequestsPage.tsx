"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, X } from "lucide-react";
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
  const [selectedRequest, setSelectedRequest] = useState<BuyerRequest | null>(null);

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
          {visibleRequests.length ? <div className={AOS_TABLE_WRAP}><table className="w-full min-w-[1120px] text-left">
            <thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Received</th><th className="px-4 py-3">Buyer</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Request</th><th className="px-4 py-3">Interested in</th><th className="w-[300px] px-4 py-3">Message</th><th className="w-28 px-4 py-3 text-center">Action</th></tr></thead>
            <tbody className={AOS_TABLE_BODY}>{visibleRequests.map((request) => <tr key={request.id} className={AOS_TABLE_ROW}>
              <td className="whitespace-nowrap px-4 py-4 text-white/55">{formatDate(request.created_at)}</td>
              <td className="px-4 py-4 font-semibold text-white">{request.name}</td>
              <td className="px-4 py-4"><a className="block text-white/75 hover:text-primary" href={`mailto:${request.email}`}>{request.email}</a><a className="mt-1 block text-sm text-white/50 hover:text-primary" href={`tel:${request.phone}`}>{request.phone}</a>{request.country && <span className="mt-1 block text-sm text-white/40">{request.country}</span>}</td>
              <td className="px-4 py-4"><Tag tone={request.request_type === "AI Services" ? "green" : request.request_type === "Question" ? "orange" : "lime"}>{request.request_type}</Tag></td>
              <td className="max-w-52 px-4 py-4 text-white/65">{request.services.length ? request.services.join(", ") : request.request_type === "AI Services" ? "Wanted AI powered service" : "—"}</td>
              <td className="w-[300px] max-w-[300px] px-4 py-4 text-white/75"><div className="w-[260px] truncate" title={request.message}>{request.message || "—"}</div></td>
              <td className="px-4 py-4 text-center"><button type="button" onClick={() => setSelectedRequest(request)} aria-label={`View full message from ${request.name}`} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-blue-400/10 ps-1 pe-4 text-sm font-semibold text-blue-300 transition-colors hover:bg-blue-400/20 hover:text-blue-200"><span className="grid size-8 place-items-center rounded-full bg-blue-400/15"><Eye size={16} /></span>View</button></td>
            </tr>)}</tbody>
          </table></div> : <EmptyState title={query.trim() ? "No matching requests" : "No requests yet"} detail={query.trim() ? "Try another search term." : "New website contact form messages will appear here and be emailed to hello@relvodev.com."} />}
        </>}
    {selectedRequest && <div className="fixed inset-0 z-[110] grid place-items-center overflow-y-auto bg-black/65 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRequest(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="buyer-request-dialog-title" className="my-auto flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[#08120e]/95 shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5 sm:px-8">
          <div className="min-w-0"><h2 id="buyer-request-dialog-title" className="text-2xl font-light text-white">{selectedRequest.name}</h2><p className="mt-1 break-all text-sm text-white/55">{selectedRequest.email}</p></div>
          <button type="button" onClick={() => setSelectedRequest(null)} aria-label="Close request details" className="grid size-10 shrink-0 place-items-center rounded-full bg-red-400/15 text-red-300 transition hover:bg-red-400/25"><X size={19} /></button>
        </header>
        <div className="overflow-y-auto px-6 py-5 sm:px-8">
          <div className="flex flex-wrap items-center gap-2"><Tag tone={selectedRequest.request_type === "AI Services" ? "green" : selectedRequest.request_type === "Question" ? "orange" : "lime"}>{selectedRequest.request_type}</Tag><span className="text-sm text-white/50">{formatDate(selectedRequest.created_at)}</span></div>
          {selectedRequest.services.length > 0 && <p className="mt-4 text-sm text-white/65"><span className="font-semibold text-white/80">Interested in:</span> {selectedRequest.services.join(", ")}</p>}
          <div className="mt-5 rounded-2xl border border-white/10 bg-white/[.03] p-5 sm:p-6"><p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/45">Full message</p><p className="whitespace-pre-wrap break-words text-base leading-7 text-white/85">{selectedRequest.message || "No message provided."}</p></div>
        </div>
      </section>
    </div>}
  </>;
}
