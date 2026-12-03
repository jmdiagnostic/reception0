import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { dashboardStats, remindersQueue, inr } from "@/lib/api";
import Layout, { PageHeader, StatusPill, FinanceGate } from "@/components/Layout";
import { useAuth } from "@/lib/auth";
import { Activity, Users, IndianRupee, AlertTriangle, Baby, TrendingUp, ArrowRight, Send, Lock } from "lucide-react";

function MetricCard({ label, value, sub, icon: Icon, accent, testId }) {
  return (
    <div className="card-clinical p-5" data-testid={testId}>
      <div className="flex items-start justify-between">
        <div>
          <div className="metric-label">{label}</div>
          <div className="metric-value mt-2">{value}</div>
          {sub ? <div className="text-xs text-slate-500 mt-1.5">{sub}</div> : null}
        </div>
        {Icon ? (
          <div className={`w-10 h-10 rounded-md flex items-center justify-center ${accent || "bg-slate-900 text-white"}`}>
            <Icon className="w-5 h-5" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { financeAccess, login, isAuthenticated } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ["stats", financeAccess], queryFn: dashboardStats });
  const { data: rem } = useQuery({ queryKey: ["reminders-count"], queryFn: remindersQueue });
  const s = data || {};
  const m = s.month || {};
  const p = s.pending || {};
  const rc = rem?.counts || {};
  const remTotal = (rc.welcomes || 0) + (rc.bills || 0) + (rc.doctor_reports || 0) + (rc.reviews || 0) + (rc.appointments || 0);
  const showFinance = !!s.finance_access;

  return (
    <Layout>
      <PageHeader
        title="Operations Dashboard"
        subtitle="Real-time overview of clinic activity, revenue & follow-ups"
        testId="dashboard-header"
        right={
          <Link to="/visits/new" data-testid="dashboard-cta-new-visit" className="text-sm font-semibold px-4 py-2 rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors">
            Register New Visit
          </Link>
        }
      />
      <div className="p-8 space-y-8">
        {/* Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4" data-testid="dashboard-metrics">
          <MetricCard label="Today's Visits" value={isLoading ? "…" : s.today_visits ?? 0} sub={s.today} icon={Users} accent="bg-sky-100 text-sky-800" testId="metric-today" />
          <MetricCard label="In Process" value={isLoading ? "…" : s.in_process ?? 0} sub="Awaiting reports / payment" icon={Activity} accent="bg-amber-100 text-amber-800" testId="metric-inprocess" />
          <MetricCard label="WhatsApp Pending" value={rem ? remTotal : "…"} sub="Auto-queued reminders" icon={Send} accent="bg-emerald-100 text-emerald-800" testId="metric-reminders" />
          <MetricCard label="ANC Due Today" value={isLoading ? "…" : s.anc_today ?? 0} sub="Antenatal appointments" icon={Baby} accent="bg-rose-100 text-rose-800" testId="metric-anc" />
          {showFinance ? (
            <MetricCard label="Pending Payments" value={isLoading ? "…" : inr(p.total || 0)} sub={`${p.count || 0} visits with balance`} icon={AlertTriangle} accent="bg-rose-100 text-rose-800" testId="metric-pending" />
          ) : (
            <div className="card-clinical p-5 border-dashed" data-testid="metric-pending-locked">
              <div className="flex items-start justify-between">
                <div>
                  <div className="metric-label flex items-center gap-1"><Lock className="w-3 h-3" /> Pending Payments</div>
                  <div className="text-sm text-slate-500 mt-2 leading-relaxed">Sign in as an authorised user to view.</div>
                </div>
                <div className="w-10 h-10 rounded-md flex items-center justify-center bg-slate-100 text-slate-500">
                  <Lock className="w-5 h-5" />
                </div>
              </div>
              {!isAuthenticated ? (
                <button
                  onClick={login}
                  data-testid="metric-pending-signin"
                  className="mt-3 text-xs font-semibold text-sky-700 hover:text-sky-900"
                >
                  Sign in →
                </button>
              ) : null}
            </div>
          )}
        </div>

        {/* Month bento — finance gated */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {showFinance ? (
            <div className="card-clinical p-6 lg:col-span-2" data-testid="month-summary">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <div className="metric-label">Month to date</div>
                  <div className="text-lg font-semibold text-slate-900 mt-1">Revenue & Collection</div>
                </div>
                <TrendingUp className="w-5 h-5 text-slate-400" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="metric-label">Revenue</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{inr(m.revenue || 0)}</div>
                </div>
                <div>
                  <div className="metric-label">Collected</div>
                  <div className="text-2xl font-bold text-emerald-700 mt-1">{inr(m.collected || 0)}</div>
                </div>
                <div>
                  <div className="metric-label">RC (Doctors)</div>
                  <div className="text-2xl font-bold text-sky-700 mt-1">{inr(m.rc || 0)}</div>
                </div>
                <div>
                  <div className="metric-label">Visits</div>
                  <div className="text-2xl font-bold text-slate-900 mt-1">{m.count || 0}</div>
                </div>
              </div>

              {s.type_breakdown?.length ? (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <div className="metric-label mb-3">Test-type breakdown</div>
                  <div className="space-y-2">
                    {s.type_breakdown.map((t) => {
                      const total = s.type_breakdown.reduce((a, b) => a + b.revenue, 0) || 1;
                      const pct = ((t.revenue / total) * 100).toFixed(1);
                      return (
                        <div key={t.type} className="flex items-center gap-3 text-sm">
                          <div className="w-28 shrink-0 font-medium text-slate-700">{t.type}</div>
                          <div className="flex-1 h-2 bg-slate-100 rounded overflow-hidden">
                            <div className="h-full bg-sky-600" style={{ width: `${pct}%` }} />
                          </div>
                          <div className="w-16 text-right tabular-nums text-slate-600">{t.count}</div>
                          <div className="w-24 text-right tabular-nums font-semibold text-slate-800">{inr(t.revenue)}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="lg:col-span-2" data-testid="month-summary-locked">
              <FinanceGate title="Revenue & Collection — restricted" />
            </div>
          )}

          <div className="card-clinical p-6" data-testid="quick-shortcuts">
            <div className="metric-label mb-4">Quick actions</div>
            <div className="space-y-2">
              <Link to="/visits" data-testid="qa-visits" className="flex items-center justify-between px-3 py-2.5 rounded-md hover:bg-slate-50 border border-slate-100">
                <span className="text-sm font-medium text-slate-800">All Visits</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
              <Link to="/reminders" data-testid="qa-reminders" className="flex items-center justify-between px-3 py-2.5 rounded-md hover:bg-slate-50 border border-slate-100">
                <span className="text-sm font-medium text-slate-800">WhatsApp Reminders</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
              <Link to="/anc" data-testid="qa-anc" className="flex items-center justify-between px-3 py-2.5 rounded-md hover:bg-slate-50 border border-slate-100">
                <span className="text-sm font-medium text-slate-800">ANC Follow-ups</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
              <Link to="/alerts" data-testid="qa-alerts" className="flex items-center justify-between px-3 py-2.5 rounded-md hover:bg-slate-50 border border-slate-100">
                <span className="text-sm font-medium text-slate-800">Payment Alerts</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
              <Link to="/rc-report" data-testid="qa-rc" className="flex items-center justify-between px-3 py-2.5 rounded-md hover:bg-slate-50 border border-slate-100">
                <span className="text-sm font-medium text-slate-800">Monthly RC Report</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
              <Link to="/tests" data-testid="qa-tests" className="flex items-center justify-between px-3 py-2.5 rounded-md hover:bg-slate-50 border border-slate-100">
                <span className="text-sm font-medium text-slate-800">Test Rate Master</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </Link>
            </div>
          </div>
        </div>

        {/* Referral Efficiency (finance-gated) */}
        {showFinance && s.referral_split ? (
          <div className="card-clinical p-6" data-testid="referral-efficiency">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="metric-label">Referral Efficiency</div>
                <div className="text-lg font-semibold text-slate-900 mt-1">Walk-in vs Referral (this month)</div>
              </div>
              {s.referral_efficiency_ratio != null ? (
                <div className="text-right">
                  <div className="metric-label">Revenue / RC</div>
                  <div className={`text-2xl font-bold mt-1 ${s.referral_efficiency_ratio >= 3 ? "text-emerald-700" : "text-amber-700"}`}>
                    {s.referral_efficiency_ratio.toFixed(2)}×
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Healthy ≥ 3× · You: {s.referral_efficiency_ratio >= 3 ? "on target" : "below target"}
                  </div>
                </div>
              ) : null}
            </div>
            {(() => {
              const ref = s.referral_split.referral || {count:0,revenue:0,rc:0};
              const walk = s.referral_split.walkin || {count:0,revenue:0,rc:0};
              const total = ref.count + walk.count;
              const refPct = total > 0 ? Math.round(ref.count * 100 / total) : 0;
              return (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-md border border-sky-100 bg-sky-50 p-4">
                      <div className="text-[11px] uppercase tracking-wide font-semibold text-sky-700">Referral</div>
                      <div className="text-xl font-bold text-slate-900 mt-1">{ref.count} <span className="text-xs font-medium text-slate-500">visits · {refPct}%</span></div>
                      <div className="text-xs text-slate-600 mt-1">Revenue <b>{inr(ref.revenue)}</b> · RC <b className="text-sky-700">{inr(ref.rc)}</b></div>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                      <div className="text-[11px] uppercase tracking-wide font-semibold text-slate-600">Walk-in / JMDC</div>
                      <div className="text-xl font-bold text-slate-900 mt-1">{walk.count} <span className="text-xs font-medium text-slate-500">visits · {100 - refPct}%</span></div>
                      <div className="text-xs text-slate-600 mt-1">Revenue <b>{inr(walk.revenue)}</b> · RC ₹0</div>
                    </div>
                  </div>
                  {/* Split bar */}
                  <div className="mt-4 h-2 rounded-full bg-slate-100 overflow-hidden flex" data-testid="referral-split-bar">
                    <div style={{ width: `${refPct}%` }} className="bg-sky-500" title={`Referral ${refPct}%`} />
                    <div style={{ width: `${100 - refPct}%` }} className="bg-slate-300" title={`Walk-in ${100 - refPct}%`} />
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500">
                    Ratio measures how much revenue each ₹1 of RC payout brings in. Below 3× means your effective RC rate may be too high relative to the referrer's business volume.
                  </div>
                </>
              );
            })()}
          </div>
        ) : null}

        <div className="card-clinical overflow-hidden" data-testid="recent-visits">
          <div className="px-6 py-4 flex items-center justify-between border-b border-slate-100">
            <div>
              <div className="metric-label">Recent activity</div>
              <div className="text-lg font-semibold text-slate-900 mt-1">Latest visits</div>
            </div>
            <Link to="/visits" data-testid="recent-view-all" className="text-sm text-sky-700 font-semibold hover:text-sky-900">
              View all →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-clinical">
              <thead>
                <tr>
                  <th>Patient ID</th>
                  <th>Date</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Tests</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Balance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(s.recent || []).map((v) => (
                  <tr key={v.id} data-testid={`recent-row-${v.id}`}>
                    <td className="mono text-xs text-slate-600">{v.patient_id}</td>
                    <td className="text-slate-600">{v.date}</td>
                    <td>
                      <Link to={`/visits/${v.id}`} className="link-accent font-medium">
                        {v.patient_name}
                      </Link>
                    </td>
                    <td className="text-slate-600">{v.doctor_name || "-"}</td>
                    <td className="text-slate-600 max-w-[240px] truncate">
                      {(v.tests || []).map((t) => t.name).join(", ") || "-"}
                    </td>
                    <td className="text-right tabular-nums font-semibold">{inr(v.test_total)}</td>
                    <td className={`text-right tabular-nums ${v.cash_balance > 0 ? "text-rose-700 font-semibold" : "text-slate-500"}`}>
                      {inr(v.cash_balance)}
                    </td>
                    <td><StatusPill status={v.status} /></td>
                  </tr>
                ))}
                {!s.recent?.length ? (
                  <tr>
                    <td colSpan={8} className="text-center text-slate-500 py-10">
                      No visits yet. <Link to="/visits/new" className="link-accent font-semibold">Register the first patient →</Link>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}
