import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ancFollowups, getVisit, updateVisit } from "@/lib/api";
import Layout, { PageHeader } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MessageCircle, Calendar, AlertCircle, Baby, EyeOff, Eye, FileText, ExternalLink, AlertTriangle, Pencil, Save, X } from "lucide-react";
import { toast } from "sonner";

function fmt(d) {
  if (!d) return "";
  try {
    const dt = new Date(d + "T00:00:00");
    return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return d;
  }
}

// Obstetric red-flag phrases — any match prompts staff to double-check
// before sending the ANC follow-up reminder.
const RED_FLAG_PATTERNS = [
  { rx: /\bIUGR\b/i, label: "IUGR" },
  { rx: /intrauterine\s+growth\s+restriction/i, label: "IUGR" },
  { rx: /no\s+cardiac\s+activity/i, label: "No cardiac activity" },
  { rx: /(fetal|foetal)\s+(heart|cardiac)\s+(absent|not\s+seen|not\s+detected)/i, label: "No fetal heart" },
  { rx: /\bFHR\s*(absent|nil|not\s+detected)/i, label: "FHR absent" },
  { rx: /missed\s+(abortion|miscarriage)/i, label: "Missed abortion" },
  { rx: /spontaneous\s+abortion/i, label: "Spontaneous abortion" },
  { rx: /blighted\s+ovum/i, label: "Blighted ovum" },
  { rx: /empty\s+sac/i, label: "Empty sac" },
  { rx: /no\s+(fetal|foetal)\s+pole/i, label: "No fetal pole" },
  { rx: /anomal(y|ies|ous)/i, label: "Anomaly" },
  { rx: /cystic\s+hygroma/i, label: "Cystic hygroma" },
  { rx: /hydrops/i, label: "Hydrops" },
  { rx: /oligohydramnios/i, label: "Oligohydramnios" },
  { rx: /polyhydramnios/i, label: "Polyhydramnios" },
  { rx: /placenta\s+previa/i, label: "Placenta previa" },
  { rx: /placental\s+abruption/i, label: "Abruption" },
  { rx: /increased\s+(NT|nuchal)/i, label: "Increased NT" },
  { rx: /\babnormal\b/i, label: "Abnormal" },
];

function detectRedFlags(text) {
  if (!text || typeof text !== "string") return [];
  const found = new Set();
  for (const { rx, label } of RED_FLAG_PATTERNS) {
    if (rx.test(text)) found.add(label);
  }
  return Array.from(found);
}

function ReportBlock({ label, body, testId, editable = false, onSave = null }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(body || "");
  const [saving, setSaving] = useState(false);

  const hasBody = body && String(body).trim().length > 0;

  const startEdit = () => {
    setDraft(body || "");
    setEditing(true);
  };
  const cancelEdit = () => {
    setEditing(false);
    setDraft(body || "");
  };
  const save = async () => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(draft);
      toast.success(`${label} saved`);
      setEditing(false);
    } catch (e) {
      toast.error(e?.response?.data?.detail || e?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid={testId}>
      <div className="flex items-center justify-between mb-1">
        <div className="text-[11px] uppercase tracking-wide font-semibold text-slate-500">{label}</div>
        {editable && !editing ? (
          <button
            type="button"
            onClick={startEdit}
            data-testid={`${testId}-edit`}
            className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1"
          >
            <Pencil className="w-3 h-3" /> Edit
          </button>
        ) : null}
      </div>
      {editing ? (
        <div className="space-y-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={8}
            data-testid={`${testId}-textarea`}
            className="text-xs font-mono bg-white"
            placeholder={`Enter ${label.toLowerCase()}…`}
          />
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={cancelEdit} disabled={saving} data-testid={`${testId}-cancel`}>
              <X className="w-3.5 h-3.5 mr-1.5" /> Cancel
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={saving} data-testid={`${testId}-save`} className="bg-sky-700 hover:bg-sky-800 text-white">
              <Save className="w-3.5 h-3.5 mr-1.5" /> {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      ) : hasBody ? (
        <pre className="text-xs text-slate-800 whitespace-pre-wrap font-sans bg-slate-50 border border-slate-200 rounded-md p-3 leading-relaxed">
          {body}
        </pre>
      ) : (
        <div className="text-xs text-slate-400 italic bg-slate-50 border border-dashed border-slate-200 rounded-md p-3">
          Not recorded
        </div>
      )}
    </div>
  );
}

function ANCPreviewModal({ open, onOpenChange, item }) {
  const qc = useQueryClient();
  const enabled = !!(open && item?.id);
  const { data: v, isLoading } = useQuery({
    queryKey: ["visit", item?.id, "anc-preview"],
    queryFn: () => getVisit(item.id),
    enabled,
  });

  const [markingAdvice, setMarkingAdvice] = useState(false);

  if (!item) return null;

  const testNames = (v?.tests || []).map((t) => t?.name).filter(Boolean).join(", ");
  const flags = detectRedFlags(v?.usg_report || "");
  const hasFlags = flags.length > 0;
  const advice = String(v?.advice || "");
  const adviceHasAbnormal = /\babnormal\b/i.test(advice);
  const adviceHasDND = /\bdnd\b/i.test(advice);

  const appendToAdvice = async (tag) => {
    if (!v) return;
    setMarkingAdvice(true);
    try {
      const cur = advice.trim();
      const next = cur ? `${cur}, ${tag}` : tag;
      await updateVisit(item.id, { advice: next });
      toast.success(`Marked as ${tag} — visit will be excluded from ANC reminders`);
      // Invalidate the modal's visit query AND the ANC list so exclusions
      // refresh, then close the modal (this row will disappear on refetch).
      await qc.invalidateQueries({ queryKey: ["visit", item.id, "anc-preview"] });
      await qc.invalidateQueries({ queryKey: ["anc"] });
      onOpenChange(false);
    } catch (e) {
      toast.error(e?.response?.data?.detail || e?.message || `Failed to mark ${tag}`);
    } finally {
      setMarkingAdvice(false);
    }
  };

  const saveUsg = async (text) => {
    await updateVisit(item.id, { usg_report: text });
    await qc.invalidateQueries({ queryKey: ["visit", item.id, "anc-preview"] });
    await qc.invalidateQueries({ queryKey: ["visit", item.id] });
  };
  const saveXray = async (text) => {
    await updateVisit(item.id, { xray_report: text });
    await qc.invalidateQueries({ queryKey: ["visit", item.id, "anc-preview"] });
    await qc.invalidateQueries({ queryKey: ["visit", item.id] });
  };
  const saveEcg = async (text) => {
    await updateVisit(item.id, { ecg_findings: text });
    await qc.invalidateQueries({ queryKey: ["visit", item.id, "anc-preview"] });
    await qc.invalidateQueries({ queryKey: ["visit", item.id] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px] max-h-[85vh] overflow-y-auto" data-testid="anc-preview-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-700" />
            Verify before sending — {item.patient_name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Header meta */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs bg-sky-50/60 border border-sky-100 rounded-md p-3">
            <div><span className="text-slate-500">Mobile:</span> <span className="font-medium text-slate-800">{item.mobile || "—"}</span></div>
            <div><span className="text-slate-500">Doctor:</span> <span className="font-medium text-slate-800">{item.doctor_name || "—"}</span></div>
            <div><span className="text-slate-500">LMP:</span> <span className="font-medium text-slate-800">{v?.lmp || item.lmp || "—"}</span></div>
            <div><span className="text-slate-500">Known Case Of:</span> <span className="font-medium text-slate-800">{v?.known_case_of || "—"}</span></div>
            <div className="col-span-2"><span className="text-slate-500">Last scan (this visit):</span> <span className="font-medium text-slate-800">{testNames || item.current_tests || "—"}</span></div>
            <div className="col-span-2"><span className="text-slate-500">Advice / Notes:</span> <span className="font-medium text-slate-800">{v?.advice || "—"}</span></div>
          </div>

          {/* Next scan callout */}
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-emerald-700/80 font-semibold">Next ANC Scan</div>
              <div className="text-sm font-bold text-emerald-900">{item.next_scan}</div>
            </div>
            <div className="text-right">
              <div className="text-[11px] uppercase tracking-wide text-emerald-700/80 font-semibold">Due</div>
              <div className="text-sm font-bold text-emerald-900 tabular-nums">{item.next_anc_date}</div>
              {item.label ? <div className="text-[10px] text-emerald-700">{item.label}</div> : null}
            </div>
          </div>

          {/* Red-flag banner */}
          {hasFlags ? (
            <div
              className="rounded-md border border-rose-300 bg-rose-50 p-3.5"
              role="alert"
              data-testid="anc-preview-redflags"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-rose-900">
                    Red-flag phrase{flags.length > 1 ? "s" : ""} detected in USG report
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5" data-testid="anc-preview-redflag-tags">
                    {flags.map((f) => (
                      <span
                        key={f}
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-rose-100 text-rose-800 border border-rose-200"
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                  <div className="text-xs text-rose-800/90 mt-2 leading-relaxed">
                    Please double-check with the doctor before sending. If this visit should NOT
                    receive an ANC reminder, mark it below — the visit will be silently
                    excluded from future reminders.
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => appendToAdvice("Abnormal")}
                      disabled={markingAdvice || adviceHasAbnormal}
                      data-testid="anc-preview-mark-abnormal"
                      className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-60"
                    >
                      {adviceHasAbnormal ? "✓ Already Abnormal" : "Mark as Abnormal"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => appendToAdvice("DND")}
                      disabled={markingAdvice || adviceHasDND}
                      data-testid="anc-preview-mark-dnd"
                      className="h-8 text-xs border-slate-400 text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                    >
                      {adviceHasDND ? "✓ Already DND" : "Mark as DND"}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Report bodies */}
          {isLoading ? (
            <div className="text-sm text-slate-500 text-center py-6">Loading report…</div>
          ) : (
            <div className="space-y-3">
              <ReportBlock label="USG Report" body={v?.usg_report} testId="anc-preview-usg" editable onSave={saveUsg} />
              {(v?.xray_report && String(v.xray_report).trim()) ? (
                <ReportBlock label="X-Ray Report" body={v.xray_report} testId="anc-preview-xray" editable onSave={saveXray} />
              ) : null}
              {(v?.ecg_findings && String(v.ecg_findings).trim()) ? (
                <ReportBlock label="ECG Findings" body={v.ecg_findings} testId="anc-preview-ecg" editable onSave={saveEcg} />
              ) : null}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <Link
              to={`/visits/${item.id}`}
              className="inline-flex items-center gap-1.5 text-xs text-sky-700 hover:text-sky-900 font-semibold"
              data-testid="anc-preview-open-visit"
            >
              Open full visit <ExternalLink className="w-3 h-3" />
            </Link>
            {item.wa_link ? (
              <a
                href={item.wa_link}
                target="_blank"
                rel="noreferrer"
                data-testid="anc-preview-wa"
                onClick={() => onOpenChange(false)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-white text-sm font-semibold transition-colors ${
                  hasFlags ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                <MessageCircle className="w-4 h-4" />
                {hasFlags ? "Send anyway (reviewed)" : "Confirmed — Send WhatsApp"}
              </a>
            ) : (
              <span className="text-xs text-slate-400">No mobile on file</span>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, items, tone, icon: Icon, testId, onPreview }) {
  return (
    <div className="card-clinical" data-testid={testId}>
      <div className={`px-5 py-4 border-b border-slate-100 flex items-center justify-between ${tone}`}>
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4" />
          <div className="text-sm font-bold tracking-wide">{title}</div>
        </div>
        <div className="text-xs font-semibold">{items.length}</div>
      </div>
      {items.length === 0 ? (
        <div className="p-6 text-sm text-slate-500 text-center">No follow-ups in this window.</div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((it) => (
            <li key={`${it.id}-${it.next_scan}`} className="p-4 flex items-start gap-3">
              <button
                type="button"
                onClick={() => onPreview(it)}
                data-testid={`anc-row-preview-${it.id}`}
                className="flex-1 min-w-0 text-left group cursor-pointer"
                title="Click to review USG report before sending"
              >
                <div className="text-sm font-semibold text-slate-900 group-hover:text-sky-700 transition-colors">
                  {it.patient_name}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {it.mobile}{it.doctor_name ? ` · Dr ${it.doctor_name}` : ""}
                </div>
                <div className="text-xs mt-1 text-slate-700">
                  <span className="font-semibold text-slate-800">Next:</span> {it.next_scan}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Due <span className="font-medium text-slate-700">{fmt(it.next_anc_date)}</span>
                  {it.label ? <> · <span className="text-slate-500">{it.label}</span></> : null}
                </div>
                <div className="text-[10px] text-sky-600 opacity-0 group-hover:opacity-100 transition-opacity mt-1 flex items-center gap-1">
                  <FileText className="w-3 h-3" /> click to review USG report
                </div>
              </button>
              {it.wa_link ? (
                <a
                  href={it.wa_link}
                  target="_blank"
                  rel="noreferrer"
                  data-testid={`anc-wa-${it.id}`}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" /> WhatsApp
                </a>
              ) : (
                <span className="text-xs text-slate-400">No mobile</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReasonBadge({ reason }) {
  const styles = {
    "Bhabha (MTP)": "bg-rose-50 text-rose-700 border-rose-200",
    "DND": "bg-slate-100 text-slate-700 border-slate-200",
    "Abnormal": "bg-amber-50 text-amber-800 border-amber-200",
  };
  const cls = styles[reason] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide border ${cls}`}>
      {reason}
    </span>
  );
}

export default function ANC() {
  const [showExcluded, setShowExcluded] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const { data, isLoading } = useQuery({
    queryKey: ["anc", { include_excluded: showExcluded }],
    queryFn: () => ancFollowups(showExcluded),
    keepPreviousData: true,
  });
  const today = data?.today || [];
  const upcoming = data?.upcoming || [];
  const overdue = data?.overdue || data?.missed || [];
  const win = data?.window;
  const exc = data?.exclusions || { bhabha_mtp: 0, dnd_or_abnormal: 0 };
  const excludedList = data?.excluded || [];
  const totalExcluded = (exc.bhabha_mtp || 0) + (exc.dnd_or_abnormal || 0);

  return (
    <Layout>
      <PageHeader
        title="ANC Follow-ups"
        subtitle="Automatically computed from LMP + last scan · window: past 7 days ↔ next 7 days · 1-click Marathi WhatsApp reminders"
        testId="anc-header"
      />
      <div className="p-8" data-testid="anc-page">
        {isLoading ? (
          <div className="text-slate-500">Loading follow-ups…</div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Section title="Overdue (past 7 days)" items={overdue} icon={AlertCircle} tone="bg-rose-50 text-rose-900" testId="anc-section-overdue" onPreview={setPreviewItem} />
              <Section title="Due Today" items={today} icon={Baby} tone="bg-sky-50 text-sky-900" testId="anc-section-today" onPreview={setPreviewItem} />
              <Section title="Upcoming (next 7 days)" items={upcoming} icon={Calendar} tone="bg-amber-50 text-amber-900" testId="anc-section-upcoming" onPreview={setPreviewItem} />
            </div>

            <ANCPreviewModal
              open={!!previewItem}
              onOpenChange={(o) => { if (!o) setPreviewItem(null); }}
              item={previewItem}
            />

            {/* Exclusions footer */}
            {totalExcluded > 0 ? (
              <div className="mt-6 flex items-center justify-between flex-wrap gap-3" data-testid="anc-exclusions-footer">
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>
                    {exc.bhabha_mtp || 0} Bhabha MTP · {exc.dnd_or_abnormal || 0} DND / Abnormal
                    <span className="text-slate-400"> — hidden from reminders</span>
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowExcluded((s) => !s)}
                  data-testid="anc-toggle-excluded"
                  className="text-xs"
                >
                  {showExcluded ? (
                    <><EyeOff className="w-3.5 h-3.5 mr-1.5" /> Hide excluded list</>
                  ) : (
                    <><Eye className="w-3.5 h-3.5 mr-1.5" /> Show excluded list ({totalExcluded})</>
                  )}
                </Button>
              </div>
            ) : null}

            {/* Excluded audit list */}
            {showExcluded && excludedList.length > 0 ? (
              <div className="mt-4 card-clinical" data-testid="anc-excluded-list">
                <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                  <div className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                    <EyeOff className="w-4 h-4 text-slate-500" />
                    Excluded from ANC reminders ({excludedList.length} in ±7-day window)
                  </div>
                  <div className="text-[11px] text-slate-500">Audit view — no messages sent</div>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 bg-slate-50/60 border-b border-slate-100">
                      <th className="px-5 py-2 font-semibold">Patient</th>
                      <th className="px-3 py-2 font-semibold">Mobile</th>
                      <th className="px-3 py-2 font-semibold">Doctor</th>
                      <th className="px-3 py-2 font-semibold">Reason</th>
                      <th className="px-3 py-2 font-semibold">Advice / Notes</th>
                      <th className="px-3 py-2 font-semibold">Next Scan</th>
                      <th className="px-5 py-2 font-semibold">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {excludedList.map((it) => (
                      <tr key={it.id} className="border-b border-slate-100 last:border-0" data-testid={`anc-excl-row-${it.id}`}>
                        <td className="px-5 py-2.5">
                          <Link to={`/visits/${it.id}`} className="font-medium text-slate-800 hover:text-sky-700">
                            {it.patient_name}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{it.mobile || "—"}</td>
                        <td className="px-3 py-2.5 text-slate-600">{it.doctor_name || "—"}</td>
                        <td className="px-3 py-2.5"><ReasonBadge reason={it.reason} /></td>
                        <td className="px-3 py-2.5 text-slate-500 max-w-[240px] truncate" title={`${it.advice || ""} ${it.known_case_of || ""}`.trim()}>
                          {(it.advice || it.known_case_of || "—")}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{it.next_scan || "—"}</td>
                        <td className="px-5 py-2.5 text-slate-600 whitespace-nowrap">{fmt(it.next_anc_date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : showExcluded && excludedList.length === 0 ? (
              <div className="mt-4 card-clinical p-6 text-sm text-slate-500 text-center" data-testid="anc-excluded-empty">
                No excluded visits with a follow-up date inside the ±7-day window.
              </div>
            ) : null}

            <div className="mt-6 text-xs text-slate-500 leading-relaxed" data-testid="anc-legend">
              <div className="font-semibold text-slate-700 mb-1">How this list is built (no Google Sheets required):</div>
              <ul className="list-disc pl-4 space-y-0.5">
                <li><strong>USG Early Pregnancy</strong> → NT Scan (12-14 Weeks) at LMP + 12 weeks</li>
                <li><strong>USG Nuchal Scan (NT)</strong> → TIFFA Scan (18-20 Weeks) at LMP + 19 weeks</li>
                <li><strong>USG Anomaly Scan</strong> → Growth Scan (28-32 Weeks) at LMP + 28 weeks</li>
                <li><strong>USG Growth Scan</strong> → Routine / Doppler Scan (32-36 Weeks) at LMP + 36 weeks</li>
              </ul>
              <div className="mt-2 text-slate-500">
                Excluded from reminders: doctor = <strong>Bhabha</strong> (MTP) or advice contains <strong>DND</strong> / <strong>Abnormal</strong>.
                {win ? <> · Window <strong>{fmt(win.from)}</strong> → <strong>{fmt(win.to)}</strong>.</> : null}
              </div>
            </div>
          </>
        )}
      </div>
    </Layout>
  );
}
