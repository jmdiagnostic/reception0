import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import Layout, { PageHeader } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { MessageCircle, Star, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

const API = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/$/, "") + "/api";

const client = axios.create({ baseURL: API, withCredentials: true });

function fetchProspects() {
  return client.get("/reviews/prospects").then((r) => r.data);
}

function markThanked(visitId) {
  return client.post(`/reviews/${visitId}/thanked`).then((r) => r.data);
}

function relTime(iso) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const m = Math.floor(secs / 60);
  if (m < 60) return `${m} min${m === 1 ? "" : "s"} ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export default function ReviewProspects() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["review-prospects"],
    queryFn: fetchProspects,
    refetchOnWindowFocus: false,
  });

  const rows = data || [];

  const sendThankYou = async (row) => {
    setBusy(row.visit_id);
    try {
      // Open the WhatsApp link in a new tab first (browsers block popups from
      // async handlers, so we must do this before awaiting the API call).
      const waWin = row.wa_link ? window.open(row.wa_link, "_blank", "noopener,noreferrer") : null;
      await markThanked(row.visit_id);
      toast.success(`Thank-you WA sent to ${row.patient_name}`);
      qc.invalidateQueries({ queryKey: ["review-prospects"] });
      if (!waWin) toast.info("Popup blocked — thank-you WA link ready in the row");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed to mark thanked");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Layout>
      <PageHeader
        title="Review Prospects"
        subtitle="Patients who tapped the Google Review QR on their bill — send a personalised thank-you with 5% cash discount"
        testId="review-prospects-header"
      />
      <div className="p-8" data-testid="review-prospects-page">
        {isLoading ? (
          <div className="text-slate-500">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="card-clinical p-10 text-center" data-testid="review-prospects-empty">
            <Star className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <div className="text-sm font-semibold text-slate-700">No review prospects yet</div>
            <div className="text-xs text-slate-500 mt-1">
              Patients appear here after they tap the Google Review QR on their bill.
            </div>
          </div>
        ) : (
          <div className="card-clinical" data-testid="review-prospects-list">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500" />
                {rows.length} pending thank-you
              </div>
              <div className="text-xs text-slate-500">Sorted by most recent click</div>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 bg-slate-50/60 border-b border-slate-100">
                  <th className="px-5 py-2 font-semibold">Patient</th>
                  <th className="px-3 py-2 font-semibold">Mobile</th>
                  <th className="px-3 py-2 font-semibold">Doctor</th>
                  <th className="px-3 py-2 font-semibold">Clicked</th>
                  <th className="px-3 py-2 font-semibold text-center">Clicks</th>
                  <th className="px-5 py-2 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.visit_id} className="border-b border-slate-100 last:border-0" data-testid={`review-row-${r.visit_id}`}>
                    <td className="px-5 py-3">
                      <Link to={`/visits/${r.visit_id}`} className="font-medium text-slate-800 hover:text-sky-700">
                        {r.patient_name}
                      </Link>
                      <div className="text-[11px] text-slate-400">{r.patient_id}</div>
                    </td>
                    <td className="px-3 py-3 text-slate-600 tabular-nums">{r.mobile || "—"}</td>
                    <td className="px-3 py-3 text-slate-600">{r.doctor_name || "—"}</td>
                    <td className="px-3 py-3 text-slate-500 whitespace-nowrap">{relTime(r.clicked_at)}</td>
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center justify-center min-w-[26px] h-6 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold px-2">
                        {r.click_count}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => sendThankYou(r)}
                        disabled={!r.wa_link || busy === r.visit_id}
                        data-testid={`review-thank-${r.visit_id}`}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                      >
                        {busy === r.visit_id ? (
                          <><CheckCircle2 className="w-4 h-4 mr-1.5" /> Sending…</>
                        ) : (
                          <><MessageCircle className="w-4 h-4 mr-1.5" /> Send Thank-you (5% off)</>
                        )}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-5 text-xs text-slate-500 leading-relaxed" data-testid="review-legend">
          <div className="font-semibold text-slate-700 mb-1">How this list is built:</div>
          <ul className="list-disc pl-4 space-y-0.5">
            <li>Every bill PDF's Google Review QR code links to a tracked redirect endpoint.</li>
            <li>When the patient scans the QR, the redirect logs the click (with visit_id) then sends the browser onward to Google Reviews.</li>
            <li>Clicked-but-not-thanked patients appear here — one click sends a Marathi-tinged thank-you WhatsApp with a 5% cash discount coupon for their next visit and marks them as thanked so they don't get followed up twice.</li>
          </ul>
        </div>
      </div>
    </Layout>
  );
}
