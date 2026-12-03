import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { paymentAlerts, inr } from "@/lib/api";
import Layout, { PageHeader, FinanceGate } from "@/components/Layout";
import { AlertTriangle } from "lucide-react";

export default function PaymentAlerts() {
  const { data = [], isLoading, isError } = useQuery({ queryKey: ["alerts"], queryFn: paymentAlerts, retry: false });
  if (isError) {
    return (
      <Layout>
        <PageHeader title="Payment Alerts" subtitle="Overdue balances — finance restricted" testId="alerts-header" />
        <div className="p-8"><FinanceGate title="Payment Alerts — restricted" /></div>
      </Layout>
    );
  }
  const total = data.reduce((a, v) => a + Number(v.cash_balance || 0), 0);

  return (
    <Layout>
      <PageHeader
        title="Payment Alerts"
        subtitle="Visits from earlier dates with an outstanding cash balance"
        testId="alerts-header"
        right={
          <div className="text-right">
            <div className="metric-label">Total Pending</div>
            <div className="text-2xl font-bold text-rose-700 tabular-nums">{inr(total)}</div>
          </div>
        }
      />
      <div className="p-8">
        <div className="card-clinical overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full table-clinical" data-testid="alerts-table">
              <thead>
                <tr>
                  <th>Patient ID</th>
                  <th>Date</th>
                  <th>Patient</th>
                  <th>Mobile</th>
                  <th>Doctor</th>
                  <th className="text-right">Payable</th>
                  <th className="text-right">Collected</th>
                  <th className="text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={8} className="text-center py-8 text-slate-500">Loading…</td></tr>
                ) : data.length === 0 ? (
                  <tr><td colSpan={8} className="text-center py-12 text-emerald-700 font-semibold">All clear — no overdue balances.</td></tr>
                ) : data.map((v) => (
                  <tr key={v.id} data-testid={`alerts-row-${v.id}`}>
                    <td className="mono text-xs text-slate-600">{v.patient_id}</td>
                    <td className="text-slate-600 whitespace-nowrap">
                      <span className="pill pill-pending mr-2"><AlertTriangle className="w-3 h-3" /> {v.date}</span>
                    </td>
                    <td><Link to={`/visits/${v.id}`} className="link-accent font-medium">{v.patient_name}</Link></td>
                    <td className="text-slate-600">{v.mobile}</td>
                    <td className="text-slate-600">{v.doctor_name}</td>
                    <td className="text-right tabular-nums font-semibold">{inr(v.payable)}</td>
                    <td className="text-right tabular-nums text-emerald-700">{inr((v.gpay || 0) + (v.cash_given || 0))}</td>
                    <td className="text-right tabular-nums text-rose-700 font-bold">{inr(v.cash_balance)}</td>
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
