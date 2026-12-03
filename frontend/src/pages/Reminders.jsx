import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { remindersQueue, markSent } from "@/lib/api";
import Layout, { PageHeader } from "@/components/Layout";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { MessageCircle, CheckCircle2, Send, Calendar, FileText, HandCoins, Star } from "lucide-react";
import { toast } from "sonner";

const KIND_META = {
  welcome: { label: "Welcome", icon: Send, tone: "bg-sky-50 text-sky-800 border-sky-200" },
  bill: { label: "Bill / Receipt", icon: HandCoins, tone: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  review: { label: "Review Request", icon: Star, tone: "bg-amber-50 text-amber-800 border-amber-200" },
  doctor_report: { label: "Doctor Report", icon: FileText, tone: "bg-violet-50 text-violet-800 border-violet-200" },
  appointment: { label: "Next Appointment", icon: Calendar, tone: "bg-slate-50 text-slate-800 border-slate-200" },
};

function ReminderCard({ item, kind, onSent }) {
  const [busy, setBusy] = useState(false);
  const enabled = !!item.wa_link;

  const send = async (openWa = true) => {
    if (!enabled) return;
    setBusy(true);
    try {
      if (openWa) window.open(item.wa_link, "_blank", "noopener,noreferrer");
      const backendKind = kind === "doctor_report" ? item.kind : kind;
      await markSent(item.id, backendKind);
      toast.success(`Marked ${KIND_META[kind]?.label || kind} as sent for ${item.patient_name}`);
      onSent?.();
    } catch (e) {
      toast.error("Failed to mark sent");
    } finally {
      setBusy(false);
    }
  };

  const markOnly = async () => {
    setBusy(true);
    try {
      const backendKind = kind === "doctor_report" ? item.kind : kind;
      await markSent(item.id, backendKind);
      toast.success("Marked sent");
      onSent?.();
    } catch (e) {
      toast.error("Failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="border border-slate-200 rounded-md p-4 flex items-center gap-4 bg-white hover:border-sky-300 transition-colors" data-testid={`reminder-card-${item.id}-${kind}`}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <Link to={`/visits/${item.id}`} className="font-semibold text-slate-900 hover:text-sky-700">{item.patient_name}</Link>
          <span className="text-xs text-slate-500 mono">{item.patient_id}</span>
          {kind === "doctor_report" ? (
            <span className="pill pill-muted">{item.kind_label}</span>
          ) : null}
        </div>
        <div className="text-xs text-slate-500 mt-0.5">
          {kind === "doctor_report" ? (
            <>To Dr {item.doctor_name} · {item.doctor_mobile} · <span className="italic">"{item.report_snippet}..."</span></>
          ) : kind === "appointment" ? (
            <>Mobile {item.mobile} · Next visit <strong>{item.next_date}</strong>{item.reason ? ` · ${item.reason}` : ""}</>
          ) : (
            <>Mobile {item.mobile} · Doctor {item.doctor_name || "—"} · Visit {item.date}</>
          )}
        </div>
      </div>
      <Button
        size="sm"
        data-testid={`reminder-send-${item.id}-${kind}`}
        onClick={() => send(true)}
        disabled={!enabled || busy}
        className="bg-emerald-600 hover:bg-emerald-700 text-white"
      >
        <MessageCircle className="w-4 h-4 mr-1.5" /> Send & mark
      </Button>
      <Button size="sm" variant="outline" data-testid={`reminder-mark-${item.id}-${kind}`} onClick={markOnly} disabled={busy}>
        <CheckCircle2 className="w-4 h-4 mr-1.5" /> Mark sent
      </Button>
    </div>
  );
}

function Bucket({ title, description, items, kind, onSent, footer }) {
  return (
    <div className="card-clinical" data-testid={`reminders-bucket-${kind}`}>
      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <div>
          <div className="text-sm font-bold text-slate-900" style={{ fontFamily: "Manrope, sans-serif" }}>{title}</div>
          <div className="text-xs text-slate-500 mt-0.5">{description}</div>
        </div>
        <div className="text-xs font-semibold text-slate-600">{items.length} pending</div>
      </div>
      <div className="p-4 space-y-3">
        {items.length === 0 ? (
          <div className="text-sm text-slate-500 text-center py-8">All caught up — nothing pending.</div>
        ) : items.map((it) => (
          <ReminderCard key={`${it.id}-${it.kind || kind}`} item={it} kind={kind} onSent={onSent} />
        ))}
      </div>
      {footer && items.length > 0 ? (
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50">{footer}</div>
      ) : null}
    </div>
  );
}

async function batchSend(items, kind, qc) {
  let opened = 0;
  for (const it of items) {
    if (!it.wa_link) continue;
    window.open(it.wa_link, "_blank", "noopener,noreferrer");
    opened += 1;
    const backendKind = kind === "doctor_report" ? it.kind : kind;
    try { await markSent(it.id, backendKind); } catch (e) { /* ignore */ }
  }
  toast.success(`Opened ${opened} WhatsApp chats & marked them sent`);
  qc.invalidateQueries({ queryKey: ["reminders"] });
}

export default function Reminders() {
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["reminders"],
    queryFn: remindersQueue,
    refetchInterval: 30000,
  });

  const w = data?.welcomes || [];
  const b = data?.bills || [];
  const dr = data?.doctor_reports || [];
  const rv = data?.reviews || [];
  const ap = data?.appointments || [];
  const totalPending = w.length + b.length + dr.length + rv.length + ap.length;

  const onSent = () => refetch();

  return (
    <Layout>
      <PageHeader
        title="WhatsApp Reminders"
        subtitle="Auto-queued messages triggered by workflow events — click to open WhatsApp & mark sent"
        testId="reminders-header"
        right={
          <div className="text-right">
            <div className="metric-label">Total Pending</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums" data-testid="reminders-total">{isLoading ? "…" : totalPending}</div>
          </div>
        }
      />

      <div className="p-8">
        <Tabs defaultValue="all" data-testid="reminders-tabs">
          <TabsList className="bg-white border border-slate-200 h-auto p-1 flex-wrap">
            <TabsTrigger value="all" className="px-4 py-2" data-testid="tab-all">All ({totalPending})</TabsTrigger>
            <TabsTrigger value="welcome" className="px-4 py-2" data-testid="tab-welcomes">Welcomes ({w.length})</TabsTrigger>
            <TabsTrigger value="bill" className="px-4 py-2" data-testid="tab-bills">Bills ({b.length})</TabsTrigger>
            <TabsTrigger value="reports" className="px-4 py-2" data-testid="tab-reports">Doctor Reports ({dr.length})</TabsTrigger>
            <TabsTrigger value="reviews" className="px-4 py-2" data-testid="tab-reviews">Review Requests ({rv.length})</TabsTrigger>
            <TabsTrigger value="appointments" className="px-4 py-2" data-testid="tab-appointments">Next Appointments ({ap.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="mt-4 space-y-4">
            <Bucket title="On arrival · Welcome" description="Triggered when a patient with a mobile is registered" items={w} kind="welcome" onSent={onSent} />
            <Bucket title="On payment · Bill / Receipt" description="Triggered when cash balance clears to ₹0" items={b} kind="bill" onSent={onSent} />
            <Bucket title="On report typed · Doctor" description="Triggered as X-Ray / USG / ECG report is written" items={dr} kind="doctor_report" onSent={onSent} />
            <Bucket title="On visit completed · Review" description="Triggered when a visit reaches 'Completed' status" items={rv} kind="review" onSent={onSent} />
            <Bucket title="Batch · Next Appointment" description="Upcoming appointments in next 7 days — send in batches" items={ap} kind="appointment" onSent={onSent}
              footer={<Button size="sm" data-testid="batch-appointments" className="bg-slate-900 hover:bg-slate-800" onClick={() => batchSend(ap, "appointment", qc)}>
                <Send className="w-4 h-4 mr-1.5" /> Batch: open all & mark sent
              </Button>}
            />
          </TabsContent>

          <TabsContent value="welcome" className="mt-4">
            <Bucket title="Welcome messages" description="Send warm greeting to newly arrived patients" items={w} kind="welcome" onSent={onSent} />
          </TabsContent>
          <TabsContent value="bill" className="mt-4">
            <Bucket title="Bill confirmations" description="Notify patient that payment was received" items={b} kind="bill" onSent={onSent} />
          </TabsContent>
          <TabsContent value="reports" className="mt-4">
            <Bucket title="Doctor report messages" description="Share X-Ray / USG / ECG reports with the referring doctor" items={dr} kind="doctor_report" onSent={onSent} />
          </TabsContent>
          <TabsContent value="reviews" className="mt-4">
            <Bucket title="Review requests" description="Send Google review link after visit completes" items={rv} kind="review" onSent={onSent} />
          </TabsContent>
          <TabsContent value="appointments" className="mt-4">
            <Bucket title="Next appointment reminders" description="Batch send reminders for follow-ups in next 7 days" items={ap} kind="appointment" onSent={onSent}
              footer={<Button size="sm" data-testid="batch-appointments-tab" className="bg-slate-900 hover:bg-slate-800" onClick={() => batchSend(ap, "appointment", qc)}>
                <Send className="w-4 h-4 mr-1.5" /> Batch: open all & mark sent
              </Button>}
            />
          </TabsContent>
        </Tabs>

        <div className="mt-6 text-xs text-slate-500">
          Automation rules · <strong>Welcome</strong>: on arrival with mobile · <strong>Bill</strong>: balance=₹0 · <strong>Doctor Reports</strong>: report typed + doctor mobile · <strong>Review</strong>: visit Completed · <strong>Appointments</strong>: next 7 days. Only triggers for recent visits (last 7 days); historical rows are excluded. Auto-refreshes every 30s.
        </div>
      </div>
    </Layout>
  );
}
