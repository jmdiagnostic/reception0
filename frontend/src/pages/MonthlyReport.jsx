import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { monthlyReport, monthlyPdfUrl, inr } from "@/lib/api";
import Layout, { PageHeader, FinanceGate } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Download, FileText } from "lucide-react";

function toMonthStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function prevMonthStr() {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return toMonthStr(d);
}

export default function MonthlyReport() {
  const [month, setMonth] = useState(prevMonthStr());
  const { data, isLoading, isError } = useQuery({
    queryKey: ["monthly", month],
    queryFn: () => monthlyReport(month),
    enabled: !!month,
    retry: false,
  });

  if (isError) {
    return (
      <Layout>
        <PageHeader title="Monthly Close-Out" subtitle="Doctor-wise revenue, discount & RC — finance restricted" testId="monthly-header" />
        <div className="p-8"><FinanceGate title="Monthly Report — restricted" /></div>
      </Layout>
    );
  }

  const groups = data?.groups || [];
  const t = data?.total || { count: 0, revenue: 0, discount: 0, payable: 0, collected: 0, balance: 0, rc: 0 };

  return (
    <Layout>
      <PageHeader
        title="Monthly Close-Out"
        subtitle="Doctor-wise patient list, revenue, discount & Referral Commission (RC)"
        testId="monthly-header"
        right={
          <div className="flex items-center gap-2">
            <Input type="month" data-testid="monthly-picker" className="w-40" value={month} onChange={(e) => setMonth(e.target.value)} />
            <Button asChild data-testid="monthly-download-all" className="bg-slate-900 hover:bg-slate-800">
              <a href={monthlyPdfUrl(month)} target="_blank" rel="noreferrer">
                <Download className="w-4 h-4 mr-2" /> Full PDF
              </a>
            </Button>
          </div>
        }
      />

      <div className="p-8 space-y-5">
        {/* Grand totals */}
        <div className="grid grid-cols-2 lg:grid-cols-7 gap-3">
          {[
            ["Visits", t.count, "text-slate-900"],
            ["Revenue", inr(t.revenue), "text-slate-900"],
            ["Discount", inr(t.discount), "text-amber-700"],
            ["Payable", inr(t.payable), "text-slate-900"],
            ["Collected", inr(t.collected), "text-emerald-700"],
            ["Balance", inr(t.balance), "text-rose-700"],
            ["Total RC", inr(t.rc), "text-sky-700"],
          ].map(([label, val, cls]) => (
            <div key={label} className="card-clinical p-4">
              <div className="metric-label">{label}</div>
              <div className={`text-xl font-bold tabular-nums mt-1 ${cls}`}>{val}</div>
            </div>
          ))}
        </div>

        {isLoading ? (
          <div className="text-slate-500">Computing…</div>
        ) : groups.length === 0 ? (
          <div className="card-clinical p-10 text-center text-slate-500">
            No visits found for <strong>{month}</strong>.
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.doctor} className="card-clinical overflow-hidden" data-testid={`monthly-group-${g.doctor}`}>
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between flex-wrap gap-3">
                <div>
                  <div className="text-base font-bold text-slate-900" style={{ fontFamily: "Manrope, sans-serif" }}>{g.doctor}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {g.count} visit(s) · Revenue {inr(g.revenue)} · Discount {inr(g.discount)} · Payable {inr(g.payable)} · Collected {inr(g.collected)} · Balance {inr(g.balance)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="metric-label">RC Payout</div>
                    <div className="text-xl font-bold text-sky-700 tabular-nums">{inr(g.rc)}</div>
                  </div>
                  <Button variant="outline" size="sm" asChild data-testid={`monthly-doc-pdf-${g.doctor}`}>
                    <a href={monthlyPdfUrl(month, g.doctor)} target="_blank" rel="noreferrer" title="Doctor's payout PDF">
                      <FileText className="w-4 h-4 mr-1.5" /> Payout PDF
                    </a>
                  </Button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full table-clinical">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Patient ID</th>
                      <th>Patient</th>
                      <th>Tests</th>
                      <th className="text-right">Payable</th>
                      <th className="text-right">Discount</th>
                      <th className="text-right">Paid</th>
                      <th className="text-right">Balance</th>
                      <th className="text-right">RC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((r, i) => (
                      <tr key={i}>
                        <td className="text-slate-600 whitespace-nowrap">{r.date}</td>
                        <td className="mono text-xs text-slate-500">{r.patient_id}</td>
                        <td className="font-medium text-slate-900">{r.patient}</td>
                        <td className="text-xs text-slate-600 max-w-[280px] truncate">{r.tests}</td>
                        <td className="text-right tabular-nums">{inr(r.payable)}</td>
                        <td className="text-right tabular-nums text-amber-700">{inr(r.discount)}</td>
                        <td className="text-right tabular-nums text-emerald-700">{inr(r.paid)}</td>
                        <td className={`text-right tabular-nums ${r.cash_balance > 0 ? "text-rose-700 font-semibold" : "text-slate-400"}`}>{inr(r.cash_balance)}</td>
                        <td className="text-right tabular-nums font-bold text-sky-700">{inr(r.tentative_rc)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>
    </Layout>
  );
}
