"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, X } from "lucide-react";
import { AOS_TABLE_BODY, AOS_TABLE_HEAD, AOS_TABLE_ROW, AOS_TABLE_WRAP, EmptyState, Tag } from "@/app/aos/components/AosUI";
import { TablePagination, useTablePagination } from "@/app/aos/components/shared/TablePagination";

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
  const pagination = useTablePagination(visibleRequests, query);

  return <>
    {loading ? <p className="py-10 text-center text-sm font-semibold text-white/55">Loading requests…</p>
        : error ? <div role="alert" className="rounded-2xl border border-red-400/20 bg-red-400/[.06] p-5 text-sm font-semibold text-red-200">{error}</div>
        : <>
          {readError && <div role="status" className="mb-4 rounded-2xl border border-orange-400/20 bg-orange-400/[.06] p-4 text-sm font-semibold text-orange-200">{readError}</div>}
          {visibleRequests.length ? <div className={AOS_TABLE_WRAP}><table className="w-full min-w-[1120px] text-left">
            <thead className={AOS_TABLE_HEAD}><tr><th className="px-4 py-3">Received</th><th className="px-4 py-3">Buyer</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Request</th><th className="px-4 py-3">Interested in</th><th className="w-[300px] px-4 py-3">Message</th><th className="w-28 px-4 py-3 text-center">Action</th></tr></thead>
            <tbody className={AOS_TABLE_BODY}>{pagination.pageRows.map((request) => <tr key={request.id} className={AOS_TABLE_ROW}>
              <td className="whitespace-nowrap px-4 py-4 text-white/55">{formatDate(request.created_at)}</td>
              <td className="px-4 py-4 font-semibold text-white">{request.name}</td>
              <td className="px-4 py-4"><a className="block text-white/75 hover:text-primary" href={`mailto:${request.email}`}>{request.email}</a><a className="mt-1 block text-sm text-white/50 hover:text-primary" href={`tel:${request.phone}`}>{request.phone}</a>{request.country && <span className="mt-1 block text-sm text-white/40">{request.country}</span>}</td>
              <td className="px-4 py-4"><Tag tone={request.request_type === "AI Services" ? "green" : request.request_type === "Question" ? "orange" : "lime"}>{request.request_type}</Tag></td>
              <td className="max-w-52 px-4 py-4 text-white/65">{request.services.length ? request.services.join(", ") : request.request_type === "AI Services" ? "Wanted AI powered service" : "—"}</td>
              <td className="w-[300px] max-w-[300px] px-4 py-4 text-white/75"><div className="w-[260px] truncate" title={request.message}>{request.message || "—"}</div></td>
              <td className="px-4 py-4 text-center"><button type="button" onClick={() => setSelectedRequest(request)} aria-label={`View full message from ${request.name}`} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-blue-400/10 ps-1 pe-4 text-sm font-semibold text-blue-300 transition-colors hover:bg-blue-400/20 hover:text-blue-200"><span className="grid size-8 place-items-center rounded-full bg-blue-400/15"><Eye size={16} /></span>View</button></td>
            </tr>)}</tbody>
          </table></div> : <EmptyState title={query.trim() ? "No matching requests" : "No requests yet"} detail={query.trim() ? "Try another search term." : "New website contact form messages will appear here and be emailed to hello@relvodev.com."} />}
          <TablePagination page={pagination.page} pageCount={pagination.pageCount} total={pagination.total} onPageChange={pagination.setPage} />
        </>}
    {selectedRequest && <div className="fixed inset-0 z-[110] grid place-items-center overflow-y-auto bg-primary/1 p-4 backdrop-blur-[30px]" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRequest(null); }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-25" style={{ backgroundImage: `linear-gradient(rgb(187 255 0 / 15%) 1px, transparent 1px), linear-gradient(90deg, rgb(187 255 0 / 15%) 1px, transparent 1px)`, backgroundSize: "3px 3px" }} />
      <section role="dialog" aria-modal="true" aria-labelledby="buyer-request-dialog-title" className="relative my-auto max-h-[92vh] w-full max-w-[700px] overflow-y-auto rounded-[26px] bg-black/45 p-5 backdrop-blur-[40px] sm:rounded-[42px] sm:p-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h4 id="buyer-request-dialog-title" className="text-[36px] font-[300]">Request Details</h4>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-white/55">{selectedRequest.name} · {formatDate(selectedRequest.created_at)}</p>
              <Tag tone={selectedRequest.request_type === "AI Services" ? "green" : selectedRequest.request_type === "Question" ? "orange" : "lime"}>{selectedRequest.request_type}</Tag>
            </div>
          </div>
          <button type="button" onClick={() => setSelectedRequest(null)} aria-label="Close request details" className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-red-400/20 text-red-400/70 hover:bg-red-400/30 hover:text-red-500"><X size={21} /></button>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="block min-w-0 text-sm font-semibold text-white/70"><span className="ms-4">Buyer</span><h4 className="w-full mt-2 min-h-11 rounded-full border border-white/10 bg-black/20 px-4 py-3 text-sm text-white">{selectedRequest.name}</h4></label>
          <label className="block min-w-0 text-sm font-semibold text-white/70"><span className="ms-4">Email</span><a href={`mailto:${selectedRequest.email}`} className="mt-2 flex min-h-11 w-full items-center break-all rounded-full border border-white/10 bg-black/20 px-4 py-3 text-sm font-medium text-white hover:text-primary">{selectedRequest.email}</a></label>
          <label className="block min-w-0 text-sm font-semibold text-white/70"><span className="ms-4">Phone</span><a href={`tel:${selectedRequest.phone}`} className="mt-2 flex min-h-11 w-full items-center rounded-full border border-white/10 bg-black/20 px-4 py-3 text-sm font-medium text-white hover:text-primary">{selectedRequest.phone || "—"}</a></label>
          {selectedRequest.country && <label className="block min-w-0 text-sm font-semibold text-white/70"><span className="ms-4">Country</span><div className="mt-2 min-h-11 rounded-full border border-white/10 bg-black/20 px-4 py-3 text-sm text-white">{selectedRequest.country}</div></label>}
          <label className="block min-w-0 text-sm font-semibold text-white/70"><span className="ms-4">Interested in</span><h4 className="mt-2 min-h-11 rounded-full border border-white/10 bg-black/20 px-4 py-3 text-sm text-white">{selectedRequest.services.join(", ") || "—"}</h4></label>
          <div className="sm:col-span-2"><p className="ms-4 text-sm font-semibold text-white/70">Full message</p><h4 className="mt-2 min-h-32 rounded-[24px] border border-white/10 bg-black/20 px-5 py-4"><h4 className="whitespace-pre-wrap tracking-wide break-words text-sm font-semibold leading-6 text-white/85">{selectedRequest.message || "No message provided."}</h4></h4></div>
        </div>
        <div className="mt-5 flex justify-end"><button type="button" onClick={() => setSelectedRequest(null)} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-red-400/10 ps-1 pe-6 text-base font-semibold text-red-300 transition-colors hover:bg-red-400/20 hover:text-red-200"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-red-400/15"><X size={17} /></span>Close</button></div>
      </section>
    </div>}
  </>;
}
