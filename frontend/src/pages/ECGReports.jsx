import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ecgReports, ecgPdfUrl, visitWhatsApp, markSent } from "@/lib/api";
import Layout, { PageHeader, StatusPill } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { FileText, Download, MessageCircle, CheckCircle2, Search } from "lucide-react";
import { toast } from "sonner";

function toMonthStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function ECGReports() {
  const [month, setMonth] = useState(toMonthStr(new Date()));
  const [q, setQ] = useState("");
  const [onlyWithFindings, setOnlyWithFindings] = useState(true);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["ecg-reports", month, q, onlyWithFindings],
    queryFn: () => ecgReports({ month, q: q || undefined, only_with_findings: onlyWithFindings }),
  });

  const rows = data?.rows || [];

  const sendToDoctor = async (v) => {
    if (!v.ecg_findings) { toast.error("No ECG findings typed for this visit"); return; }
    if (!v.doctor_mobile) { toast.error("No doctor mobile on file"); return; }
    try {
      const links = await visitWhatsApp(v.id);
      if (!links.doctor_ecg) { toast.error("WhatsApp link unavailable"); return; }
      window.open(links.doctor_ecg, "_blank", "noopener,noreferrer");
      await markSent(v.id, "doctor_ecg");
      toast.success(`Sent ECG report of ${v.patient_name} to Dr ${v.doctor_name}`);
      refetch();
    } catch (e) {
      toast.error("Failed to open WhatsApp");
    }
  };

  return (
    <Layout>
      <PageHeader
        title="ECG Reports"
        subtitle="Every visit with an ECG test — download PDF or WhatsApp findings to the referring doctor"
        testId="ecg-header"
        right={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input data-testid="ecg-search" className="pl-9 w-52" placeholder="Patient / doctor…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Input type="month" data-testid="ecg-month" className="w-40" value={month} onChange={(e) => setMonth(e.target.value)} />
          </div>
        }
      />
      <div className="p-8 space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="card-clinical p-4">
            <div className="metric-label">Total ECGs (month)</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{data?.count ?? "…"}</div>
          </div>
          <div className="card-clinical p-4">
            <div className="metric-label">With Findings Typed</div>
            <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{data?.with_findings ?? "…"}</div>
          </div>
          <div className="card-clinical p-4 flex items-center justify-between">
            <div>
              <div className="metric-label">Filter</div>
              <div className="text-sm text-slate-700 mt-1">Only show with findings typed</div>
            </div>
            <Switch data-testid="ecg-toggle-findings" checked={onlyWithFindings} onCheckedChange={setOnlyWithFindings} />
          </div>
        </div>

        <div className="card-clinical overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full table-clinical" data-testid="ecg-table">
              <thead>
                <tr>
                  <th>Date · Time</th>
                  <th>Patient</th>
                  <th>Age/Sex</th>
                  <th>Doctor</th>
                  <th>ECG Findings</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={7} className="text-center py-8 text-slate-500">Loading…</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={7} className="text-center py-12 text-slate-500">
                    No ECGs for {month}. {onlyWithFindings ? "Try turning off 'Only with findings'." : ""}
                  </td></tr>
                ) : rows.map((v) => {
                  const sent = !!(v.sent_flags?.doctor_ecg);
                  return (
                    <tr key={v.id} data-testid={`ecg-row-${v.id}`}>
                      <td className="text-slate-600 whitespace-nowrap">{v.date} · {(v.time || "").slice(0,5)}</td>
                      <td>
                        <Link to={`/visits/${v.id}`} className="link-accent font-medium">{v.patient_name}</Link>
                        <div className="text-xs text-slate-500">{v.mobile}</div>
                      </td>
                      <td className="text-slate-600 whitespace-nowrap">{v.age || "-"} · {v.sex || "-"}</td>
                      <td>
                        <div className="text-slate-800">{v.doctor_name || "—"}</div>
                        <div className="text-xs text-slate-500">{v.doctor_mobile || ""}</div>
                      </td>
                      <td className="text-xs text-slate-700 max-w-[320px]">
                        {v.ecg_findings ? (
                          <div className="line-clamp-2">{v.ecg_findings}</div>
                        ) : (
                          <span className="text-slate-400 italic">Not typed yet</span>
                        )}
                      </td>
                      <td><StatusPill status={v.status} /></td>
                      <td>
                        <div className="flex items-center gap-1 justify-end">
                          <Button asChild size="sm" variant="outline" data-testid={`ecg-view-${v.id}`}>
                            <a href={ecgPdfUrl(v.id)} target="_blank" rel="noreferrer" title="Preview PDF">
                              <FileText className="w-4 h-4" />
                            </a>
                          </Button>
                          <Button asChild size="sm" variant="outline" data-testid={`ecg-download-${v.id}`}>
                            <a href={ecgPdfUrl(v.id)} target="_blank" rel="noreferrer" download title="Download PDF">
                              <Download className="w-4 h-4" />
                            </a>
                          </Button>
                          <Button
                            size="sm"
                            data-testid={`ecg-wa-${v.id}`}
                            onClick={() => sendToDoctor(v)}
                            disabled={!v.ecg_findings || !v.doctor_mobile}
                            className={sent ? "bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-50" : "bg-emerald-600 hover:bg-emerald-700 text-white"}
                            title={sent ? "Open again" : "Send & mark to doctor"}
                          >
                            {sent ? <CheckCircle2 className="w-4 h-4" /> : <MessageCircle className="w-4 h-4" />}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-500">
            Showing {rows.length} ECG(s). Clicking WhatsApp opens the doctor's chat with pre-filled findings and auto-marks the visit as "Report Sent".
          </div>
        </div>
      </div>
    </Layout>
  );
}
