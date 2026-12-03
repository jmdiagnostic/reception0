/**
 * Public patient portal — no auth. Accessed via a magic-link token embedded
 * in the WhatsApp bill message the patient receives.
 *
 * Renders bill summary, payment status, downloadable PDFs, and any signed
 * reports (USG / X-Ray / ECG). Mobile-first — this is a WhatsApp landing page.
 */
import React from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import Logo from "@/components/Logo";
import { FileText, CheckCircle2, AlertCircle, Download, Phone, MapPin } from "lucide-react";

const API = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/$/, "") + "/api";

function inr(n) {
  return `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

function fetchPortal(token) {
  return axios.get(`${API}/portal/${token}`).then((r) => r.data);
}

function Row({ k, v, className = "" }) {
  return (
    <div className={`flex items-center justify-between py-1.5 text-sm ${className}`}>
      <div className="text-slate-500">{k}</div>
      <div className="text-slate-800 font-medium tabular-nums text-right">{v}</div>
    </div>
  );
}

function ReportBlock({ label, body }) {
  if (!body || !String(body).trim()) return null;
  return (
    <section className="rounded-lg bg-white border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
        <FileText className="w-4 h-4 text-sky-700" />
        <div className="text-sm font-bold text-slate-800">{label}</div>
      </div>
      <pre className="px-4 py-3 text-xs sm:text-sm text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
        {body}
      </pre>
    </section>
  );
}

export default function Portal() {
  const { token } = useParams();
  const { data: v, isLoading, isError, error } = useQuery({
    queryKey: ["portal", token],
    queryFn: () => fetchPortal(token),
    retry: false,
    enabled: !!token,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-6" data-testid="portal-loading">
        <div className="text-slate-500 text-sm">Loading your bill…</div>
      </div>
    );
  }

  if (isError) {
    const status = error?.response?.status;
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-6" data-testid="portal-error">
        <div className="max-w-md w-full rounded-lg bg-white border border-slate-200 shadow-sm p-6 text-center">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <div className="text-lg font-bold text-slate-800">Link expired or invalid</div>
          <div className="text-sm text-slate-500 mt-2">
            {status === 404
              ? "This bill link is no longer available. Please contact the reception."
              : "Something went wrong. Please try again in a moment."}
          </div>
          <div className="mt-4 text-xs text-slate-400">
            J M Diagnostic and Diabetes Centre · <a href="tel:7998874488" className="text-sky-700 hover:underline">7998874488</a>
          </div>
        </div>
      </div>
    );
  }

  const paid = Number(v.gpay || 0) + Number(v.cash_given || 0);
  const outstanding = Number(v.cash_balance || 0);
  const fullyPaid = outstanding <= 0.5;

  return (
    <div className="min-h-screen bg-slate-50" data-testid="portal-page">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-3">
          <Logo size={38} />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-slate-900">J M Diagnostic and Diabetes Centre</div>
            <div className="text-[11px] text-slate-500">Pune · Under One Roof Healthcare Setup</div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-5 space-y-4">
        {/* Greeting */}
        <div className="rounded-lg bg-white border border-slate-200 shadow-sm p-5" data-testid="portal-greeting">
          <div className="text-xs uppercase tracking-wide text-slate-500 font-semibold">Bill for</div>
          <div className="text-xl font-bold text-slate-900">{v.patient_name}</div>
          <div className="text-xs text-slate-500 mt-1">
            {v.patient_id} · {v.date} {v.time ? `· ${v.time}` : ""}
            {v.doctor_name ? <> · Dr {v.doctor_name}</> : null}
          </div>
        </div>

        {/* Payment status callout */}
        <div
          className={`rounded-lg border shadow-sm p-4 flex items-center gap-3 ${
            fullyPaid
              ? "bg-emerald-50 border-emerald-200"
              : "bg-amber-50 border-amber-200"
          }`}
          data-testid="portal-payment-status"
        >
          {fullyPaid ? (
            <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-8 h-8 text-amber-600 shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <div className={`text-xs uppercase tracking-wide font-semibold ${fullyPaid ? "text-emerald-700" : "text-amber-700"}`}>
              {fullyPaid ? "Fully Paid" : "Balance Due"}
            </div>
            <div className={`text-2xl font-bold ${fullyPaid ? "text-emerald-800" : "text-amber-800"} tabular-nums`}>
              {fullyPaid ? inr(paid) : inr(outstanding)}
            </div>
            {!fullyPaid ? (
              <div className="text-xs text-amber-700 mt-0.5">
                {inr(paid)} paid of {inr(v.payable)} — please clear the balance at your next visit.
              </div>
            ) : null}
          </div>
        </div>

        {/* Tests + amounts */}
        <section className="rounded-lg bg-white border border-slate-200 shadow-sm overflow-hidden" data-testid="portal-bill">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
            <div className="text-sm font-bold text-slate-800">Tests / Services</div>
          </div>
          <ul className="divide-y divide-slate-100">
            {v.tests.map((t, i) => (
              <li key={i} className="px-4 py-2.5 flex items-center justify-between">
                <div className="text-sm text-slate-700 truncate pr-4">{t.name}</div>
                <div className="text-sm text-slate-800 tabular-nums font-medium whitespace-nowrap">{inr(t.price)}</div>
              </li>
            ))}
          </ul>
          <div className="px-4 py-3 bg-slate-50/50 border-t border-slate-100">
            <Row k="Subtotal" v={inr(v.test_total)} />
            {Number(v.discount || 0) > 0 ? <Row k="Discount" v={`- ${inr(v.discount)}`} className="text-slate-500" /> : null}
            <Row k="Payable" v={inr(v.payable)} className="font-semibold" />
            <div className="border-t border-slate-200 my-2" />
            {Number(v.gpay || 0) > 0 ? <Row k="Paid — GPay" v={inr(v.gpay)} /> : null}
            {Number(v.cash_given || 0) > 0 ? <Row k="Paid — Cash" v={inr(v.cash_given)} /> : null}
            <Row
              k={fullyPaid ? "Balance" : "Outstanding"}
              v={inr(outstanding)}
              className={fullyPaid ? "text-emerald-700 font-bold" : "text-amber-700 font-bold"}
            />
          </div>
        </section>

        {/* Downloads */}
        <div className="flex flex-col sm:flex-row gap-2" data-testid="portal-downloads">
          <a
            href={`${API}/portal/${token}/bill.pdf`}
            target="_blank"
            rel="noreferrer"
            data-testid="portal-download-bill"
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 transition-colors"
          >
            <Download className="w-4 h-4" /> Download Bill (PDF)
          </a>
          {v.ecg_findings && String(v.ecg_findings).trim() ? (
            <a
              href={`${API}/portal/${token}/ecg.pdf`}
              target="_blank"
              rel="noreferrer"
              data-testid="portal-download-ecg"
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              <Download className="w-4 h-4" /> ECG Report (PDF)
            </a>
          ) : null}
        </div>

        {/* Reports */}
        <ReportBlock label="USG Report" body={v.usg_report} />
        <ReportBlock label="X-Ray Report" body={v.xray_report} />
        <ReportBlock label="ECG Findings" body={v.ecg_findings} />
        {v.advice ? (
          <section className="rounded-lg bg-sky-50 border border-sky-100 p-4" data-testid="portal-advice">
            <div className="text-xs uppercase tracking-wide font-semibold text-sky-800 mb-1">Doctor's Advice</div>
            <div className="text-sm text-sky-900 whitespace-pre-wrap">{v.advice}</div>
          </section>
        ) : null}

        {/* Footer */}
        <footer className="pt-4 pb-8 text-center text-xs text-slate-500 space-y-2" data-testid="portal-footer">
          <div className="flex items-center justify-center gap-4 text-slate-600">
            <a href="tel:7998874488" className="inline-flex items-center gap-1 hover:text-sky-700">
              <Phone className="w-3.5 h-3.5" /> 7998874488
            </a>
            <span className="text-slate-300">·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" /> J M Road, Shivajinagar, Pune 411005
            </span>
          </div>
          <div className="text-slate-400">This is a computer-generated bill. Thank you for choosing J M Diagnostic.</div>
        </footer>
      </main>
    </div>
  );
}
