import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { patientMaster, markReengaged, inr } from "@/lib/api";
import Layout, { PageHeader, FinanceGate } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Search, Download, Phone, MessageCircle, CheckCircle2, Send } from "lucide-react";
import { toast } from "sonner";

function toCsv(rows) {
  const header = ["Patient", "Mobile", "Sex", "Age", "Visits", "Lifetime Value", "Paid", "Balance", "Discount", "First Visit", "Last Visit", "Days Since", "Doctors", "Re-engaged At"];
  const lines = [header];
  for (const r of rows) {
    lines.push([
      r.patient_name, r.mobile || "", r.sex || "", r.age || "",
      r.visit_count, r.lifetime_value, r.lifetime_paid, r.lifetime_balance, r.lifetime_discount,
      r.first_visit_date || "", r.last_visit_date || "", r.days_since_last_visit ?? "",
      (r.doctors || []).join(" | "),
      r.reengaged_at || "",
    ]);
  }
  return lines.map(r => r.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
}

export default function PatientMaster() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [dormantDays, setDormantDays] = useState(0);
  const [minLtv, setMinLtv] = useState(0);
  const [onlyUnsent, setOnlyUnsent] = useState(false);

  const params = {};
  if (q) params.q = q;
  if (dormantDays > 0) params.dormant_days = dormantDays;
  if (minLtv > 0) params.min_ltv = minLtv;
  if (onlyUnsent) params.only_unsent = true;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["patient-master", params],
    queryFn: () => patientMaster(params),
    retry: false,
    keepPreviousData: true,
  });
  if (isError) {
    return (
      <Layout>
        <PageHeader title="Patient Master List" subtitle="Unique patients — finance restricted" testId="pm-header" />
        <div className="p-8"><FinanceGate title="Patient Master List — restricted" /></div>
      </Layout>
    );
  }
  const rows = data?.rows || [];
  const totals = data?.totals || { unique_patients: 0, total_visits: 0, lifetime_value: 0, lifetime_paid: 0, lifetime_balance: 0 };
  const dormant = data?.dormant_90plus || { count: 0, value: 0 };

  const download = () => {
    const csv = toCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `patient-master-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
  };

  const sendOne = async (r) => {
    if (!r.wa_reengagement_link) { toast.error("No mobile / no visit history"); return; }
    window.open(r.wa_reengagement_link, "_blank", "noopener,noreferrer");
    try {
      await markReengaged(r.mobile, r.patient_name);
      toast.success(`Marked ${r.patient_name} as re-engaged`);
      qc.invalidateQueries({ queryKey: ["patient-master"] });
    } catch (e) { toast.error("Marked-sent failed"); }
  };

  const batchSend = async () => {
    const targets = rows.filter((r) => r.wa_reengagement_link && !r.reengaged_at);
    if (!targets.length) { toast.info("Nothing to send"); return; }
    if (!window.confirm(`Open ${targets.length} WhatsApp chats and mark all as re-engaged?`)) return;
    let opened = 0;
    for (const r of targets) {
      window.open(r.wa_reengagement_link, "_blank", "noopener,noreferrer");
      opened += 1;
      try { await markReengaged(r.mobile, r.patient_name); } catch (e) { /* ignore */ }
    }
    toast.success(`Opened ${opened} chats & marked re-engaged`);
    refetch();
  };

  const setPreset = (days, ltv) => { setDormantDays(days); setMinLtv(ltv); setOnlyUnsent(true); };

  return (
    <Layout>
      <PageHeader
        title="Patient Master List"
        subtitle="Deduped by mobile — visits, lifetime value & re-engagement campaign"
        testId="pm-header"
        right={
          <div className="flex items-center gap-2">
            <Button data-testid="pm-batch-send" onClick={batchSend} disabled={!rows.some((r)=>r.wa_reengagement_link && !r.reengaged_at)} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              <Send className="w-4 h-4 mr-2" /> Batch Re-engage
            </Button>
            <Button variant="outline" data-testid="pm-export" onClick={download}>
              <Download className="w-4 h-4 mr-2" /> Export CSV
            </Button>
          </div>
        }
      />
      <div className="p-8 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {[
            ["Unique Patients", totals.unique_patients, "text-slate-900"],
            ["Total Visits", totals.total_visits, "text-slate-900"],
            ["Lifetime Value", inr(totals.lifetime_value), "text-sky-700"],
            ["Total Paid", inr(totals.lifetime_paid), "text-emerald-700"],
            ["Total Balance", inr(totals.lifetime_balance), "text-rose-700"],
          ].map(([label, val, cls]) => (
            <div key={label} className="card-clinical p-4">
              <div className="metric-label">{label}</div>
              <div className={`text-lg font-bold tabular-nums mt-1 ${cls}`}>{val}</div>
            </div>
          ))}
          <div className="card-clinical p-4 border-sky-200">
            <div className="metric-label text-sky-700">Dormant 90+ days</div>
            <div className="text-lg font-bold text-sky-700 tabular-nums mt-1">
              {dormant.count} · <span className="text-sm text-slate-600 font-normal">worth {inr(dormant.value)}</span>
            </div>
          </div>
        </div>

        <div className="card-clinical p-4 space-y-3" data-testid="pm-filters">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-2">Quick presets</div>
            <Button size="sm" variant="outline" data-testid="pm-preset-90-5k" onClick={() => setPreset(90, 5000)}>Dormant 90d + LTV ₹5K</Button>
            <Button size="sm" variant="outline" data-testid="pm-preset-180-10k" onClick={() => setPreset(180, 10000)}>Dormant 180d + LTV ₹10K</Button>
            <Button size="sm" variant="outline" data-testid="pm-preset-365-any" onClick={() => setPreset(365, 0)}>Dormant 1yr+</Button>
            <Button size="sm" variant="ghost" data-testid="pm-preset-clear" onClick={() => { setDormantDays(0); setMinLtv(0); setOnlyUnsent(false); }}>Clear filters</Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input data-testid="pm-search" placeholder="Search name / mobile…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">Days since last visit ≥</label>
              <Input type="number" min="0" data-testid="pm-dormant-days" className="tabular-nums" value={dormantDays} onChange={(e) => setDormantDays(Number(e.target.value || 0))} />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1 block">Min LTV (₹) ≥</label>
              <Input type="number" min="0" data-testid="pm-min-ltv" className="tabular-nums" value={minLtv} onChange={(e) => setMinLtv(Number(e.target.value || 0))} />
            </div>
            <div className="flex items-end justify-between border border-slate-200 rounded-md p-2.5">
              <div>
                <div className="text-xs font-semibold text-slate-700">Only unsent</div>
                <div className="text-[11px] text-slate-500">Hide already re-engaged</div>
              </div>
              <Switch data-testid="pm-only-unsent" checked={onlyUnsent} onCheckedChange={setOnlyUnsent} />
            </div>
          </div>
        </div>

        <div className="card-clinical overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full table-clinical" data-testid="pm-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Mobile</th>
                  <th className="text-right">Visits</th>
                  <th className="text-right">LTV</th>
                  <th>Last Visit</th>
                  <th>Dormant</th>
                  <th>Doctors</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={8} className="text-center py-8 text-slate-500">Loading…</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={8} className="text-center py-10 text-slate-500">No patients match your filters.</td></tr>
                ) : rows.map((r, i) => {
                  const dormantDaysV = r.days_since_last_visit;
                  const dormantPill = dormantDaysV == null ? "pill-muted" : dormantDaysV >= 365 ? "pill-pending" : dormantDaysV >= 180 ? "pill-ecgdone" : dormantDaysV >= 90 ? "pill-sent" : "pill-completed";
                  const sent = !!r.reengaged_at;
                  return (
                    <tr key={i} data-testid={`pm-row-${i}`}>
                      <td>
                        <div className="font-medium text-slate-900">{r.patient_name}</div>
                        <div className="text-xs text-slate-500">{r.sex || "-"} · {r.age || "-"}</div>
                      </td>
                      <td className="text-slate-600 whitespace-nowrap"><Phone className="w-3 h-3 text-slate-400 inline mr-1" />{r.mobile || "—"}</td>
                      <td className="text-right tabular-nums font-semibold">{r.visit_count}</td>
                      <td className="text-right tabular-nums text-sky-700 font-semibold">{inr(r.lifetime_value)}</td>
                      <td className="text-slate-600 whitespace-nowrap">{r.last_visit_date || "—"}</td>
                      <td>
                        {dormantDaysV != null ? (
                          <span className={`pill ${dormantPill}`}>{dormantDaysV}d</span>
                        ) : "—"}
                      </td>
                      <td className="text-xs text-slate-600 max-w-[200px] truncate">{(r.doctors || []).join(", ") || "—"}</td>
                      <td>
                        <div className="flex items-center gap-1 justify-end">
                          <Button
                            size="sm"
                            data-testid={`pm-wa-${i}`}
                            onClick={() => sendOne(r)}
                            disabled={!r.wa_reengagement_link}
                            className={sent ? "bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-50" : "bg-emerald-600 hover:bg-emerald-700 text-white"}
                            title={sent ? `Re-engaged ${new Date(r.reengaged_at).toLocaleDateString()}` : "Send re-engagement WhatsApp"}
                          >
                            {sent ? <CheckCircle2 className="w-4 h-4 mr-1.5" /> : <MessageCircle className="w-4 h-4 mr-1.5" />}
                            {sent ? "Sent" : "Re-engage"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <div>Showing {rows.length} patient(s). Sorted by lifetime value.</div>
            <div>Re-engagement WhatsApp is a warm, bilingual English + Marathi message.</div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
