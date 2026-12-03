import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { rcReport, emailRcReport, rcPdfUrl, rcScheduleInfo, inr } from "@/lib/api";
import Layout, { PageHeader, FinanceGate } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Download, Send, FileDown, History, Clock } from "lucide-react";
import { toast } from "sonner";

function toMonthStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function prevMonthStr(d = new Date()) {
  const dt = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return toMonthStr(dt);
}

function relativeAgo(iso) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const mo = Math.floor(days / 30);
  return `${mo} month${mo === 1 ? "" : "s"} ago`;
}

export default function RCReport() {
  const [month, setMonth] = useState(toMonthStr(new Date()));
  const [sending, setSending] = useState(false);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["rc", month],
    queryFn: () => rcReport(month),
    enabled: !!month,
    retry: false,
  });
  const { data: schedule, refetch: refetchSchedule } = useQuery({
    queryKey: ["rc-schedule"],
    queryFn: rcScheduleInfo,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const lastEvent = schedule?.recent_events?.[0];
  const lastSentLine = useMemo(() => {
    if (!lastEvent) return null;
    const ago = relativeAgo(lastEvent.created_at);
    const eid = lastEvent.email_id ? ` · Resend id ${String(lastEvent.email_id).slice(0, 8)}…` : "";
    const trig = lastEvent.trigger === "scheduled" ? "auto" : lastEvent.trigger;
    return `Last sent: ${ago} · ${lastEvent.month} · ${trig}${eid}`;
  }, [lastEvent]);

  // If backend blocked with 401/403, show gate
  if (isError) {
    return (
      <Layout>
        <PageHeader title="Monthly RC Report" subtitle="Revenue Commission — finance restricted" testId="rc-header" />
        <div className="p-8"><FinanceGate title="Monthly RC Report — restricted" /></div>
      </Layout>
    );
  }

  const groups = data?.groups || [];
  const total = data?.total || { count: 0, rc: 0, revenue: 0 };

  const exportCSV = () => {
    const rows = [["Doctor", "Date", "Patient", "Tests", "Total", "Discount", "GPay", "Cash", "Balance", "Tentative RC"]];
    for (const g of groups) {
      for (const r of g.rows) {
        rows.push([g.doctor, r.date, r.patient, r.tests, r.test_total, r.discount, r.gpay, r.cash_given, r.cash_balance, r.tentative_rc]);
      }
      rows.push([`${g.doctor} SUBTOTAL`, "", "", `${g.count} visits`, g.revenue, "", "", "", "", g.rc]);
    }
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `RC-${month}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const sendMonth = async (m, describeAs) => {
    if (!window.confirm(
      `Send the RC report for ${describeAs} to the configured recipient right now?`
    )) return;
    setSending(true);
    try {
      const res = await emailRcReport(m);
      toast.success(`Email sent (${res.month}) · ${res.doctors_with_rc} doctors · ₹${(res.total_rc || 0).toLocaleString("en-IN")}`);
      refetchSchedule();
    } catch (e) {
      const detail = e?.response?.data?.detail;
      if (e?.response?.status === 401 || e?.response?.status === 403) {
        toast.error("Finance login required to send emails");
      } else {
        toast.error(detail || "Send failed — check server logs");
      }
    } finally {
      setSending(false);
    }
  };

  const sendTest = () => sendMonth(month, month);
  const sendLastMonth = () => {
    const m = prevMonthStr();
    return sendMonth(m, `last month (${m})`);
  };

  return (
    <Layout>
      <PageHeader
        title="Monthly RC Report"
        subtitle="Revenue Commission for referring doctors, grouped and exportable"
        testId="rc-header"
        right={
          <div className="flex items-center gap-2">
            <Input type="month" data-testid="rc-month" className="w-40" value={month} onChange={(e) => setMonth(e.target.value)} />
            <Button data-testid="rc-export" onClick={exportCSV} variant="outline" className="border-slate-300">
              <Download className="w-4 h-4 mr-2" /> Export CSV
            </Button>
            <Button
              data-testid="rc-download-pdf"
              variant="outline"
              className="border-slate-300"
              onClick={() => window.open(rcPdfUrl(month), "_blank")}
            >
              <FileDown className="w-4 h-4 mr-2" /> Download PDF
            </Button>
            <Button
              data-testid="rc-send-last-month"
              onClick={sendLastMonth}
              disabled={sending}
              variant="outline"
              className="border-sky-300 text-sky-700 hover:bg-sky-50"
            >
              <History className="w-4 h-4 mr-2" />
              Send Last Month
            </Button>
            <Button
              data-testid="rc-send-test"
              onClick={sendTest}
              disabled={sending}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Send className="w-4 h-4 mr-2" />
              {sending ? "Sending…" : "Send Test Now"}
            </Button>
          </div>
        }
      />
      <div className="p-8 space-y-4">
        {(lastSentLine || schedule?.job?.next_run_time) ? (
          <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500" data-testid="rc-status-line">
            {lastSentLine ? (
              <span data-testid="rc-last-sent" className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> {lastSentLine}
              </span>
            ) : null}
            {schedule?.job?.next_run_time ? (
              <span className="inline-flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-slate-400" />
                Next auto-send: {new Date(schedule.job.next_run_time).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </span>
            ) : null}
            {schedule?.recipient ? (
              <span className="text-slate-400">
                → <span className="text-slate-600 font-medium">{schedule.recipient}</span>
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="grid grid-cols-3 gap-4">
          <div className="card-clinical p-5">
            <div className="metric-label">Total Revenue</div>
            <div className="metric-value mt-2">{inr(total.revenue)}</div>
          </div>
          <div className="card-clinical p-5">
            <div className="metric-label">Total RC</div>
            <div className="metric-value mt-2 text-sky-700">{inr(total.rc)}</div>
          </div>
          <div className="card-clinical p-5">
            <div className="metric-label">Visits</div>
            <div className="metric-value mt-2">{total.count}</div>
          </div>
        </div>

        {isLoading ? (
          <div className="text-slate-500">Computing…</div>
        ) : groups.length === 0 ? (
          <div className="card-clinical p-10 text-center text-slate-500">
            No RC records for <strong>{month}</strong>. Only visits from RC-eligible doctors contribute to this report.
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((g) => (
              <div key={g.doctor} className="card-clinical overflow-hidden" data-testid={`rc-group-${g.doctor}`}>
                <div className="px-5 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{g.doctor}</div>
                    <div className="text-xs text-slate-500">{g.count} visit(s) · Revenue {inr(g.revenue)}</div>
                  </div>
                  <div className="text-lg font-bold text-sky-700 tabular-nums">{inr(g.rc)}</div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full table-clinical">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Patient</th>
                        <th>Tests</th>
                        <th className="text-right">Total</th>
                        <th className="text-right">GPay</th>
                        <th className="text-right">Cash</th>
                        <th className="text-right">Balance</th>
                        <th className="text-right">RC</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((r, i) => (
                        <tr key={i}>
                          <td className="text-slate-600">{r.date}</td>
                          <td className="font-medium">{r.patient}</td>
                          <td className="text-xs text-slate-600 max-w-[280px] truncate">{r.tests}</td>
                          <td className="text-right tabular-nums font-semibold">{inr(r.test_total)}</td>
                          <td className="text-right tabular-nums text-emerald-700">{inr(r.gpay)}</td>
                          <td className="text-right tabular-nums text-emerald-700">{inr(r.cash_given)}</td>
                          <td className={`text-right tabular-nums ${r.cash_balance > 0 ? "text-rose-700 font-semibold" : "text-slate-500"}`}>{inr(r.cash_balance)}</td>
                          <td className="text-right tabular-nums font-bold text-sky-700">{inr(r.tentative_rc)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
