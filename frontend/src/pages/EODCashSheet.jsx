import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { eodReport, eodPdfUrl, inr } from "@/lib/api";
import Layout, { PageHeader, StatusPill } from "@/components/Layout";
import DoctorCell from "@/components/DoctorCell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Download, FileText, IndianRupee, Wallet, CreditCard, AlertTriangle } from "lucide-react";

function todayISO() { return new Date().toISOString().slice(0, 10); }

export default function EODCashSheet() {
  const [day, setDay] = useState(todayISO());
  const { data, isLoading } = useQuery({ queryKey: ["eod", day], queryFn: () => eodReport(day) });

  const t = data?.totals || { count: 0, revenue: 0, discount: 0, payable: 0, gpay: 0, cash: 0, balance: 0 };
  const visits = data?.visits || [];
  const tb = data?.type_breakdown || [];
  const staff = data?.by_staff || [];

  return (
    <Layout>
      <PageHeader
        title="End-of-Day Cash Sheet"
        subtitle="One-tap close-out — hand over to supervisor with signature"
        testId="eod-header"
        right={
          <div className="flex items-center gap-2">
            <Input type="date" data-testid="eod-date" className="w-44" value={day} onChange={(e) => setDay(e.target.value)} />
            <Button asChild data-testid="eod-view" variant="outline">
              <a href={eodPdfUrl(day)} target="_blank" rel="noreferrer"><FileText className="w-4 h-4 mr-2" /> Preview</a>
            </Button>
            <Button asChild data-testid="eod-download" className="bg-slate-900 hover:bg-slate-800">
              <a href={eodPdfUrl(day)} target="_blank" rel="noreferrer" download><Download className="w-4 h-4 mr-2" /> Download PDF</a>
            </Button>
          </div>
        }
      />
      <div className="p-8 space-y-4">
        {/* Grand totals */}
        <div className="grid grid-cols-2 lg:grid-cols-7 gap-3" data-testid="eod-totals">
          <Metric label="Visits" val={t.count} tone="text-slate-900" />
          <Metric label="Revenue" val={inr(t.revenue)} tone="text-slate-900" icon={IndianRupee} />
          <Metric label="Discount" val={inr(t.discount)} tone="text-amber-700" />
          <Metric label="Payable" val={inr(t.payable)} tone="text-slate-900" />
          <Metric label="GPay" val={inr(t.gpay)} tone="text-emerald-700" icon={CreditCard} />
          <Metric label="Cash" val={inr(t.cash)} tone="text-emerald-700" icon={Wallet} />
          <Metric label="Balance" val={inr(t.balance)} tone="text-rose-700" icon={AlertTriangle} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card-clinical p-5">
            <div className="metric-label mb-3">Test-type breakdown</div>
            {tb.length === 0 ? <div className="text-sm text-slate-500">No visits.</div> : (
              <table className="w-full text-sm">
                <tbody>
                  {tb.map((b) => (
                    <tr key={b.type} className="border-b border-slate-100 last:border-0">
                      <td className="py-1.5 text-slate-700 font-medium">{b.type}</td>
                      <td className="py-1.5 text-right tabular-nums text-slate-600 w-16">{b.count}</td>
                      <td className="py-1.5 text-right tabular-nums font-semibold w-28">{inr(b.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="card-clinical p-5">
            <div className="metric-label mb-3">Collections by staff</div>
            {staff.length === 0 ? <div className="text-sm text-slate-500">No visits.</div> : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-slate-500 uppercase tracking-wider">
                    <th className="text-left pb-1.5">Staff</th>
                    <th className="text-right pb-1.5">Visits</th>
                    <th className="text-right pb-1.5">GPay</th>
                    <th className="text-right pb-1.5">Cash</th>
                    <th className="text-right pb-1.5">Discount</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s) => (
                    <tr key={s.staff} className="border-b border-slate-100 last:border-0">
                      <td className="py-1.5 text-slate-700 font-medium">{s.staff}</td>
                      <td className="py-1.5 text-right tabular-nums text-slate-600">{s.count}</td>
                      <td className="py-1.5 text-right tabular-nums text-emerald-700">{inr(s.gpay)}</td>
                      <td className="py-1.5 text-right tabular-nums text-emerald-700">{inr(s.cash)}</td>
                      <td className="py-1.5 text-right tabular-nums text-amber-700">{inr(s.discount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card-clinical overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="metric-label">Visits · {day}</div>
            <div className="text-xs text-slate-500">{visits.length} row(s)</div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-clinical" data-testid="eod-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Staff</th>
                  <th>Tests</th>
                  <th className="text-right">Payable</th>
                  <th className="text-right">GPay</th>
                  <th className="text-right">Cash</th>
                  <th className="text-right">Balance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={10} className="text-center py-8 text-slate-500">Loading…</td></tr>
                ) : visits.length === 0 ? (
                  <tr><td colSpan={10} className="text-center py-12 text-slate-500">No visits on {day}.</td></tr>
                ) : visits.map((v) => (
                  <tr key={v.id} data-testid={`eod-row-${v.id}`}>
                    <td className="text-slate-600 whitespace-nowrap">{(v.time || "").slice(0,5)}</td>
                    <td>
                      <Link to={`/visits/${v.id}`} className="font-medium text-slate-900 hover:text-sky-700">{v.patient_name}</Link>
                      <div className="text-xs text-slate-500">{v.mobile}</div>
                    </td>
                    <td className="text-slate-600">
                      <DoctorCell visitId={v.id} doctorName={v.doctor_name} />
                    </td>
                    <td className="text-slate-600">{v.staff}</td>
                    <td className="text-xs text-slate-600 max-w-[240px] truncate">{v.tests}</td>
                    <td className="text-right tabular-nums font-semibold">{inr(v.payable)}</td>
                    <td className="text-right tabular-nums text-emerald-700">{inr(v.gpay)}</td>
                    <td className="text-right tabular-nums text-emerald-700">{inr(v.cash_given)}</td>
                    <td className={`text-right tabular-nums ${v.cash_balance > 0 ? "text-rose-700 font-semibold" : "text-slate-400"}`}>{inr(v.cash_balance)}</td>
                    <td><StatusPill status={v.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-slate-500 text-center py-3">
          The downloaded PDF includes signature lines for front-desk & supervisor sign-off.
        </div>
      </div>
    </Layout>
  );
}

function Metric({ label, val, tone, icon: Icon }) {
  return (
    <div className="card-clinical p-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="metric-label">{label}</div>
          <div className={`text-lg font-bold tabular-nums mt-1 ${tone}`}>{val}</div>
        </div>
        {Icon ? <Icon className="w-4 h-4 text-slate-400" /> : null}
      </div>
    </div>
  );
}
