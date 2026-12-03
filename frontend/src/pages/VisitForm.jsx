import React, { useState, useMemo, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { listTests, listFrequentTests, listDoctors, createVisit, updateVisit, getVisit, inr } from "@/lib/api";
import Layout, { PageHeader } from "@/components/Layout";
import { GPayQRButton } from "@/components/GPayQR";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty, CommandGroup } from "@/components/ui/command";
import { X, Plus, Save } from "lucide-react";
import { toast } from "sonner";

const initialForm = {
  patient_name: "", sex: "F", age: "", dob: "", mobile: "", email: "",
  doctor_name: "", doctor_mobile: "",
  date: "", time: "",
  tests: [], discount: 0, gpay: 0, cash_given: 0,
  lmp: "", known_case_of: "", seen: "", advice: "", staff: "", account: "Cash",
  next_appointment_date: "", next_appointment_reason: "",
  next_anc_date: "", next_con_date: "",
  xray_report: "", usg_report: "", ecg_findings: "",
  notes: "",
};

const TYPES = ["Routine","Special","USG","X-Ray","ECG","Cardiac","Doppler","Consultation","HSG"];

export default function VisitForm() {
  const nav = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);

  const { data: tests = [] } = useQuery({ queryKey: ["tests-all"], queryFn: () => listTests() });
  const { data: frequent = [] } = useQuery({
    queryKey: ["tests-frequent"],
    queryFn: () => listFrequentTests(20, 90),
    staleTime: 60_000,
  });
  const { data: doctors = [] } = useQuery({ queryKey: ["doctors-all"], queryFn: () => listDoctors() });
  const { data: existing } = useQuery({
    queryKey: ["visit", id],
    queryFn: () => getVisit(id),
    enabled: isEdit,
  });

  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);
  const [testPickerOpen, setTestPickerOpen] = useState(false);

  useEffect(() => {
    if (existing) {
      setForm({ ...initialForm, ...existing, tests: existing.tests || [] });
    }
  }, [existing]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const totals = useMemo(() => {
    const testTotal = (form.tests || []).reduce((a, t) => a + Number(t.price || 0), 0);
    const payable = Math.max(0, testTotal - Number(form.discount || 0));
    const collected = Number(form.gpay || 0) + Number(form.cash_given || 0);
    const balance = Math.max(0, payable - collected);
    return { testTotal, payable, collected, balance };
  }, [form.tests, form.discount, form.gpay, form.cash_given]);

  const addTest = (t) => {
    if (form.tests.some((x) => x.name === t.name)) {
      toast.info(`${t.name} already added`);
      return;
    }
    set("tests", [...form.tests, { name: t.name, price: Number(t.price || 0), type: t.type || "Other", code: t.code || "" }]);
  };
  const removeTest = (i) => set("tests", form.tests.filter((_, idx) => idx !== i));
  const updateTestPrice = (i, price) => {
    const copy = [...form.tests];
    copy[i] = { ...copy[i], price: Number(price || 0) };
    set("tests", copy);
  };

  const onDoctorSelect = (name) => {
    const d = doctors.find((x) => x.name === name);
    set("doctor_name", name);
    if (d) set("doctor_mobile", d.mobile || "");
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.patient_name) { toast.error("Patient name is required"); return; }
    if (!form.tests.length) { toast.error("Please add at least one test"); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        age: form.age === "" ? null : Number(form.age),
        discount: Number(form.discount || 0),
        gpay: Number(form.gpay || 0),
        cash_given: Number(form.cash_given || 0),
      };
      let res;
      if (isEdit) {
        res = await updateVisit(id, payload);
        toast.success("Visit updated");
      } else {
        res = await createVisit(payload);
        toast.success("Visit registered");
      }
      nav(`/visits/${res.id}`);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout>
      <PageHeader
        title={isEdit ? "Edit Visit" : "New Visit"}
        subtitle={isEdit ? existing?.patient_id : "Register a patient, add tests & compute totals live"}
        testId="visitform-header"
        right={
          <>
            <Button variant="outline" data-testid="visitform-cancel" onClick={() => nav(-1)}>Cancel</Button>
            <Button data-testid="visitform-save" onClick={submit} disabled={saving} className="bg-slate-900 hover:bg-slate-800">
              <Save className="w-4 h-4 mr-2" /> {saving ? "Saving…" : (isEdit ? "Update Visit" : "Register Visit")}
            </Button>
          </>
        }
      />
      <form onSubmit={submit} className="p-8 space-y-6" data-testid="visit-form">
        {/* Patient */}
        <section className="card-clinical p-6">
          <SectionTitle title="Patient Details" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Patient Name*"><Input required data-testid="vf-patient-name" value={form.patient_name} onChange={(e) => set("patient_name", e.target.value)} /></Field>
            <Field label="Sex">
              <Select value={form.sex} onValueChange={(v) => set("sex", v)}>
                <SelectTrigger data-testid="vf-sex"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="F">Female</SelectItem>
                  <SelectItem value="M">Male</SelectItem>
                  <SelectItem value="ND">Not disclosed</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Age (yrs)"><Input type="number" min="0" data-testid="vf-age" value={form.age} onChange={(e) => set("age", e.target.value)} /></Field>
            <Field label="Mobile"><Input data-testid="vf-mobile" value={form.mobile} onChange={(e) => set("mobile", e.target.value)} /></Field>
            <Field label="Email"><Input type="email" data-testid="vf-email" value={form.email} onChange={(e) => set("email", e.target.value)} /></Field>
            <Field label="DOB"><Input type="date" data-testid="vf-dob" value={form.dob} onChange={(e) => set("dob", e.target.value)} /></Field>
            <Field label="Visit Date"><Input type="date" data-testid="vf-date" value={form.date} onChange={(e) => set("date", e.target.value)} /></Field>
            <Field label="Visit Time"><Input type="time" data-testid="vf-time" value={form.time?.slice(0,5) || ""} onChange={(e) => set("time", e.target.value + ":00")} /></Field>
            <Field label="Staff"><Input data-testid="vf-staff" value={form.staff} onChange={(e) => set("staff", e.target.value)} /></Field>
          </div>
        </section>

        {/* Doctor */}
        <section className="card-clinical p-6">
          <SectionTitle title="Referring Doctor" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Doctor Name">
              <Select value={form.doctor_name} onValueChange={onDoctorSelect}>
                <SelectTrigger data-testid="vf-doctor"><SelectValue placeholder="Select doctor…" /></SelectTrigger>
                <SelectContent className="max-h-72">
                  {doctors.map((d) => <SelectItem key={d.id} value={d.name}>{d.name}{!d.rc_eligible ? " · (No RC)" : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Doctor Mobile"><Input data-testid="vf-doctor-mobile" value={form.doctor_mobile} onChange={(e) => set("doctor_mobile", e.target.value)} /></Field>
            <Field label="Account (Cash / LLP / etc)"><Input data-testid="vf-account" value={form.account} onChange={(e) => set("account", e.target.value)} /></Field>
          </div>
        </section>

        {/* Tests */}
        <section className="card-clinical p-6">
          <div className="flex items-center justify-between mb-4">
            <SectionTitle title="Tests & Charges" noMargin />
            <Popover open={testPickerOpen} onOpenChange={setTestPickerOpen}>
              <PopoverTrigger asChild>
                <Button type="button" data-testid="vf-add-test" size="sm" className="bg-sky-700 hover:bg-sky-800">
                  <Plus className="w-4 h-4 mr-1.5" /> Add Test
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[460px] p-0" align="end">
                <Command
                  filter={(value, search) => {
                    // Custom filter: match on name OR type
                    if (!search) return 1;
                    return value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
                  }}
                >
                  <CommandInput placeholder="Search by test name or category…" data-testid="vf-test-search" />
                  <CommandList className="max-h-96">
                    <CommandEmpty>No tests found.</CommandEmpty>
                    {frequent.length > 0 && (
                      <CommandGroup heading={`⚡ Frequently Used (last 90 days)`}>
                        {frequent.map((t) => (
                          <CommandItem
                            key={`freq-${t.id}`}
                            value={`FREQ ${t.type} ${t.name}`}
                            onSelect={() => { addTest(t); setTestPickerOpen(false); }}
                            data-testid={`vf-test-freq-${t.id}`}
                          >
                            <div className="flex items-center justify-between w-full gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium text-slate-800 truncate">{t.name}</div>
                                <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                                  <span className="pill pill-muted px-1.5 py-0 text-[10px]">{t.type}</span>
                                  <span>·</span>
                                  <span className="text-slate-400">used {t.count}×</span>
                                </div>
                              </div>
                              <span className="text-sm font-semibold text-slate-700 tabular-nums whitespace-nowrap">{inr(t.price)}</span>
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}
                    {TYPES.map((typ) => {
                      const list = tests.filter((t) => t.type === typ);
                      if (!list.length) return null;
                      return (
                        <CommandGroup key={typ} heading={typ}>
                          {list.map((t) => (
                            <CommandItem
                              key={t.id}
                              value={`${typ} ${t.name}`}
                              onSelect={() => { addTest(t); setTestPickerOpen(false); }}
                              data-testid={`vf-test-opt-${t.id}`}
                            >
                              <div className="flex items-center justify-between w-full gap-3">
                                <div className="flex-1 min-w-0">
                                  <div className="text-sm text-slate-800 truncate">{t.name}</div>
                                  <div className="text-xs text-slate-400 mt-0.5">
                                    <span className="pill pill-muted px-1.5 py-0 text-[10px]">{typ}</span>
                                  </div>
                                </div>
                                <span className="text-sm text-slate-600 tabular-nums whitespace-nowrap">{inr(t.price)}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      );
                    })}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          {form.tests.length === 0 ? (
            <div className="text-center py-8 text-sm text-slate-500 border border-dashed border-slate-200 rounded-md">
              No tests added yet. Click <span className="font-semibold">Add Test</span> to choose from master.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full table-clinical">
                <thead>
                  <tr>
                    <th style={{ width: "8%" }}>#</th>
                    <th>Test</th>
                    <th style={{ width: "14%" }}>Type</th>
                    <th className="text-right" style={{ width: "18%" }}>Price</th>
                    <th style={{ width: "8%" }}></th>
                  </tr>
                </thead>
                <tbody>
                  {form.tests.map((t, i) => (
                    <tr key={i} data-testid={`vf-test-row-${i}`}>
                      <td className="text-slate-500">{i + 1}</td>
                      <td className="font-medium text-slate-800">{t.name}</td>
                      <td><span className="pill pill-muted">{t.type}</span></td>
                      <td className="text-right">
                        <Input type="number" data-testid={`vf-test-price-${i}`} className="text-right tabular-nums h-8" value={t.price} onChange={(e) => updateTestPrice(i, e.target.value)} />
                      </td>
                      <td>
                        <Button type="button" size="icon" variant="ghost" data-testid={`vf-test-remove-${i}`} onClick={() => removeTest(i)} className="text-rose-600 hover:text-rose-700 hover:bg-rose-50">
                          <X className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Payment computation */}
          <div className="mt-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
            <Field label="Test Total">
              <Input readOnly className="bg-slate-50 tabular-nums" data-testid="vf-total" value={totals.testTotal} />
            </Field>
            <Field label="Discount">
              <Input type="number" min="0" data-testid="vf-discount" value={form.discount} onChange={(e) => set("discount", e.target.value)} className="tabular-nums" />
            </Field>
            <Field label="Payable">
              <Input readOnly className="bg-slate-50 tabular-nums" data-testid="vf-payable" value={totals.payable} />
            </Field>
            <Field label="GPay">
              <Input type="number" min="0" data-testid="vf-gpay" value={form.gpay} onChange={(e) => set("gpay", e.target.value)} className="tabular-nums" />
            </Field>
            <Field label="Cash Given">
              <Input type="number" min="0" data-testid="vf-cash" value={form.cash_given} onChange={(e) => set("cash_given", e.target.value)} className="tabular-nums" />
            </Field>
            <Field label="Balance">
              <Input readOnly className={`tabular-nums ${totals.balance > 0 ? "bg-rose-50 text-rose-700 font-semibold" : "bg-emerald-50 text-emerald-700 font-semibold"}`} data-testid="vf-balance" value={totals.balance} />
            </Field>
          </div>
          {totals.balance >= 0.5 ? (
            <div className="mt-3 flex items-center justify-end" data-testid="vf-gpay-qr-wrap">
              <GPayQRButton
                amount={totals.balance}
                note={`Bill ${form.patient_name || ""}`.trim()}
                patientName={form.patient_name}
                patientMobile={form.mobile}
                label={`Show GPay QR (₹${Math.round(totals.balance)})`}
                variant="default"
                size="sm"
                testId="vf-gpay-qr"
                className="bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                onMarkPaid={async ({ gpay, cash }) => {
                  set("gpay", Number(form.gpay || 0) + Number(gpay || 0));
                  set("cash_given", Number(form.cash_given || 0) + Number(cash || 0));
                }}
              />
            </div>
          ) : null}
        </section>

        {/* Clinical & appointment */}
        <section className="card-clinical p-6">
          <SectionTitle title="Clinical Notes & Follow-ups" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="LMP"><Input type="date" data-testid="vf-lmp" value={form.lmp} onChange={(e) => set("lmp", e.target.value)} /></Field>
            <Field label="Known case of"><Input data-testid="vf-kco" value={form.known_case_of} onChange={(e) => set("known_case_of", e.target.value)} /></Field>
            <Field label="Seen"><Input data-testid="vf-seen" value={form.seen} onChange={(e) => set("seen", e.target.value)} /></Field>
            <Field label="Next Appointment"><Input type="date" data-testid="vf-next-appt" value={form.next_appointment_date} onChange={(e) => set("next_appointment_date", e.target.value)} /></Field>
            <Field label="Next Appt Reason"><Input data-testid="vf-next-reason" value={form.next_appointment_reason} onChange={(e) => set("next_appointment_reason", e.target.value)} /></Field>
            <Field label="Next ANC Date"><Input type="date" data-testid="vf-next-anc" value={form.next_anc_date} onChange={(e) => set("next_anc_date", e.target.value)} /></Field>
            <Field label="Next Consultation"><Input type="date" data-testid="vf-next-con" value={form.next_con_date} onChange={(e) => set("next_con_date", e.target.value)} /></Field>
            <Field label="Advice">
              <Input data-testid="vf-advice" value={form.advice} onChange={(e) => set("advice", e.target.value)} />
              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap" data-testid="vf-advice-chips">
                <span className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mr-0.5">Quick:</span>
                {["DND", "Abnormal"].map((tag) => {
                  const words = String(form.advice || "").split(/[,\s]+/).filter(Boolean);
                  const active = words.some((w) => w.toLowerCase() === tag.toLowerCase());
                  const toggle = () => {
                    if (active) {
                      const next = words.filter((w) => w.toLowerCase() !== tag.toLowerCase()).join(", ");
                      set("advice", next);
                    } else {
                      const cur = String(form.advice || "").trim();
                      set("advice", cur ? `${cur}, ${tag}` : tag);
                    }
                  };
                  const cls = active
                    ? (tag === "DND"
                        ? "bg-slate-800 text-white border-slate-800"
                        : "bg-amber-600 text-white border-amber-600")
                    : (tag === "DND"
                        ? "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                        : "bg-white text-amber-700 border-amber-300 hover:bg-amber-50");
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={toggle}
                      data-testid={`vf-advice-chip-${tag.toLowerCase()}`}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${cls}`}
                    >
                      {active ? "✓ " : "+ "}{tag}
                    </button>
                  );
                })}
                <span className="text-[10px] text-slate-400 ml-1">excludes visit from ANC reminders</span>
              </div>
            </Field>
          </div>
        </section>

        {/* Reports — only show for test types actually ordered */}
        {(() => {
          const hasX = (form.tests || []).some((t) => t.type === "X-Ray");
          const hasU = (form.tests || []).some((t) => t.type === "USG");
          const hasE = (form.tests || []).some((t) => t.type === "ECG");
          if (!hasX && !hasU && !hasE) {
            return (
              <section className="card-clinical p-6 text-sm text-slate-500">
                No X-Ray / USG / ECG in this visit — report fields will appear here when a matching test is added.
              </section>
            );
          }
          const cols = [hasX, hasU, hasE].filter(Boolean).length;
          const gridCls = cols === 1 ? "grid-cols-1" : cols === 2 ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1 lg:grid-cols-3";
          return (
            <section className="card-clinical p-6">
              <SectionTitle title="Reports (staff fills these)" />
              <div className={`grid ${gridCls} gap-4`}>
                {hasX ? (
                  <Field label="X-Ray Report">
                    <Textarea rows={6} data-testid="vf-xray" value={form.xray_report} onChange={(e) => set("xray_report", e.target.value)} />
                  </Field>
                ) : null}
                {hasU ? (
                  <Field label="USG Report">
                    <Textarea rows={6} data-testid="vf-usg" value={form.usg_report} onChange={(e) => set("usg_report", e.target.value)} />
                  </Field>
                ) : null}
                {hasE ? (
                  <Field label="ECG Findings">
                    <Textarea rows={6} data-testid="vf-ecg" value={form.ecg_findings} onChange={(e) => set("ecg_findings", e.target.value)} />
                  </Field>
                ) : null}
              </div>
              <div className="mt-4">
                <Field label="Notes">
                  <Textarea rows={3} data-testid="vf-notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} />
                </Field>
              </div>
            </section>
          );
        })()}

        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" type="button" onClick={() => nav(-1)} data-testid="vf-cancel-bottom">Cancel</Button>
          <Button type="submit" disabled={saving} className="bg-slate-900 hover:bg-slate-800" data-testid="vf-submit">
            <Save className="w-4 h-4 mr-2" /> {saving ? "Saving…" : (isEdit ? "Update Visit" : "Register Visit")}
          </Button>
        </div>
      </form>
    </Layout>
  );
}

function SectionTitle({ title, noMargin }) {
  return <h3 className={`text-sm font-bold uppercase tracking-[0.14em] text-slate-500 ${noMargin ? "" : "mb-5"}`}>{title}</h3>;
}
function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-slate-600 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
