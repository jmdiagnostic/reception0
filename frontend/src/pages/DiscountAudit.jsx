import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { discountAudit, inr } from "@/lib/api";
import Layout, { PageHeader, FinanceGate } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

function toMonthStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function DiscountAudit() {
  const [threshold, setThreshold] = useState(100);
  const [month, setMonth] = useState(toMonthStr(new Date()));

  const { data, isLoading, isError } = useQuery({
    queryKey: ["disc-audit", threshold, month],
    queryFn: () => discountAudit({ threshold, month }),
    retry: false,
  });
  if (isError) {
    return (
      <Layout>
        <PageHeader title="Discount Audit" subtitle="Discount trail — finance restricted" testId="da-header" />
        <div className="p-8"><FinanceGate title="Discount Audit — restricted" /></div>
      </Layout>
    );
  }
  const rows = data?.rows || [];
  const byStaff = data?.by_staff || [];

  const download = () => {
    const header = ["Date", "Patient ID", "Patient", "Doctor", "Staff", "Tests", "Test Total", "Discount", "Payable"];
    const lines = [header];
    for (const r of rows) {
      lines.push([r.date, r.patient_id, r.patient_name, r.doctor_name, r.staff, r.tests, r.test_total, r.discount, r.payable]);
    }
    const csv = lines.map(r => r.map(c => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `discount-audit-${month}-min${threshold}.csv`;
    a.click();
  };

  return (
    <Layout>
      <PageHeader
        title="Discount Audit"
        subtitle="Every visit with a discount above threshold — who approved, which doctor referred"
        testId="da-header"
        right={
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-600">Month</label>
            <Input type="month" data-testid="da-month" className="w-36" value={month} onChange={(e) => setMonth(e.target.value)} />
            <label className="text-xs text-slate-600">Min ₹</label>
            <Input type="number" min="0" data-testid="da-threshold" className="w-24 tabular-nums" value={threshold} onChange={(e) => setThreshold(Number(e.target.value || 0))} />
            <Button data-testid="da-export" onClick={download} className="bg-slate-900 hover:bg-slate-800">
              <Download className="w-4 h-4 mr-2" /> Export CSV
            </Button>
          </div>
        }
      />
      <div className="p-8 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="card-clinical p-4">
            <div className="metric-label">Visits with discount ≥ ₹{threshold}</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{data?.count ?? "…"}</div>
          </div>
          <div className="card-clinical p-4">
            <div className="metric-label">Total Discount Given</div>
            <div className="text-2xl font-bold text-amber-700 tabular-nums mt-1">{inr(data?.total_discount || 0)}</div>
          </div>
          <div className="card-clinical p-4 lg:col-span-2">
            <div className="metric-label mb-2">By Staff</div>
            <div className="flex gap-3 flex-wrap">
              {byStaff.length === 0 ? <div className="text-sm text-slate-500">—</div> : byStaff.map((s) => (
                <div key={s.staff} className="border border-slate-100 rounded-md p-2 flex items-center gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">{s.staff}</div>
                    <div className="text-[11px] text-slate-500">{s.count} visit(s)</div>
                  </div>
                  <div className="text-sm font-bold text-amber-700 tabular-nums">{inr(s.total_discount)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card-clinical overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full table-clinical" data-testid="da-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Staff</th>
                  <th>Tests</th>
                  <th className="text-right">Test Total</th>
                  <th className="text-right">Discount</th>
                  <th className="text-right">Payable</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={8} className="text-center py-8 text-slate-500">Loading…</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={8} className="text-center py-10 text-emerald-700 font-semibold">No discounts above ₹{threshold} in {month}.</td></tr>
                ) : rows.map((r, i) => (
                  <tr key={i} data-testid={`da-row-${i}`}>
                    <td className="text-slate-600 whitespace-nowrap">{r.date}</td>
                    <td>
                      <Link to={`/visits/${r.id}`} className="link-accent font-medium">{r.patient_name}</Link>
                      <div className="text-xs text-slate-500">{r.mobile}</div>
                    </td>
                    <td className="text-slate-600">{r.doctor_name || "—"}</td>
                    <td className="text-slate-600">{r.staff || <span className="pill pill-pending">Unknown</span>}</td>
                    <td className="text-xs text-slate-600 max-w-[240px] truncate">{r.tests}</td>
                    <td className="text-right tabular-nums">{inr(r.test_total)}</td>
                    <td className="text-right tabular-nums font-bold text-amber-700">{inr(r.discount)}</td>
                    <td className="text-right tabular-nums">{inr(r.payable)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}
