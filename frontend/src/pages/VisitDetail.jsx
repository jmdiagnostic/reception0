import React, { useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getVisit, visitWhatsApp, billPdfUrl, ecgPdfUrl, inr, markSent, unmarkSent, updateVisit, recordPayment } from "@/lib/api";
import Layout, { PageHeader, StatusPill } from "@/components/Layout";
import { GPayQRButton } from "@/components/GPayQR";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Pencil, Download, MessageCircle, FileText, IndianRupee, CheckCircle2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";

export default function VisitDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: v, isLoading } = useQuery({ queryKey: ["visit", id], queryFn: () => getVisit(id) });
  const { data: wa } = useQuery({ queryKey: ["visit-wa", id], queryFn: () => visitWhatsApp(id), enabled: !!v });

  if (isLoading || !v) {
    return <Layout><div className="p-8 text-slate-500">Loading visit…</div></Layout>;
  }

  const sf = v.sent_flags || {};
  const onSent = () => { qc.invalidateQueries({ queryKey: ["visit", id] }); qc.invalidateQueries({ queryKey: ["reminders"] }); };
  const onMark = async (kind) => {
    try { await markSent(id, kind); toast.success("Marked sent"); onSent(); }
    catch { toast.error("Failed"); }
  };
  const onUnmark = async (kind) => {
    try { await unmarkSent(id, kind); toast.success("Reset"); onSent(); }
    catch { toast.error("Failed"); }
  };

  return (
    <Layout>
      <PageHeader
        title={v.patient_name}
        subtitle={<span className="mono text-xs">{v.patient_id} · {v.date} · {v.time?.slice(0,5)}</span>}
        testId="visit-detail-header"
        right={
          <>
            <StatusPill status={v.status} />
            <Button variant="outline" data-testid="vd-edit" onClick={() => nav(`/visits/${id}/edit`)}>
              <Pencil className="w-4 h-4 mr-2" /> Edit
            </Button>
          </>
        }
      />
      <div className="p-8 grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left: sticky summary */}
        <aside className="lg:col-span-1 space-y-4">
          <div className="card-clinical p-5 space-y-4 sticky top-24" data-testid="visit-summary">
            <div>
              <div className="metric-label">Patient</div>
              <div className="text-lg font-bold text-slate-900 mt-1">{v.patient_name}</div>
              <div className="text-xs text-slate-500">{v.age || "-"} yrs · {v.sex || "-"}</div>
              <div className="text-xs text-slate-500 mt-0.5">{v.mobile || "-"}</div>
            </div>
            <div className="border-t border-slate-100 pt-4">
              <div className="metric-label">Referring Doctor</div>
              <div className="text-sm font-semibold text-slate-800 mt-1">{v.doctor_name || "-"}</div>
              <div className="text-xs text-slate-500">{v.doctor_mobile || "-"}</div>
            </div>
            <div className="border-t border-slate-100 pt-4">
              <div className="metric-label">Payment</div>
              <div className="mt-2 space-y-1 text-sm">
                <Row k="Total" v={inr(v.test_total)} />
                <Row k="Discount" v={inr(v.discount)} />
                <Row k="Payable" v={inr(v.payable)} bold />
                <Row k="GPay" v={inr(v.gpay)} />
                <Row k="Cash" v={inr(v.cash_given)} />
                <Row k="Balance" v={inr(v.cash_balance)} accent={v.cash_balance > 0 ? "text-rose-700" : "text-emerald-700"} bold />
              </div>
              {v.cash_balance >= 0.5 ? (
                <div className="mt-3" data-testid="vd-gpay-qr-wrap">
                  <GPayQRButton
                    amount={v.cash_balance}
                    note={`Bill ${v.patient_id || ""}`.trim()}
                    patientName={v.patient_name}
                    patientMobile={v.mobile}
                    label={`Collect ₹${Math.round(v.cash_balance)} via GPay`}
                    variant="default"
                    size="sm"
                    testId="vd-gpay-qr"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                    onMarkPaid={async ({ gpay, cash }) => {
                      const res = await recordPayment(id, { gpay, cash, source: "visit_detail" });
                      qc.invalidateQueries({ queryKey: ["visit", id] });
                      qc.invalidateQueries({ queryKey: ["visit-wa", id] });
                      // Auto-open Bill WhatsApp as the natural next step
                      if (res?.bill_wa_link) {
                        window.open(res.bill_wa_link, "_blank", "noopener,noreferrer");
                        // Also flip the Bill sent flag so status advances
                        markSent(id, "bill").catch(() => {});
                      }
                    }}
                  />
                </div>
              ) : null}
            </div>
            <div className="border-t border-slate-100 pt-4">
              <div className="metric-label">RC (Tentative)</div>
              <div className="text-lg font-bold text-sky-700 mt-1 flex items-center gap-1">
                <IndianRupee className="w-4 h-4" /> {inr(v.tentative_rc)}
              </div>
            </div>
          </div>
        </aside>

        {/* Right: tabs */}
        <div className="lg:col-span-3">
          <Tabs defaultValue="overview" className="w-full" data-testid="visit-tabs">
            <TabsList className="bg-white border border-slate-200 h-auto p-1">
              <TabsTrigger value="overview" className="px-4 py-2" data-testid="tab-overview">Overview</TabsTrigger>
              <TabsTrigger value="reports" className="px-4 py-2" data-testid="tab-reports">Reports</TabsTrigger>
              <TabsTrigger value="whatsapp" className="px-4 py-2" data-testid="tab-whatsapp">WhatsApp Links</TabsTrigger>
              <TabsTrigger value="documents" className="px-4 py-2" data-testid="tab-documents">Bill & ECG PDF</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="mt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card title="Tests">
                  <table className="w-full text-sm">
                    <tbody>
                      {(v.tests || []).map((t, i) => (
                        <tr key={i} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 text-slate-500">{i + 1}</td>
                          <td className="py-2 text-slate-800 font-medium">{t.name}</td>
                          <td className="py-2"><span className="pill pill-muted">{t.type}</span></td>
                          <td className="py-2 text-right tabular-nums font-semibold">{inr(t.price)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
                <Card title="Clinical">
                  <dl className="text-sm space-y-2">
                    <Field label="LMP" value={v.lmp} />
                    <Field label="Known case of" value={v.known_case_of} />
                    <Field label="Seen" value={v.seen} />
                    <Field label="Advice" value={v.advice} />
                    <Field label="Staff" value={v.staff} />
                    <Field label="Account" value={v.account} />
                    <Field label="Next Appointment" value={v.next_appointment_date} />
                    <Field label="Reason" value={v.next_appointment_reason} />
                    <Field label="Next ANC" value={v.next_anc_date} />
                    <Field label="Next Consultation" value={v.next_con_date} />
                  </dl>
                </Card>
                <Card title="Category Charges" wide>
                  <div className="grid grid-cols-3 gap-3 text-sm">
                    {[
                      ["Routine", v.routine_charges],
                      ["Special", v.special_charges],
                      ["USG", v.usg_charges],
                      ["X-Ray", v.xray_charges],
                      ["ECG", v.ecg_charges],
                      ["Doppler", v.doppler_charges],
                      ["Cardiac", v.cardiac_charges],
                      ["Consultation", v.con_charges],
                      ["HSG", v.hsg_charges],
                    ].map(([k, val]) => (
                      <div key={k} className="border border-slate-100 rounded-md p-3">
                        <div className="metric-label">{k}</div>
                        <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{inr(val)}</div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="reports" className="mt-4 space-y-4">
              {(() => {
                const hasX = (v.tests || []).some((t) => t.type === "X-Ray");
                const hasU = (v.tests || []).some((t) => t.type === "USG");
                const hasE = (v.tests || []).some((t) => t.type === "ECG");
                if (!hasX && !hasU && !hasE) {
                  return (
                    <Card title="Reports">
                      <div className="text-sm text-slate-500 text-center py-6">
                        No X-Ray / USG / ECG tests were ordered in this visit — no reports needed.
                      </div>
                    </Card>
                  );
                }
                return (
                  <>
                    {hasX ? <ReportEditor visitId={id} field="xray_report" label="X-Ray Report" value={v.xray_report} testId="report-xray" /> : null}
                    {hasU ? <ReportEditor visitId={id} field="usg_report" label="USG Report" value={v.usg_report} testId="report-usg" /> : null}
                    {hasE ? <ReportEditor visitId={id} field="ecg_findings" label="ECG Findings" value={v.ecg_findings} testId="report-ecg" /> : null}
                    <div className="text-xs text-slate-500">Paste or type the report and click <b>Save</b>. New visits start with these fields blank; auto-status upgrades to Completed when balance = 0 and every ordered test-type has its report filled.</div>
                  </>
                );
              })()}
            </TabsContent>

            <TabsContent value="whatsapp" className="mt-4">
              <Card title="Click-to-chat WhatsApp links">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <WaLink label="Welcome (Patient)" href={wa?.patient_welcome} testId="wa-welcome" kind="welcome" sentAt={sf.welcome} onMark={onMark} onUnmark={onUnmark} />
                  <WaLink label="Bill (Patient)" href={wa?.patient_bill} testId="wa-bill" kind="bill" sentAt={sf.bill} onMark={onMark} onUnmark={onUnmark} />
                  <WaLink label="Review (Patient)" href={wa?.patient_review} testId="wa-review" kind="review" sentAt={sf.review} onMark={onMark} onUnmark={onUnmark} />
                  <WaLink label="Appointment (Patient)" href={wa?.patient_appointment} testId="wa-appt" kind="appointment" sentAt={sf.appointment} onMark={onMark} onUnmark={onUnmark} />
                  <WaLink label="X-Ray Report (Doctor)" href={wa?.doctor_xray} testId="wa-xray" kind="doctor_xray" sentAt={sf.doctor_xray} onMark={onMark} onUnmark={onUnmark} />
                  <WaLink label="USG Report (Doctor)" href={wa?.doctor_usg} testId="wa-usg" kind="doctor_usg" sentAt={sf.doctor_usg} onMark={onMark} onUnmark={onUnmark} />
                  <WaLink label="ECG Report (Doctor)" href={wa?.doctor_ecg} testId="wa-ecg" kind="doctor_ecg" sentAt={sf.doctor_ecg} onMark={onMark} onUnmark={onUnmark} />
                </div>
                <div className="text-xs text-slate-500 mt-3">Click "Send &amp; mark" to open WhatsApp with the message pre-filled AND record it as sent. Individual "Mark sent" is available if you sent it another way.</div>
              </Card>
            </TabsContent>

            <TabsContent value="documents" className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card title="Bill">
                <div className="flex items-center gap-2 mb-3">
                  <Button asChild data-testid="doc-bill-download" className="bg-slate-900 hover:bg-slate-800">
                    <a href={billPdfUrl(id)} target="_blank" rel="noreferrer" download><Download className="w-4 h-4 mr-2" /> Download PDF</a>
                  </Button>
                  <Button variant="outline" asChild data-testid="doc-bill-view">
                    <a href={billPdfUrl(id)} target="_blank" rel="noreferrer"><FileText className="w-4 h-4 mr-2" /> Preview</a>
                  </Button>
                </div>
                <iframe title="Bill PDF" src={billPdfUrl(id)} className="w-full h-[520px] rounded-md border border-slate-200" />
              </Card>
              <Card title="ECG Report">
                {(v.ecg_findings || (v.tests || []).some((t) => t.type === "ECG")) ? (
                  <>
                    <div className="flex items-center gap-2 mb-3">
                      <Button asChild data-testid="doc-ecg-download" className="bg-slate-900 hover:bg-slate-800">
                        <a href={ecgPdfUrl(id)} target="_blank" rel="noreferrer" download><Download className="w-4 h-4 mr-2" /> Download PDF</a>
                      </Button>
                      <Button variant="outline" asChild data-testid="doc-ecg-view">
                        <a href={ecgPdfUrl(id)} target="_blank" rel="noreferrer"><FileText className="w-4 h-4 mr-2" /> Preview</a>
                      </Button>
                    </div>
                    <iframe title="ECG PDF" src={ecgPdfUrl(id)} className="w-full h-[520px] rounded-md border border-slate-200" />
                  </>
                ) : (
                  <div className="text-sm text-slate-500 text-center py-12 border border-dashed border-slate-200 rounded-md">
                    Not applicable. Add an ECG test or fill ECG findings to enable.
                  </div>
                )}
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </Layout>
  );
}

function Card({ title, children, wide }) {
  return (
    <div className={`card-clinical p-5 ${wide ? "md:col-span-2" : ""}`}>
      <div className="metric-label mb-3">{title}</div>
      {children}
    </div>
  );
}
function Row({ k, v, bold, accent }) {
  return (
    <div className="flex items-center justify-between">
      <div className="text-xs uppercase tracking-wider text-slate-500">{k}</div>
      <div className={`tabular-nums ${bold ? "font-bold" : ""} ${accent || "text-slate-800"}`}>{v}</div>
    </div>
  );
}
function Field({ label, value }) {
  return (
    <div className="flex items-baseline gap-3 border-b border-slate-100 last:border-0 py-1">
      <dt className="text-xs uppercase tracking-wider text-slate-500 w-40 shrink-0">{label}</dt>
      <dd className="text-slate-800">{value || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}
function Pre({ value }) {
  return (
    <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 leading-relaxed">
      {value || <span className="text-slate-400">Not yet reported.</span>}
    </pre>
  );
}

function ReportEditor({ visitId, field, label, value, testId }) {
  const qc = useQueryClient();
  const [text, setText] = useState(value || "");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setText(value || "");
    setDirty(false);
  }, [value, visitId]);

  const onChange = (e) => {
    setText(e.target.value);
    setDirty((e.target.value || "") !== (value || ""));
  };

  const save = async () => {
    setSaving(true);
    try {
      await updateVisit(visitId, { [field]: text });
      toast.success(`${label} saved`);
      qc.invalidateQueries({ queryKey: ["visit", visitId] });
      qc.invalidateQueries({ queryKey: ["visit-wa", visitId] });
      setDirty(false);
    } catch (e) {
      toast.error(`Failed to save ${label}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card-clinical p-5" data-testid={testId}>
      <div className="flex items-center justify-between mb-3">
        <div className="metric-label">{label}</div>
        <div className="flex items-center gap-2">
          {dirty ? <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Unsaved</span> : null}
          <Button size="sm" onClick={save} disabled={!dirty || saving} data-testid={`${testId}-save`} className="bg-slate-900 hover:bg-slate-800 disabled:opacity-50">
            <Save className="w-4 h-4 mr-1.5" /> {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
      <Textarea
        rows={8}
        data-testid={`${testId}-textarea`}
        value={text}
        onChange={onChange}
        placeholder={`Paste or type ${label.toLowerCase()} here…`}
        className="font-sans text-sm leading-relaxed"
      />
    </div>
  );
}
function WaLink({ label, href, testId, kind, sentAt, onMark, onUnmark }) {
  const enabled = !!href;
  const sent = !!sentAt;
  const openAndMark = async (e) => {
    e.preventDefault();
    if (!enabled) return;
    window.open(href, "_blank", "noopener,noreferrer");
    if (!sent && kind && onMark) onMark(kind);
  };
  return (
    <div
      data-testid={testId}
      className={`flex items-start justify-between gap-3 p-4 rounded-md border transition-colors ${
        sent
          ? "border-emerald-300 bg-emerald-50/60"
          : enabled
          ? "border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40"
          : "border-slate-100 bg-slate-50 opacity-60"
      }`}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <div className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${sent ? "bg-emerald-600 text-white" : enabled ? "bg-emerald-600 text-white" : "bg-slate-300 text-white"}`}>
          {sent ? <CheckCircle2 className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-800 flex items-center gap-2">
            {label}
            {sent ? <span className="pill pill-completed">Sent</span> : null}
          </div>
          <div className="text-xs text-slate-500 truncate">
            {sent
              ? `Sent ${new Date(sentAt).toLocaleString()}`
              : enabled
              ? "Not sent yet"
              : "Not available (missing mobile / report)"}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {enabled ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            onClick={openAndMark}
            data-testid={`${testId}-send`}
            className={`text-xs font-semibold px-3 py-1.5 rounded-md ${sent ? "bg-white text-emerald-700 border border-emerald-300" : "bg-emerald-600 text-white hover:bg-emerald-700"} transition-colors`}
          >
            {sent ? "Open again" : "Send & mark"}
          </a>
        ) : null}
        {sent && onUnmark ? (
          <Button size="icon" variant="ghost" data-testid={`${testId}-reset`} onClick={() => onUnmark(kind)} title="Reset sent">
            <RotateCcw className="w-4 h-4" />
          </Button>
        ) : enabled && onMark ? (
          <Button size="icon" variant="ghost" data-testid={`${testId}-mark`} onClick={() => onMark(kind)} title="Mark sent (no open)">
            <CheckCircle2 className="w-4 h-4" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
