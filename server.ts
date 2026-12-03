import express, { Request, Response } from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execSync } from "child_process";

// ================================
// Types
// ================================
interface TestRate {
  id: string;
  name: string;
  code: string;
  type: string;
  price: number;
  created_at: string;
}

interface Doctor {
  id: string;
  name: string;
  mobile: string;
  rc_eligible: boolean;
  rc_percent: number;
  created_at: string;
}

interface TestLine {
  name: string;
  price: number;
  type: string;
  code: string;
}

interface SentFlags {
  welcome?: string | null;
  bill?: string | null;
  review?: string | null;
  appointment?: string | null;
  doctor_xray?: string | null;
  doctor_usg?: string | null;
  doctor_ecg?: string | null;
  anc?: string | null;
}

interface Visit {
  id: string;
  patient_id: string;
  date: string;
  time: string;
  patient_name: string;
  sex: string;
  age: number | null;
  dob: string;
  mobile: string;
  email: string;
  doctor_name: string;
  doctor_mobile: string;
  tests: TestLine[];
  test_total: number;
  discount: number;
  payable: number;
  gpay: number;
  cash_given: number;
  cash_balance: number;
  routine_charges: number;
  special_charges: number;
  usg_charges: number;
  xray_charges: number;
  ecg_charges: number;
  cardiac_charges: number;
  doppler_charges: number;
  con_charges: number;
  hsg_charges: number;
  tentative_rc: number;
  total_rc: number;
  xray_report: string;
  usg_report: string;
  ecg_findings: string;
  lmp: string;
  known_case_of: string;
  seen: string;
  advice: string;
  staff: string;
  account: string;
  next_appointment_date: string;
  next_appointment_reason: string;
  next_anc_date: string;
  next_con_date: string;
  status: string;
  payment_alert: string;
  notes: string;
  sent_flags: SentFlags;
  portal_token: string;
  review_clicked_at: string;
  review_thanked_at: string;
  created_at: string;
  updated_at: string;
}

interface AppUser {
  user_id: string;
  email: string;
  name: string;
  picture: string;
  role: "admin" | "finance" | "front_desk";
  active: boolean;
  created_at: string;
  last_login_at: string;
  updated_at?: string;
}

// ================================
// Helpers & Constants
// ================================
const GOOGLE_REVIEW_URL =
  process.env.GOOGLE_REVIEW_URL || "https://g.page/r/CQXt2bHXb1VMEBE/review";

const ALL_ROLES = new Set(["admin", "finance", "front_desk"]);

const CATEGORY_MAP: Record<string, string> = {
  routine: "Routine",
  special: "Special",
  usg: "USG",
  "x ray": "X-Ray",
  "x-ray": "X-Ray",
  xray: "X-Ray",
  ecg: "ECG",
  cardiac: "Cardiac",
  doppler: "Doppler",
  cons: "Consultation",
  consultation: "Consultation",
  hsg: "HSG",
  "diabetes test": "Special",
  iron: "Special",
  ovl: "USG",
};

const INELIGIBLE_MARKERS = new Set([
  "jmdc",
  "self",
  "prashant shinde",
  "rahul khade",
  "knh",
  "fpa",
  "bhabha",
  "dalvi hospital",
  "amrale hospital",
  "healthian",
  "kem hospital",
  "synergen",
  "deccan centre",
  "united lab",
  "leena chavan (knh)",
]);

const CAT_FIELD_MAP: Record<string, keyof Visit> = {
  Routine: "routine_charges",
  Special: "special_charges",
  USG: "usg_charges",
  "X-Ray": "xray_charges",
  ECG: "ecg_charges",
  Cardiac: "cardiac_charges",
  Doppler: "doppler_charges",
  Consultation: "con_charges",
  HSG: "hsg_charges",
};

const STATUS_RANK: Record<string, number> = {
  "In Process": 0,
  Sent: 1,
  "Welcome Sent": 1,
  "Bill Sent": 2,
  "ECG Done": 2,
  "Receipt Updated": 2,
  "Report Sent": 3,
  Completed: 4,
};

const KIND_TO_STATUS: Record<string, string> = {
  welcome: "Welcome Sent",
  bill: "Bill Sent",
  doctor_xray: "Report Sent",
  doctor_usg: "Report Sent",
  doctor_ecg: "Report Sent",
  review: "Completed",
};

function newId(): string {
  return crypto.randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

function getISTDate(offsetDays = 0): Date {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const ist = new Date(utcMs + 5.5 * 3600000 + offsetDays * 86400000);
  return ist;
}

function formatDateYYYYMMDD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatTimeHHMMSS(d: Date): string {
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  const s = String(d.getSeconds()).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function todayIST(): string {
  return formatDateYYYYMMDD(getISTDate(0));
}

function nowISTParts() {
  const d = getISTDate(0);
  const dateStr = formatDateYYYYMMDD(d);
  const timeStr = formatTimeHHMMSS(d);
  const pid =
    "JM-" + dateStr.replace(/-/g, "") + timeStr.replace(/:/g, "");
  return { date: dateStr, time: timeStr, pid };
}

function nextMonthFirst(dateStr: string): string {
  const [yStr, mStr] = dateStr.split("-");
  let y = parseInt(yStr, 10);
  let m = parseInt(mStr, 10);
  if (m === 12) {
    y += 1;
    m = 1;
  } else {
    m += 1;
  }
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
}

function monthLabel(ym: string): string {
  const [yStr, mStr] = ym.split("-");
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const idx = parseInt(mStr, 10) - 1;
  return `${months[idx] || mStr} ${yStr}`;
}

function previousMonthYYYYMM(): string {
  const d = getISTDate(0);
  let y = d.getFullYear();
  let m = d.getMonth(); // 0-indexed, so current month - 1
  if (m === 0) {
    y -= 1;
    m = 12;
  }
  return `${y}-${String(m).padStart(2, "0")}`;
}

function toTitleCase(s: string): string {
  if (!s || typeof s !== "string") return s;
  return s
    .trim()
    .split(/\s+/)
    .map((tok) => {
      if (tok === tok.toUpperCase() && tok.length <= 5 && /[A-Z]/.test(tok)) {
        return tok;
      }
      if (tok.startsWith("(") && tok.endsWith(")")) {
        return tok;
      }
      return tok
        .split("-")
        .map((p) => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p))
        .join("-");
    })
    .join(" ");
}

function normCategory(raw: string): string {
  const key = (raw || "").trim().toLowerCase();
  return CATEGORY_MAP[key] || "Other";
}

function parsePrice(raw: string | number | undefined): number {
  if (raw === undefined || raw === null) return 0;
  const cleaned = String(raw).replace(/[^0-9.\-]/g, "");
  if (!cleaned || cleaned === "." || cleaned === "-") return 0;
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function genCode(name: string): string {
  const tokens = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return "TST";
  if (tokens.length === 1) return tokens[0].slice(0, 8);
  let initials = tokens.map((t) => t[0]).join("");
  if (initials.length < 4 && tokens.length >= 2) {
    initials += tokens[tokens.length - 1].slice(0, 3);
  }
  return initials.slice(0, 10);
}

function parseCSVRows(text: string): Record<string, string>[] {
  const lines: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\n") {
        row.push(field);
        if (row.some((c) => c.trim() !== "")) lines.push(row);
        row = [];
        field = "";
      } else if (ch !== "\r") {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== "")) lines.push(row);
  }

  if (lines.length < 2) return [];
  const headers = lines[0].map((h) => h.trim());
  const out: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const obj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = (lines[i][j] || "").trim();
    }
    out.push(obj);
  }
  return out;
}

// ================================
// WhatsApp Helpers
// ================================
function normMobile(m: string): string {
  const digits = String(m || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return "91" + digits;
  return digits;
}

function waLink(mobile: string, message: string): string {
  const m = normMobile(mobile);
  if (!m || !message) return "";
  return `https://wa.me/${m}?text=${encodeURIComponent(message)}`;
}

function honorific(sex: string): string {
  return (sex || "").toUpperCase().startsWith("M") ? "Sir" : "Madam";
}

function buildWelcomeMsg(patient: string, sex: string): string {
  const h = honorific(sex);
  return (
    `Dear ${patient} ${h}, Greetings from J M Diagnostic Centre!\n\n` +
    "We are glad that you have chosen us to take care of your health. " +
    "J M Diagnostic Centre is 'Under One Roof Healthcare setup' which includes " +
    "medical advice, diagnostic facilities such as X-ray, Ultrasonography, ECG, " +
    "Color Doppler, 2D Echo, Pathology.\n\n" +
    "Kindly save 79988 74488 or 9091924560 or 020 25510345 to take appointment " +
    "at J M Diagnostic Centre.\n\n" +
    "Thank you for choosing J M Diagnostic!\n\nTeam J M Diagnostic"
  );
}

function buildBillMsg(
  patient: string,
  sex: string,
  cash: number,
  gpay: number,
  portalUrl = ""
): string {
  const p = honorific(sex);
  const lines = [
    `Dear ${p} ${patient},`,
    "",
    "Thanks, J M Diagnostic Centre has received - ",
    "",
  ];
  if (cash > 0) lines.push(`Rs ${Math.round(cash)} cash`);
  if (gpay > 0) lines.push(`Rs ${Math.round(gpay)} GPay`);
  lines.push("", ".");
  if (portalUrl) {
    lines.push("", "View your bill and reports online:", portalUrl);
  }
  lines.push("", "Team J M Diagnostic");
  return lines.join("\n");
}

function buildReviewMsg(
  patient: string,
  sex: string,
  reviewUrl = GOOGLE_REVIEW_URL
): string {
  const h = honorific(sex);
  return (
    `Dear ${patient} ${h}, Greetings from J M Diagnostic Centre!\n\n` +
    "We are glad that you have chosen J M Diagnostic Centre.\n\n" +
    `Our team will be glad to have a review from you. Kindly review us by tapping this link: ${reviewUrl}\n\n` +
    "Reply to us with a screenshot of your 5-star review and we'll give you 5% off your CASH payment on your next visit.\n\n" +
    "Thank you for choosing J M Diagnostic!\n\nTeam J M Diagnostic"
  );
}

function buildAppointmentMsg(patient: string, sex: string): string {
  const h = honorific(sex);
  return (
    `Dear ${patient} ${h}, Greetings from J M Diagnostic Centre!\n\n` +
    "This is a reminder for your upcoming appointment at J M Diagnostic Centre.\n\n" +
    "Kindly reach us on time.\n\n" +
    "Thank you for choosing J M Diagnostic!\n\nTeam J M Diagnostic"
  );
}

function buildDoctorReportMsg(
  kind: string,
  doctor: string,
  patient: string,
  report: string
): string {
  return (
    `Dear Dr ${doctor}, Greetings from J M Diagnostic Centre!\n\n` +
    `The ${kind} report of your patient ${patient} is - ${report}.\n\n` +
    "Thank you for choosing J M Diagnostic!\n\nTeam J M Diagnostic"
  );
}

function buildAncMsg(patient: string, prevScan: string, dateStr: string): string {
  return (
    `नमस्कार ${patient || "Patient"},\n\n` +
    "जे एम डायग्नोस्टिक आणि डायबेटीस सेंटर, पुणे तर्फे आपली पुढील गर्भावस्थेतील " +
    "सोनोग्राफी (ANC Ultrasound) तपासणीची नम्र आठवण करून देत आहोत.\n\n" +
    `रुग्णाचे नाव : ${patient || "Patient"}\n` +
    `मागील तपासणी : ${prevScan || "—"}\n` +
    `पुढील तपासणीची तारीख : ${dateStr}\n\n` +
    "कृपया डॉक्टरांचे मूळ रेफरल पत्र व फोटो ओळखपत्र सोबत आणावे.\n\n" +
    "जे एम डायग्नोस्टिक आणि डायबेटीस सेंटर, पुणे | संपर्क : 7998874488"
  );
}

function buildReengagementMsg(
  patient: string,
  sex: string,
  monthsSince: number
): string {
  const h = honorific(sex);
  const enTime = monthsSince === 1 ? "a month" : `${monthsSince} months`;
  return (
    `Dear ${patient} ${h}, greetings from J M Diagnostic Centre!\n\n` +
    `It's been over ${enTime} since your last visit with us. ` +
    "Your routine health check-up may be due. Book your appointment: 79988 74488 / 9091924560.\n\n" +
    "Team J M Diagnostic"
  );
}

// ================================
// ANC Computation
// ================================
const ANC_RULES: Array<[RegExp, string, number]> = [
  [/growth\s*scan/i, "Routine / Doppler Scan (32-36 Weeks)", 36],
  [/anomaly/i, "Growth Scan (28-32 Weeks)", 28],
  [/nuchal|\bnt\s*scan\b/i, "TIFFA Scan (18-20 Weeks)", 19],
  [/early\s*pregnancy/i, "NT Scan (12-14 Weeks)", 12],
];

const ANC_TERMINAL = [
  /obs\s*doppler/i,
  /obs\s*with\s*doppler/i,
  /routine\s*\/?\s*doppler/i,
  /doppler\s*obs/i,
];

function parseDateFlexible(s: string): Date | null {
  if (!s) return null;
  const trimmed = s.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return new Date(Date.UTC(+isoMatch[1], +isoMatch[2] - 1, +isoMatch[3]));
  }
  const dmyMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    return new Date(Date.UTC(+dmyMatch[3], +dmyMatch[2] - 1, +dmyMatch[1]));
  }
  return null;
}

function computeNextAnc(
  tests: TestLine[],
  lmp: string
): [string | null, string | null] {
  const lmpDate = parseDateFlexible(lmp);
  if (!lmpDate || !tests || tests.length === 0) return [null, null];
  const joined = tests.map((t) => t.name || "").join(" | ");
  for (const pat of ANC_TERMINAL) {
    if (pat.test(joined)) return [null, null];
  }
  for (const [pat, label, weeks] of ANC_RULES) {
    if (pat.test(joined)) {
      const next = new Date(lmpDate.getTime() + weeks * 7 * 86400000);
      const y = next.getUTCFullYear();
      const m = String(next.getUTCMonth() + 1).padStart(2, "0");
      const d = String(next.getUTCDate()).padStart(2, "0");
      return [label, `${y}-${m}-${d}`];
    }
  }
  return [null, null];
}

// ================================
// Minimal Pure-JS PDF Generator
// ================================
function pdfEscape(str: string): string {
  return String(str || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildSimplePdf(title: string, lines: string[]): Buffer {
  const pageLines = [
    "J M DIAGNOSTIC AND DIABETES CENTRE, PUNE",
    "J M Road, Shivajinagar, Pune - 411005 | Ph: 79988 74488 / 020 25510345",
    "========================================================================",
    title,
    "------------------------------------------------------------------------",
    ...lines,
  ].slice(0, 62);

  let stream = "BT\n/F1 10 Tf\n40 790 Td\n13 TL\n";
  for (const line of pageLines) {
    stream += `(${pdfEscape(line.slice(0, 95))}) Tj T*\n`;
  }
  stream += "ET\n";

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}endstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

// ================================
// In-Memory Data Store
// ================================
const store = {
  tests: [] as TestRate[],
  doctors: [] as Doctor[],
  visits: [] as Visit[],
  users: [] as AppUser[],
  userAuditLog: [] as Record<string, unknown>[],
  visitAudit: [] as Record<string, unknown>[],
  paymentEvents: [] as Record<string, unknown>[],
  reviewEvents: [] as Record<string, unknown>[],
  reengagementLog: new Map<string, { mobile: string; patient_name: string; sent_at: string }>(),
  payoutLedger: [] as Record<string, unknown>[],
  rcEmailEvents: [] as Record<string, unknown>[],
};

function getRcPercentForDoctor(doctorName: string): number {
  if (!doctorName) return 0;
  const target = doctorName.trim().toLowerCase();
  const doc = store.doctors.find((d) => d.name.trim().toLowerCase() === target);
  if (!doc || !doc.rc_eligible) return 0;
  return Number(doc.rc_percent ?? 30);
}

function computeTotals(v: Partial<Visit>, tests: TestLine[], rcPercent: number): void {
  v.routine_charges = 0;
  v.special_charges = 0;
  v.usg_charges = 0;
  v.xray_charges = 0;
  v.ecg_charges = 0;
  v.cardiac_charges = 0;
  v.doppler_charges = 0;
  v.con_charges = 0;
  v.hsg_charges = 0;

  let testTotal = 0;
  for (const t of tests) {
    const price = Number(t.price || 0);
    testTotal += price;
    const field = CAT_FIELD_MAP[t.type || "Other"];
    if (field) {
      (v as Record<string, unknown>)[field] =
        Number((v as Record<string, unknown>)[field] || 0) + price;
    }
  }
  v.test_total = testTotal;
  const discount = Number(v.discount || 0);
  const gpay = Number(v.gpay || 0);
  const cashGiven = Number(v.cash_given || 0);
  const payable = Math.max(0, testTotal - discount);
  v.payable = payable;
  v.cash_balance = Math.max(0, payable - gpay - cashGiven);

  let rcTotal = 0;
  for (const [typ, field] of Object.entries(CAT_FIELD_MAP)) {
    if (typ === "Doppler" || typ === "HSG") continue;
    rcTotal += (Number((v as Record<string, unknown>)[field] || 0) * rcPercent) / 100;
  }
  v.tentative_rc = Math.round(rcTotal * 100) / 100;
  v.total_rc = v.tentative_rc;
}

function normaliseVisitFields(data: Partial<Visit>): void {
  if (typeof data.patient_name === "string") {
    data.patient_name = data.patient_name.trim().toUpperCase();
  }
  if (typeof data.doctor_name === "string" && data.doctor_name.trim()) {
    data.doctor_name = toTitleCase(data.doctor_name);
  }
  if (typeof data.staff === "string" && data.staff.trim()) {
    data.staff = toTitleCase(data.staff);
  }
  if (typeof data.seen === "string" && data.seen.trim()) {
    data.seen = toTitleCase(data.seen);
  }
  if (!String(data.doctor_name || "").trim()) {
    data.doctor_name = "JMDC";
  }
}

function computeStatusFromTests(v: Visit): string {
  if (v.status === "Completed") return "Completed";
  const cashZero = Number(v.cash_balance || 0) === 0;
  const tests = v.tests || [];
  const hasEcg = tests.some((t) => t.type === "ECG");
  const hasXray = tests.some((t) => t.type === "X-Ray");
  const hasUsg = tests.some((t) => t.type === "USG");
  const ecgReady = !hasEcg || Boolean(v.ecg_findings);
  const xrayReady = !hasXray || Boolean(v.xray_report);
  const usgReady = !hasUsg || Boolean(v.usg_report);
  if (cashZero && ecgReady && xrayReady && usgReady && tests.length > 0) {
    return "Completed";
  }
  return v.status || "In Process";
}

function computePaymentAlert(v: Partial<Visit>): string {
  const bal = Number(v.cash_balance || 0);
  if (bal > 0 && v.date && v.date < todayIST()) {
    return "Pending";
  }
  return "";
}

function advanceStatus(current: string, kind: string): string {
  const target = KIND_TO_STATUS[kind];
  if (!target) return current || "In Process";
  const curRank = STATUS_RANK[current || "In Process"] ?? 0;
  const tgtRank = STATUS_RANK[target] ?? 0;
  return tgtRank > curRank ? target : current || "In Process";
}

function publicUser(u: AppUser) {
  return {
    user_id: u.user_id,
    email: u.email,
    name: u.name,
    picture: u.picture,
    role: u.role,
    active: u.active,
    finance_access: u.active && (u.role === "admin" || u.role === "finance"),
    admin_access: u.active && u.role === "admin",
    created_at: u.created_at,
    last_login_at: u.last_login_at,
  };
}

function loadMasterCSVs(): void {
  const dataDir = fs.existsSync(path.join(process.cwd(), "data"))
    ? path.join(process.cwd(), "data")
    : path.join(process.cwd(), "backend", "data");

  const testsPath = path.join(dataDir, "test_rates.csv");
  if (fs.existsSync(testsPath)) {
    const raw = fs.readFileSync(testsPath, "utf8");
    const rows = parseCSVRows(raw);
    const seen = new Set<string>();
    const list: TestRate[] = [];
    for (const r of rows) {
      const name = (r.Test || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: newId(),
        name,
        code: genCode(name),
        type: normCategory(r.Type || ""),
        price: parsePrice(r.Charges),
        created_at: nowIso(),
      });
    }
    store.tests = list;
  }

  const doctorsPath = path.join(dataDir, "doctors.csv");
  if (fs.existsSync(doctorsPath)) {
    const raw = fs.readFileSync(doctorsPath, "utf8");
    const rows = parseCSVRows(raw);
    const seen = new Set<string>();
    const list: Doctor[] = [];
    for (const r of rows) {
      const name = (r.DRNAME || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: newId(),
        name,
        mobile: (r.DRMOB || "").trim(),
        rc_eligible: !INELIGIBLE_MARKERS.has(key),
        rc_percent: 30,
        created_at: nowIso(),
      });
    }
    store.doctors = list;
  }
}

function makeVisit(partial: Partial<Visit> & { patient_name: string }): Visit {
  const parts = nowISTParts();
  const v: Visit = {
    id: newId(),
    patient_id: partial.patient_id || parts.pid,
    date: partial.date || parts.date,
    time: partial.time || parts.time,
    patient_name: partial.patient_name,
    sex: partial.sex || "F",
    age: partial.age ?? null,
    dob: partial.dob || "",
    mobile: partial.mobile || "",
    email: partial.email || "",
    doctor_name: partial.doctor_name || "JMDC",
    doctor_mobile: partial.doctor_mobile || "",
    tests: partial.tests || [],
    test_total: 0,
    discount: Number(partial.discount || 0),
    payable: 0,
    gpay: Number(partial.gpay || 0),
    cash_given: Number(partial.cash_given || 0),
    cash_balance: 0,
    routine_charges: 0,
    special_charges: 0,
    usg_charges: 0,
    xray_charges: 0,
    ecg_charges: 0,
    cardiac_charges: 0,
    doppler_charges: 0,
    con_charges: 0,
    hsg_charges: 0,
    tentative_rc: 0,
    total_rc: 0,
    xray_report: partial.xray_report || "",
    usg_report: partial.usg_report || "",
    ecg_findings: partial.ecg_findings || "",
    lmp: partial.lmp || "",
    known_case_of: partial.known_case_of || "",
    seen: partial.seen || "",
    advice: partial.advice || "",
    staff: partial.staff || "",
    account: partial.account || "Cash",
    next_appointment_date: partial.next_appointment_date || "",
    next_appointment_reason: partial.next_appointment_reason || "",
    next_anc_date: partial.next_anc_date || "",
    next_con_date: partial.next_con_date || "",
    status: partial.status || "In Process",
    payment_alert: "",
    notes: partial.notes || "",
    sent_flags: partial.sent_flags || {},
    portal_token: partial.portal_token || crypto.randomBytes(9).toString("base64url"),
    review_clicked_at: partial.review_clicked_at || "",
    review_thanked_at: partial.review_thanked_at || "",
    created_at: partial.created_at || nowIso(),
    updated_at: partial.updated_at || nowIso(),
  };
  normaliseVisitFields(v);
  const rc = getRcPercentForDoctor(v.doctor_name);
  computeTotals(v, v.tests, rc);
  v.status = computeStatusFromTests(v);
  v.payment_alert = computePaymentAlert(v);
  return v;
}

function seedInitialData(): void {
  loadMasterCSVs();

  // Default users (Admin + Front Desk)
  const now = nowIso();
  store.users = [
    {
      user_id: "usr-admin-1",
      email: "drprashant@jmdiagnostic.org",
      name: "Dr. Prashant Shinde",
      picture: "",
      role: "admin",
      active: true,
      created_at: now,
      last_login_at: now,
    },
    {
      user_id: "usr-desk-1",
      email: "reception@jmdiagnostic.org",
      name: "Front Desk Reception",
      picture: "",
      role: "front_desk",
      active: true,
      created_at: now,
      last_login_at: now,
    },
  ];

  // Seed representative initial clinic visits so all modules render meaningful live data immediately
  const today = todayIST();
  const yesterday = formatDateYYYYMMDD(getISTDate(-1));
  const twoDaysAgo = formatDateYYYYMMDD(getISTDate(-2));
  const lmpForTodayNT = formatDateYYYYMMDD(getISTDate(-84)); // 12 weeks ago -> NT scan due today
  const lmpForSoonTiffa = formatDateYYYYMMDD(getISTDate(-130)); // 19w - 3d -> due in 3 days
  const nextAppt = formatDateYYYYMMDD(getISTDate(2));

  const dr1 = store.doctors.find((d) => d.rc_eligible) || { name: "Aarti Bihani", mobile: "9422169424" };
  const dr2 = store.doctors.find((d) => d.rc_eligible && d.name !== dr1.name) || { name: "Aditi Ambekar", mobile: "9422228502" };

  const sampleVisits: Visit[] = [
    makeVisit({
      patient_id: "JM-" + today.replace(/-/g, "") + "091500",
      date: today,
      time: "09:15:00",
      patient_name: "SNEHA KULKARNI",
      sex: "F",
      age: 29,
      mobile: "9822011223",
      doctor_name: dr1.name,
      doctor_mobile: dr1.mobile,
      tests: [{ name: "USG Early Pregnancy", code: "UEP", type: "USG", price: 1200 }],
      lmp: lmpForTodayNT,
      gpay: 1200,
      cash_given: 0,
      staff: "Priya",
      account: "LLP",
      usg_report: "Single live intrauterine gestation of 7w2d, cardiac activity present.",
    }),
    makeVisit({
      patient_id: "JM-" + today.replace(/-/g, "") + "102000",
      date: today,
      time: "10:20:00",
      patient_name: "RAJESH DESHMUKH",
      sex: "M",
      age: 54,
      mobile: "9822044556",
      doctor_name: dr2.name,
      doctor_mobile: dr2.mobile,
      tests: [
        { name: "ECG", code: "ECG", type: "ECG", price: 350 },
        { name: "HbA1c", code: "HBA1C", type: "Special", price: 550 },
      ],
      discount: 100,
      cash_given: 500,
      gpay: 0,
      staff: "Snehal",
      account: "Cash",
      ecg_findings: "Normal sinus rhythm, HR 76 bpm, no acute ST-T changes.",
      next_appointment_date: nextAppt,
      next_appointment_reason: "Diabetes review with reports",
    }),
    makeVisit({
      patient_id: "JM-" + yesterday.replace(/-/g, "") + "114500",
      date: yesterday,
      time: "11:45:00",
      patient_name: "ANITA JOSHI",
      sex: "F",
      age: 31,
      mobile: "9823077889",
      doctor_name: dr1.name,
      doctor_mobile: dr1.mobile,
      tests: [{ name: "USG Nuchal Scan (NT Scan)", code: "UNSN", type: "USG", price: 1800 }],
      lmp: lmpForSoonTiffa,
      discount: 150,
      gpay: 1000,
      cash_given: 0,
      staff: "Priya",
      account: "LLP",
      usg_report: "Normal NT thickness 1.4mm, nasal bone visualised.",
    }),
    makeVisit({
      patient_id: "JM-" + twoDaysAgo.replace(/-/g, "") + "153000",
      date: twoDaysAgo,
      time: "15:30:00",
      patient_name: "VIKRAM PATIL",
      sex: "M",
      age: 42,
      mobile: "9850099112",
      doctor_name: "JMDC",
      doctor_mobile: "",
      tests: [
        { name: "X-Ray Chest PA", code: "XCP", type: "X-Ray", price: 500 },
        { name: "CBC", code: "CBC", type: "Routine", price: 300 },
      ],
      cash_given: 800,
      gpay: 0,
      staff: "Snehal",
      account: "Cash",
      xray_report: "Both lung fields clear. Normal cardiothoracic ratio.",
      review_clicked_at: nowIso(),
    }),
  ];

  store.visits = sampleVisits;
}

// ================================
// Cookie / Auth Helper
// ================================
function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function getCurrentUser(req: Request): AppUser | null {
  const cookies = parseCookies(req);
  if (cookies["jm_logged_out"] === "1") {
    return null;
  }
  const activeAdmin =
    store.users.find((u) => u.active && u.role === "admin") || store.users[0];
  return activeAdmin || null;
}

// ================================
// Report Builders
// ================================
function buildRcReport(month: string) {
  const [yStr, mStr] = (month || "").split("-");
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (!y || !m) return null;
  const start = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
  const end = nextMonthFirst(start);

  const byDoctor = new Map<
    string,
    { doctor: string; count: number; rc: number; revenue: number; rows: Record<string, unknown>[] }
  >();

  for (const v of store.visits) {
    if (v.date < start || v.date >= end) continue;
    const rc = Number(v.total_rc || 0);
    if (rc <= 0) continue;
    const dr = v.doctor_name || "Unknown";
    let g = byDoctor.get(dr);
    if (!g) {
      g = { doctor: dr, count: 0, rc: 0, revenue: 0, rows: [] };
      byDoctor.set(dr, g);
    }
    g.count += 1;
    g.rc += Number(v.tentative_rc || 0);
    g.revenue += Number(v.test_total || 0);
    g.rows.push({
      date: v.date,
      patient: v.patient_name,
      doctor: v.doctor_name,
      tests: (v.tests || []).map((t) => t.name).join(", "),
      test_total: v.test_total,
      discount: v.discount,
      gpay: v.gpay,
      cash_given: v.cash_given,
      cash_balance: v.cash_balance,
      tentative_rc: v.tentative_rc,
    });
  }

  const groups = Array.from(byDoctor.values())
    .filter((g) => g.rc > 0)
    .sort((a, b) => b.rc - a.rc);

  const total = {
    count: groups.reduce((s, g) => s + g.count, 0),
    rc: groups.reduce((s, g) => s + g.rc, 0),
    revenue: groups.reduce((s, g) => s + g.revenue, 0),
  };

  return { month, groups, total };
}

function buildMonthlyGroups(month: string) {
  const [yStr, mStr] = (month || "").split("-");
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (!y || !m) return null;
  const start = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
  const end = nextMonthFirst(start);

  const groups = new Map<
    string,
    {
      doctor: string;
      count: number;
      revenue: number;
      discount: number;
      payable: number;
      collected: number;
      balance: number;
      rc: number;
      rows: Record<string, unknown>[];
    }
  >();

  const grand = {
    count: 0,
    revenue: 0,
    discount: 0,
    payable: 0,
    collected: 0,
    balance: 0,
    rc: 0,
  };

  const filtered = store.visits
    .filter((v) => v.date >= start && v.date < end)
    .sort((a, b) => (a.doctor_name || "").localeCompare(b.doctor_name || "") || a.date.localeCompare(b.date));

  for (const v of filtered) {
    const doctor = (v.doctor_name || "— Unassigned —").trim() || "— Unassigned —";
    let g = groups.get(doctor);
    if (!g) {
      g = {
        doctor,
        count: 0,
        revenue: 0,
        discount: 0,
        payable: 0,
        collected: 0,
        balance: 0,
        rc: 0,
        rows: [],
      };
      groups.set(doctor, g);
    }
    const paid = Number(v.gpay || 0) + Number(v.cash_given || 0);
    const row = {
      patient_id: v.patient_id,
      date: v.date,
      patient: v.patient_name,
      mobile: v.mobile,
      tests: (v.tests || []).map((t) => t.name).join(", "),
      test_total: Number(v.test_total || 0),
      discount: Number(v.discount || 0),
      payable: Number(v.payable || 0),
      gpay: Number(v.gpay || 0),
      cash_given: Number(v.cash_given || 0),
      paid,
      cash_balance: Number(v.cash_balance || 0),
      tentative_rc: Number(v.tentative_rc || 0),
      status: v.status,
    };
    g.count += 1;
    g.revenue += row.test_total;
    g.discount += row.discount;
    g.payable += row.payable;
    g.collected += paid;
    g.balance += row.cash_balance;
    g.rc += row.tentative_rc;
    g.rows.push(row);

    grand.count += 1;
    grand.revenue += row.test_total;
    grand.discount += row.discount;
    grand.payable += row.payable;
    grand.collected += paid;
    grand.balance += row.cash_balance;
    grand.rc += row.tentative_rc;
  }

  const sortedGroups = Array.from(groups.values()).sort(
    (a, b) => b.rc - a.rc || b.revenue - a.revenue || a.doctor.localeCompare(b.doctor)
  );
  return { month, groups: sortedGroups, total: grand };
}

function buildEodReport(day: string) {
  const visits: Record<string, unknown>[] = [];
  const totals = {
    count: 0,
    revenue: 0,
    discount: 0,
    payable: 0,
    gpay: 0,
    cash: 0,
    balance: 0,
  };
  const typeMap = new Map<string, { type: string; count: number; revenue: number }>();
  const staffMap = new Map<
    string,
    { staff: string; count: number; gpay: number; cash: number; discount: number }
  >();

  const dayVisits = store.visits
    .filter((v) => v.date === day)
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

  for (const d of dayVisits) {
    const gpay = Number(d.gpay || 0);
    const cash = Number(d.cash_given || 0);
    const staffName = (d.staff || "— Unknown —").trim() || "— Unknown —";
    const item = {
      id: d.id,
      patient_id: d.patient_id,
      time: d.time,
      patient_name: d.patient_name,
      mobile: d.mobile,
      doctor_name: d.doctor_name,
      staff: staffName,
      account: d.account,
      tests: (d.tests || []).map((t) => t.name).join(", "),
      test_total: Number(d.test_total || 0),
      discount: Number(d.discount || 0),
      payable: Number(d.payable || 0),
      gpay,
      cash_given: cash,
      cash_balance: Number(d.cash_balance || 0),
      status: d.status,
    };
    visits.push(item);
    totals.count += 1;
    totals.revenue += item.test_total;
    totals.discount += item.discount;
    totals.payable += item.payable;
    totals.gpay += gpay;
    totals.cash += cash;
    totals.balance += item.cash_balance;

    for (const t of d.tests || []) {
      const typ = t.type || "Other";
      const cur = typeMap.get(typ) || { type: typ, count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += Number(t.price || 0);
      typeMap.set(typ, cur);
    }

    const sCur = staffMap.get(staffName) || {
      staff: staffName,
      count: 0,
      gpay: 0,
      cash: 0,
      discount: 0,
    };
    sCur.count += 1;
    sCur.gpay += gpay;
    sCur.cash += cash;
    sCur.discount += item.discount;
    staffMap.set(staffName, sCur);
  }

  return {
    date: day,
    visits,
    totals,
    type_breakdown: Array.from(typeMap.values()).sort((a, b) => b.revenue - a.revenue),
    by_staff: Array.from(staffMap.values()).sort(
      (a, b) => b.cash + b.gpay - (a.cash + a.gpay)
    ),
  };
}

// ================================
// Express Application
// ================================
async function startServer() {
  seedInitialData();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "10mb" }));

  const api = express.Router();

  // Root & Health
  api.get("/health", (_req, res) => res.json({ status: "ok" }));
  api.get("/", (_req, res) =>
    res.json({ service: "JM Diagnostic Centre Management", status: "ok" })
  );

  // Auth
  api.post("/auth/session", (_req, res) => {
    res.setHeader("Set-Cookie", "jm_logged_out=; Path=/; Max-Age=0; SameSite=Lax");
    const u = store.users.find((x) => x.active && x.role === "admin") || store.users[0];
    if (u) u.last_login_at = nowIso();
    res.json({ user: u ? publicUser(u) : null });
  });

  api.get("/auth/me", (req, res) => {
    const u = getCurrentUser(req);
    if (!u) return res.status(401).json({ detail: "Not authenticated" });
    return res.json(publicUser(u));
  });

  api.post("/auth/logout", (_req, res) => {
    res.setHeader("Set-Cookie", "jm_logged_out=1; Path=/; Max-Age=86400; SameSite=Lax");
    res.json({ ok: true });
  });

  // Admin Users
  api.get("/admin/users", (req, res) => {
    const u = getCurrentUser(req);
    if (!u || u.role !== "admin") return res.status(403).json({ detail: "Admin access required" });
    return res.json(store.users.map(publicUser));
  });

  api.patch("/admin/users/:userId", (req, res) => {
    const admin = getCurrentUser(req);
    if (!admin || admin.role !== "admin") {
      return res.status(403).json({ detail: "Admin access required" });
    }
    const target = store.users.find((u) => u.user_id === req.params.userId);
    if (!target) return res.status(404).json({ detail: "User not found" });

    const { role, active } = req.body || {};
    const before = { role: target.role, active: target.active };
    if (role !== undefined) {
      if (!ALL_ROLES.has(role)) return res.status(400).json({ detail: "Invalid role" });
      if (target.user_id === admin.user_id && role !== "admin") {
        return res.status(400).json({ detail: "You cannot change your own role" });
      }
      target.role = role;
    }
    if (active !== undefined) {
      if (target.user_id === admin.user_id && active === false) {
        return res.status(400).json({ detail: "You cannot deactivate your own account" });
      }
      target.active = Boolean(active);
    }
    target.updated_at = nowIso();

    store.userAuditLog.unshift({
      id: newId(),
      actor_id: admin.user_id,
      actor_email: admin.email,
      target_id: target.user_id,
      target_email: target.email,
      before,
      after: { role: target.role, active: target.active },
      at: nowIso(),
    });
    return res.json(publicUser(target));
  });

  api.get("/admin/users/audit", (req, res) => {
    const admin = getCurrentUser(req);
    if (!admin || admin.role !== "admin") {
      return res.status(403).json({ detail: "Admin access required" });
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    return res.json(store.userAuditLog.slice(0, limit));
  });

  // Tests CRUD
  api.get("/tests/frequent", (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const days = Number(req.query.days) || 90;
    const since = formatDateYYYYMMDD(getISTDate(-days));
    const counts = new Map<string, number>();
    for (const v of store.visits) {
      if (v.date < since) continue;
      for (const t of v.tests || []) {
        if (!t.name) continue;
        counts.set(t.name, (counts.get(t.name) || 0) + 1);
      }
    }
    const ranked = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit);
    const out = ranked.map(([name, count]) => {
      const m = store.tests.find((t) => t.name === name);
      return m
        ? { id: m.id, name: m.name, code: m.code, type: m.type, price: m.price, count }
        : { id: name, name, code: "", type: "Other", price: 0, count };
    });
    res.json(out);
  });

  api.get("/tests", (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    const type = String(req.query.type || "").trim();
    let list = store.tests;
    if (q) list = list.filter((t) => t.name.toLowerCase().includes(q));
    if (type) list = list.filter((t) => t.type === type);
    res.json([...list].sort((a, b) => a.name.localeCompare(b.name)));
  });

  api.post("/tests", (req, res) => {
    const body = req.body || {};
    if (!body.name) return res.status(400).json({ detail: "name is required" });
    const obj: TestRate = {
      id: newId(),
      name: String(body.name).trim(),
      code: String(body.code || genCode(body.name)),
      type: String(body.type || "Other"),
      price: Number(body.price || 0),
      created_at: nowIso(),
    };
    store.tests.push(obj);
    return res.json(obj);
  });

  api.put("/tests/:id", (req, res) => {
    const idx = store.tests.findIndex((t) => t.id === req.params.id);
    if (idx < 0) return res.status(404).json({ detail: "Test not found" });
    const body = req.body || {};
    const cur = store.tests[idx];
    if (body.name !== undefined) cur.name = String(body.name);
    if (body.code !== undefined) cur.code = String(body.code);
    if (body.type !== undefined) cur.type = String(body.type);
    if (body.price !== undefined) cur.price = Number(body.price);
    return res.json(cur);
  });

  api.delete("/tests/:id", (req, res) => {
    const idx = store.tests.findIndex((t) => t.id === req.params.id);
    if (idx < 0) return res.status(404).json({ detail: "Test not found" });
    store.tests.splice(idx, 1);
    return res.json({ ok: true });
  });

  // Doctors CRUD
  api.get("/doctors", (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    let list = store.doctors;
    if (q) list = list.filter((d) => d.name.toLowerCase().includes(q));
    res.json([...list].sort((a, b) => a.name.localeCompare(b.name)));
  });

  api.post("/doctors", (req, res) => {
    const body = req.body || {};
    if (!body.name) return res.status(400).json({ detail: "name is required" });
    const obj: Doctor = {
      id: newId(),
      name: String(body.name).trim(),
      mobile: String(body.mobile || ""),
      rc_eligible: body.rc_eligible !== undefined ? Boolean(body.rc_eligible) : true,
      rc_percent: Number(body.rc_percent ?? 30),
      created_at: nowIso(),
    };
    store.doctors.push(obj);
    return res.json(obj);
  });

  api.put("/doctors/:id", (req, res) => {
    const idx = store.doctors.findIndex((d) => d.id === req.params.id);
    if (idx < 0) return res.status(404).json({ detail: "Doctor not found" });
    const body = req.body || {};
    const cur = store.doctors[idx];
    if (body.name !== undefined) cur.name = String(body.name);
    if (body.mobile !== undefined) cur.mobile = String(body.mobile);
    if (body.rc_eligible !== undefined) cur.rc_eligible = Boolean(body.rc_eligible);
    if (body.rc_percent !== undefined) cur.rc_percent = Number(body.rc_percent);
    return res.json(cur);
  });

  api.delete("/doctors/:id", (req, res) => {
    const idx = store.doctors.findIndex((d) => d.id === req.params.id);
    if (idx < 0) return res.status(404).json({ detail: "Doctor not found" });
    store.doctors.splice(idx, 1);
    return res.json({ ok: true });
  });

  api.post("/masters/refresh", (_req, res) => {
    loadMasterCSVs();
    res.json({
      ok: true,
      tests: store.tests.length,
      doctors: store.doctors.length,
      refreshed_at: nowIso(),
    });
  });

  // Visits CRUD
  api.get("/visits", (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    const status = String(req.query.status || "").trim();
    const doctor = String(req.query.doctor || "").trim();
    const testType = String(req.query.test_type || "").trim();
    const dateFrom = String(req.query.date_from || "").trim();
    const dateTo = String(req.query.date_to || "").trim();
    const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 2000);

    let list = store.visits;
    if (q) {
      list = list.filter(
        (v) =>
          v.patient_name.toLowerCase().includes(q) ||
          v.patient_id.toLowerCase().includes(q) ||
          v.mobile.toLowerCase().includes(q)
      );
    }
    if (status) list = list.filter((v) => v.status === status);
    if (doctor) list = list.filter((v) => v.doctor_name === doctor);
    if (testType) list = list.filter((v) => (v.tests || []).some((t) => t.type === testType));
    if (dateFrom) list = list.filter((v) => v.date >= dateFrom);
    if (dateTo) list = list.filter((v) => v.date <= dateTo);

    list = [...list]
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))
      .slice(0, limit);
    res.json(list);
  });

  api.post("/visits/bulk-reclassify", (req, res) => {
    const user = getCurrentUser(req);
    const { visit_ids = [], doctor_name = "" } = req.body || {};
    const newName = String(doctor_name).trim() ? toTitleCase(String(doctor_name)) : "JMDC";
    let updated = 0;
    for (const vid of visit_ids) {
      const cur = store.visits.find((v) => v.id === vid);
      if (!cur || cur.doctor_name === newName) continue;
      const old = cur.doctor_name;
      cur.doctor_name = newName;
      const rc = getRcPercentForDoctor(newName);
      computeTotals(cur, cur.tests || [], rc);
      cur.status = computeStatusFromTests(cur);
      cur.updated_at = nowIso();
      store.visitAudit.unshift({
        id: newId(),
        visit_id: vid,
        patient_name: cur.patient_name,
        changes: [{ field: "doctor_name", old, new: newName }],
        actor_user_id: user?.user_id || "",
        actor_email: user?.email || "",
        actor_name: user?.name || "Front Desk",
        trigger: "bulk_reclassify",
        created_at: nowIso(),
      });
      updated++;
    }
    res.json({ ok: true, updated, new_doctor: newName });
  });

  api.post("/visits", (req, res) => {
    const body = req.body || {};
    if (!body.patient_name) return res.status(400).json({ detail: "patient_name is required" });
    const v = makeVisit(body);
    store.visits.unshift(v);
    return res.json(v);
  });

  api.get("/visits/:id", (req, res) => {
    const v = store.visits.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ detail: "Visit not found" });
    return res.json(v);
  });

  api.put("/visits/:id", (req, res) => {
    const user = getCurrentUser(req);
    const idx = store.visits.findIndex((x) => x.id === req.params.id);
    if (idx < 0) return res.status(404).json({ detail: "Visit not found" });
    const current = store.visits[idx];
    const updates = req.body || {};

    const auditFields = ["doctor_name", "discount", "gpay", "cash_given", "advice"] as const;
    const auditDiff: Record<string, unknown>[] = [];
    for (const f of auditFields) {
      if (updates[f] !== undefined && updates[f] !== (current as unknown as Record<string, unknown>)[f]) {
        auditDiff.push({
          field: f,
          old: (current as unknown as Record<string, unknown>)[f],
          new: updates[f],
        });
      }
    }

    const merged: Visit = { ...current, ...updates, id: current.id };
    normaliseVisitFields(merged);
    const rc = getRcPercentForDoctor(merged.doctor_name);
    computeTotals(merged, merged.tests || [], rc);
    merged.status = computeStatusFromTests(merged);
    merged.payment_alert = computePaymentAlert(merged);
    merged.updated_at = nowIso();
    store.visits[idx] = merged;

    if (auditDiff.length > 0) {
      store.visitAudit.unshift({
        id: newId(),
        visit_id: merged.id,
        patient_name: current.patient_name,
        changes: auditDiff,
        actor_user_id: user?.user_id || "",
        actor_email: user?.email || "",
        actor_name: user?.name || "Front Desk",
        created_at: nowIso(),
      });
    }
    return res.json(merged);
  });

  api.delete("/visits/:id", (req, res) => {
    const idx = store.visits.findIndex((x) => x.id === req.params.id);
    if (idx < 0) return res.status(404).json({ detail: "Visit not found" });
    store.visits.splice(idx, 1);
    return res.json({ ok: true });
  });

  api.get("/visits/:id/audit", (req, res) => {
    res.json(store.visitAudit.filter((a) => a.visit_id === req.params.id));
  });

  api.post("/visits/:id/payment", (req, res) => {
    const user = getCurrentUser(req);
    const idx = store.visits.findIndex((x) => x.id === req.params.id);
    if (idx < 0) return res.status(404).json({ detail: "Visit not found" });
    const current = store.visits[idx];
    const addGpay = Math.max(0, Number(req.body?.gpay || 0));
    const addCash = Math.max(0, Number(req.body?.cash || 0));
    if (addGpay <= 0 && addCash <= 0) {
      return res.status(400).json({ detail: "gpay + cash must be greater than zero" });
    }
    const prevBalance = Number(current.cash_balance || 0);
    current.gpay = Number(current.gpay || 0) + addGpay;
    current.cash_given = Number(current.cash_given || 0) + addCash;
    const rc = getRcPercentForDoctor(current.doctor_name);
    computeTotals(current, current.tests || [], rc);
    current.status = computeStatusFromTests(current);
    current.payment_alert = computePaymentAlert(current);
    current.updated_at = nowIso();

    const event = {
      id: newId(),
      visit_id: current.id,
      patient_id: current.patient_id,
      patient_name: current.patient_name,
      mobile: current.mobile,
      gpay_added: addGpay,
      cash_added: addCash,
      total_added: addGpay + addCash,
      prev_balance: prevBalance,
      new_balance: current.cash_balance,
      actor_user_id: user?.user_id || "",
      actor_email: user?.email || "",
      actor_name: user?.name || "Front Desk",
      source: req.body?.source || "gpay_qr_modal",
      note: req.body?.note || "",
      created_at: nowIso(),
    };
    store.paymentEvents.push(event);

    const origin = `${req.protocol}://${req.get("host")}`;
    const portalUrl = current.portal_token ? `${origin}/portal/${current.portal_token}` : "";
    const billWa = current.mobile
      ? waLink(
          current.mobile,
          buildBillMsg(current.patient_name, current.sex, current.cash_given, current.gpay, portalUrl)
        )
      : "";

    return res.json({ ok: true, visit: current, event, bill_wa_link: billWa });
  });

  api.get("/visits/:id/payment-events", (req, res) => {
    res.json(store.paymentEvents.filter((e) => e.visit_id === req.params.id));
  });

  api.get("/visits/:id/whatsapp", (req, res) => {
    const v = store.visits.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ detail: "Visit not found" });
    const origin = `${req.protocol}://${req.get("host")}`;
    const portalUrl = v.portal_token ? `${origin}/portal/${v.portal_token}` : "";
    const reviewUrl = `${origin}/api/review/click/${v.id}`;

    const drReport = (kind: string, report: string) =>
      v.doctor_mobile && report
        ? waLink(v.doctor_mobile, buildDoctorReportMsg(kind, v.doctor_name, v.patient_name, report))
        : "";

    return res.json({
      patient_welcome: waLink(v.mobile, buildWelcomeMsg(v.patient_name, v.sex)),
      patient_bill: waLink(
        v.mobile,
        buildBillMsg(v.patient_name, v.sex, v.cash_given, v.gpay, portalUrl)
      ),
      patient_review: waLink(v.mobile, buildReviewMsg(v.patient_name, v.sex, reviewUrl)),
      patient_appointment: waLink(v.mobile, buildAppointmentMsg(v.patient_name, v.sex)),
      doctor_xray: drReport("X-ray", v.xray_report),
      doctor_usg: drReport("USG", v.usg_report),
      doctor_ecg: drReport("ECG", v.ecg_findings),
      portal_url: portalUrl,
    });
  });

  const ALLOWED_SENT_KINDS = new Set([
    "welcome", "bill", "review", "appointment", "doctor_xray", "doctor_usg", "doctor_ecg", "anc",
  ]);

  api.post("/visits/:id/mark-sent/:kind", (req, res) => {
    const { id, kind } = req.params;
    if (!ALLOWED_SENT_KINDS.has(kind)) return res.status(400).json({ detail: "Invalid kind" });
    const v = store.visits.find((x) => x.id === id);
    if (!v) return res.status(404).json({ detail: "Visit not found" });
    const stamp = nowIso();
    v.sent_flags = { ...(v.sent_flags || {}), [kind]: stamp };
    v.status = advanceStatus(v.status, kind);
    v.updated_at = stamp;
    return res.json({ kind, sent_at: stamp, status: v.status });
  });

  api.post("/visits/:id/unmark-sent/:kind", (req, res) => {
    const { id, kind } = req.params;
    if (!ALLOWED_SENT_KINDS.has(kind)) return res.status(400).json({ detail: "Invalid kind" });
    const v = store.visits.find((x) => x.id === id);
    if (!v) return res.status(404).json({ detail: "Visit not found" });
    if (v.sent_flags) {
      delete (v.sent_flags as Record<string, unknown>)[kind];
    }
    v.updated_at = nowIso();
    return res.json({ kind, cleared: true });
  });

  // PDF endpoints for visits
  const sendBillPdf = (v: Visit, res: Response) => {
    const lines = [
      `Patient ID : ${v.patient_id}    Date: ${v.date} ${v.time}`,
      `Patient    : ${v.patient_name} (${v.sex || "-"}/${v.age ?? "-"})  Mobile: ${v.mobile || "-"}`,
      `Referred By: ${v.doctor_name || "JMDC"}`,
      "------------------------------------------------------------------------",
      "ORDERED TESTS:",
      ...(v.tests || []).map(
        (t, i) => `  ${i + 1}. ${t.name.padEnd(46, " ")} Rs ${Number(t.price || 0).toFixed(0)}`
      ),
      "------------------------------------------------------------------------",
      `Test Total  : Rs ${v.test_total.toFixed(0)}`,
      `Discount    : Rs ${v.discount.toFixed(0)}`,
      `Net Payable : Rs ${v.payable.toFixed(0)}`,
      `Paid (GPay) : Rs ${v.gpay.toFixed(0)}   Paid (Cash): Rs ${v.cash_given.toFixed(0)}`,
      `Balance Due : Rs ${v.cash_balance.toFixed(0)}`,
      `Status      : ${v.status}`,
    ];
    const buf = buildSimplePdf("DIAGNOSTIC BILL / RECEIPT", lines);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="Bill-${v.patient_id}.pdf"`);
    res.send(buf);
  };

  const sendEcgPdf = (v: Visit, res: Response) => {
    const lines = [
      `Patient ID : ${v.patient_id}    Date: ${v.date} ${v.time}`,
      `Patient    : ${v.patient_name} (${v.sex || "-"}/${v.age ?? "-"})`,
      `Referred By: ${v.doctor_name || "JMDC"}`,
      "------------------------------------------------------------------------",
      "ECG FINDINGS / INTERPRETATION:",
      "",
      v.ecg_findings || "Findings pending.",
      "",
      "------------------------------------------------------------------------",
      "Reported by: J M Diagnostic & Diabetes Centre",
    ];
    const buf = buildSimplePdf("ELECTROCARDIOGRAM (ECG) REPORT", lines);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="ECG-${v.patient_id}.pdf"`);
    res.send(buf);
  };

  api.get("/visits/:id/bill.pdf", (req, res) => {
    const v = store.visits.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ detail: "Visit not found" });
    return sendBillPdf(v, res);
  });

  api.get("/visits/:id/receipt.pdf", (req, res) => {
    const v = store.visits.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ detail: "Visit not found" });
    return sendBillPdf(v, res);
  });

  api.get("/visits/:id/ecg.pdf", (req, res) => {
    const v = store.visits.find((x) => x.id === req.params.id);
    if (!v) return res.status(404).json({ detail: "Visit not found" });
    return sendEcgPdf(v, res);
  });

  // Patient Portal
  api.get("/portal/:token", (req, res) => {
    const token = req.params.token;
    const v = store.visits.find((x) => x.portal_token === token);
    if (!v) return res.status(404).json({ detail: "Not found" });
    return res.json({
      token,
      visit_id: v.id,
      patient_id: v.patient_id,
      patient_name: v.patient_name,
      date: v.date,
      time: v.time,
      doctor_name: v.doctor_name,
      tests: (v.tests || []).map((t) => ({ name: t.name, price: Number(t.price || 0) })),
      test_total: v.test_total,
      discount: v.discount,
      payable: v.payable,
      gpay: v.gpay,
      cash_given: v.cash_given,
      cash_balance: v.cash_balance,
      status: v.status,
      usg_report: v.usg_report,
      xray_report: v.xray_report,
      ecg_findings: v.ecg_findings,
      advice: v.advice,
    });
  });

  api.get("/portal/:token/bill.pdf", (req, res) => {
    const v = store.visits.find((x) => x.portal_token === req.params.token);
    if (!v) return res.status(404).json({ detail: "Not found" });
    return sendBillPdf(v, res);
  });

  api.get("/portal/:token/ecg.pdf", (req, res) => {
    const v = store.visits.find((x) => x.portal_token === req.params.token);
    if (!v) return res.status(404).json({ detail: "Not found" });
    return sendEcgPdf(v, res);
  });

  // Reviews
  api.get("/review/click/:visitId", (req, res) => {
    const v = store.visits.find((x) => x.id === req.params.visitId);
    const now = nowIso();
    if (v) {
      store.reviewEvents.push({
        id: newId(),
        visit_id: v.id,
        patient_id: v.patient_id,
        patient_name: v.patient_name,
        mobile: v.mobile,
        clicked_at: now,
      });
      if (!v.review_clicked_at) v.review_clicked_at = now;
    }
    res.redirect(302, GOOGLE_REVIEW_URL);
  });

  api.get("/reviews/prospects", (_req, res) => {
    const out = store.visits
      .filter((v) => v.review_clicked_at && !v.review_thanked_at)
      .sort((a, b) => b.review_clicked_at.localeCompare(a.review_clicked_at))
      .map((v) => {
        const clicks = store.reviewEvents.filter((e) => e.visit_id === v.id).length || 1;
        const msg =
          `Dear ${v.patient_name || "Patient"},\n\n` +
          "Thank you for reviewing J M Diagnostic and Diabetes Centre. " +
          "Enjoy a 5% discount on your CASH payment on your next scan/test.\n\n" +
          "Team J M Diagnostic Centre | 7998874488";
        return {
          visit_id: v.id,
          patient_id: v.patient_id,
          patient_name: v.patient_name,
          mobile: v.mobile,
          doctor_name: v.doctor_name,
          clicked_at: v.review_clicked_at,
          click_count: clicks,
          wa_link: v.mobile ? waLink(v.mobile, msg) : "",
        };
      });
    res.json(out);
  });

  api.post("/reviews/:visitId/thanked", (req, res) => {
    const v = store.visits.find((x) => x.id === req.params.visitId && x.review_clicked_at);
    if (!v) return res.status(404).json({ detail: "Visit not found or has not clicked review link" });
    v.review_thanked_at = nowIso();
    return res.json({ ok: true, thanked_at: v.review_thanked_at });
  });

  // Dashboard Stats
  api.get("/dashboard/stats", (req, res) => {
    const user = getCurrentUser(req);
    const financeOk = Boolean(user && user.active && (user.role === "admin" || user.role === "finance"));
    const today = todayIST();
    const first = today.slice(0, 8) + "01";
    const nextFirst = nextMonthFirst(today);

    const todayVisits = store.visits.filter((v) => v.date === today).length;
    const inProcess = store.visits.filter((v) => v.status !== "Completed").length;
    const completed = store.visits.filter((v) => v.status === "Completed").length;

    const month = { revenue: 0, collected: 0, rc: 0, count: 0 };
    const pending = { total: 0, count: 0 };
    const typeMap = new Map<string, { type: string; count: number; revenue: number }>();
    const referralSplit = {
      referral: { count: 0, revenue: 0, rc: 0 },
      walkin: { count: 0, revenue: 0, rc: 0 },
    };

    if (financeOk) {
      for (const v of store.visits) {
        if (v.cash_balance > 0) {
          pending.total += v.cash_balance;
          pending.count += 1;
        }
        if (v.date >= first && v.date < nextFirst) {
          month.revenue += v.test_total;
          month.collected += v.gpay + v.cash_given;
          month.rc += v.total_rc;
          month.count += 1;
          for (const t of v.tests || []) {
            const typ = t.type || "Other";
            const cur = typeMap.get(typ) || { type: typ, count: 0, revenue: 0 };
            cur.count += 1;
            cur.revenue += Number(t.price || 0);
            typeMap.set(typ, cur);
          }
          const isWalkin = !v.doctor_name || v.doctor_name === "JMDC" || v.doctor_name === "Self";
          const bucket = isWalkin ? referralSplit.walkin : referralSplit.referral;
          bucket.count += 1;
          bucket.revenue += v.test_total;
          bucket.rc += v.tentative_rc;
        }
      }
    }

    let ancToday = 0;
    for (const v of store.visits) {
      if (!v.lmp) continue;
      if ((v.doctor_name || "").trim().toLowerCase() === "bhabha") continue;
      const flag = `${v.advice || ""} ${v.known_case_of || ""}`.toLowerCase();
      if (flag.includes("dnd") || flag.includes("abnormal")) continue;
      const [, nextS] = computeNextAnc(v.tests || [], v.lmp);
      if (nextS === today) ancToday++;
    }

    const recent = [...store.visits]
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))
      .slice(0, 10);

    const ratio =
      referralSplit.referral.rc > 0
        ? Math.round((referralSplit.referral.revenue / referralSplit.referral.rc) * 100) / 100
        : null;

    res.json({
      today,
      today_visits: todayVisits,
      in_process: inProcess,
      completed,
      month,
      pending,
      anc_today: ancToday,
      type_breakdown: Array.from(typeMap.values()),
      recent,
      finance_access: financeOk,
      referral_split: referralSplit,
      referral_efficiency_ratio: ratio,
    });
  });

  // RC Reports
  api.get("/reports/rc", (req, res) => {
    const month = String(req.query.month || todayIST().slice(0, 7));
    const report = buildRcReport(month);
    if (!report) return res.status(400).json({ detail: "month must be YYYY-MM" });
    return res.json(report);
  });

  api.get("/reports/rc.pdf", (req, res) => {
    const month = String(req.query.month || todayIST().slice(0, 7));
    const report = buildRcReport(month);
    if (!report) return res.status(400).json({ detail: "month must be YYYY-MM" });
    const lines = [
      `Month: ${monthLabel(month)}   Total Visits: ${report.total.count}   Total RC: Rs ${report.total.rc.toFixed(0)}`,
      "------------------------------------------------------------------------",
      ...report.groups.map(
        (g) => `${g.doctor.padEnd(32, " ")} Visits: ${String(g.count).padStart(3, " ")}   Rev: Rs ${g.revenue.toFixed(0).padStart(7, " ")}   RC: Rs ${g.rc.toFixed(0)}`
      ),
    ];
    const buf = buildSimplePdf(`MONTHLY REFERRAL COMMISSION (RC) REPORT - ${monthLabel(month)}`, lines);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="RC_Report_${month}.pdf"`);
    res.send(buf);
  });

  api.post("/reports/rc/email", (req, res) => {
    const user = getCurrentUser(req);
    const month = String(req.query.month || previousMonthYYYYMM());
    const recipient = String(req.query.recipient || process.env.RC_REPORT_RECIPIENT || "drprashant@jmdiagnostic.org");
    const data = buildRcReport(month);
    if (!data) return res.status(400).json({ detail: "month must be YYYY-MM" });
    const hash = crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
    const snap = {
      id: newId(),
      month,
      month_label: monthLabel(month),
      recipient,
      trigger: "manual",
      sent_at: nowIso(),
      actor_email: user?.email || "",
      doctors_with_rc: data.groups.length,
      total_rc: data.total.rc,
      total_revenue: data.total.revenue,
      pdf_sha256: hash,
      groups: data.groups.map((g) => ({ doctor: g.doctor, count: g.count, rc: g.rc, revenue: g.revenue })),
    };
    store.payoutLedger.unshift(snap);
    store.rcEmailEvents.unshift({
      id: newId(),
      month,
      recipient,
      status: "logged_locally",
      created_at: nowIso(),
    });
    res.json({
      ok: true,
      recipient,
      month,
      doctors_with_rc: data.groups.length,
      total_rc: data.total.rc,
      ledger_id: snap.id,
      pdf_sha256: hash,
    });
  });

  api.get("/reports/rc/ledger", (req, res) => {
    const month = String(req.query.month || "").trim();
    const rows = month
      ? store.payoutLedger.filter((r) => r.month === month)
      : store.payoutLedger;
    res.json({ count: rows.length, snapshots: rows });
  });

  api.get("/reports/rc/schedule", (_req, res) => {
    res.json({
      resend_configured: Boolean((process.env.RESEND_API_KEY || "").trim()),
      recipient: process.env.RC_REPORT_RECIPIENT || "",
      sender: process.env.SENDER_EMAIL || "",
      timezone: process.env.SCHEDULER_TZ || "Asia/Kolkata",
      job: null,
      recent_events: store.rcEmailEvents.slice(0, 10),
    });
  });

  // Payment Alerts
  api.get("/reports/payment-alerts", (_req, res) => {
    const today = todayIST();
    const rows = store.visits
      .filter((v) => v.cash_balance > 0 && v.date < today)
      .sort((a, b) => a.date.localeCompare(b.date));
    res.json(rows);
  });

  // ANC Follow-ups
  api.get("/anc/followups", (req, res) => {
    const includeExcluded = String(req.query.include_excluded || "") === "true";
    const todayS = todayIST();
    const todayDt = parseDateFlexible(todayS)!;
    const windowStart = new Date(todayDt.getTime() - 7 * 86400000);
    const windowEnd = new Date(todayDt.getTime() + 7 * 86400000);

    const dueToday: Record<string, unknown>[] = [];
    const upcoming: Record<string, unknown>[] = [];
    const overdue: Record<string, unknown>[] = [];
    const excludedRows: Record<string, unknown>[] = [];
    let skippedBhabha = 0;
    let skippedDnd = 0;

    for (const v of store.visits) {
      if (!v.lmp) continue;
      const doctorName = (v.doctor_name || "").trim();
      let excludedReason: string | null = null;
      if (doctorName.toLowerCase() === "bhabha") {
        skippedBhabha++;
        excludedReason = "Bhabha (MTP)";
      } else {
        const hay = `${v.advice || ""} ${v.known_case_of || ""}`.toLowerCase();
        if (hay.includes("dnd")) {
          skippedDnd++;
          excludedReason = "DND";
        } else if (hay.includes("abnormal")) {
          skippedDnd++;
          excludedReason = "Abnormal";
        }
      }

      const [nextLabel, nextDateS] = computeNextAnc(v.tests || [], v.lmp);
      const nextDt = nextDateS ? parseDateFlexible(nextDateS) : null;
      const inWindow = Boolean(nextDt && nextDt >= windowStart && nextDt <= windowEnd);

      if (excludedReason) {
        if (includeExcluded && inWindow) {
          excludedRows.push({
            id: v.id,
            patient_id: v.patient_id,
            patient_name: v.patient_name,
            mobile: v.mobile,
            doctor_name: doctorName,
            advice: v.advice,
            known_case_of: v.known_case_of,
            next_scan: nextLabel || "",
            next_anc_date: nextDateS || "",
            reason: excludedReason,
          });
        }
        continue;
      }

      if (!nextLabel || !nextDateS || !nextDt || !inWindow) continue;
      const daysDelta = Math.round((nextDt.getTime() - todayDt.getTime()) / 86400000);
      const prevScan = (v.tests || []).map((t) => t.name).join(", ");
      const msg = buildAncMsg(v.patient_name, prevScan, nextDateS);
      const row = {
        id: v.id,
        patient_id: v.patient_id,
        patient_name: v.patient_name,
        mobile: v.mobile,
        doctor_name: doctorName,
        current_tests: prevScan,
        next_scan: nextLabel,
        next_anc_date: nextDateS,
        lmp: v.lmp,
        days_delta: daysDelta,
        wa_link: waLink(v.mobile, msg),
        label:
          daysDelta === 0
            ? "Due Today"
            : daysDelta > 0
              ? `In ${daysDelta} day${daysDelta !== 1 ? "s" : ""}`
              : `${-daysDelta} day${-daysDelta !== 1 ? "s" : ""} overdue`,
      };
      if (daysDelta === 0) dueToday.push(row);
      else if (daysDelta > 0) upcoming.push(row);
      else overdue.push(row);
    }

    overdue.sort((a, b) => Number(a.days_delta) - Number(b.days_delta));
    upcoming.sort((a, b) => Number(a.days_delta) - Number(b.days_delta));

    res.json({
      today: dueToday,
      upcoming,
      overdue,
      missed: overdue,
      window: {
        from: windowStart.toISOString().slice(0, 10),
        to: windowEnd.toISOString().slice(0, 10),
      },
      today_date: todayS,
      exclusions: { bhabha_mtp: skippedBhabha, dnd_or_abnormal: skippedDnd },
      excluded: includeExcluded ? excludedRows : [],
    });
  });

  // EOD Cash Sheet
  api.get("/reports/eod", (req, res) => {
    const day = String(req.query.date || todayIST());
    res.json(buildEodReport(day));
  });

  api.get("/reports/eod.pdf", (req, res) => {
    const day = String(req.query.date || todayIST());
    const data = buildEodReport(day);
    const lines = [
      `Date: ${day}   Visits: ${data.totals.count}   Revenue: Rs ${data.totals.revenue.toFixed(0)}`,
      `Cash: Rs ${data.totals.cash.toFixed(0)}   GPay: Rs ${data.totals.gpay.toFixed(0)}   Balance: Rs ${data.totals.balance.toFixed(0)}`,
      "------------------------------------------------------------------------",
      ...data.visits.map(
        (v: Record<string, unknown>) =>
          `${String(v.time || "").slice(0, 5)} ${String(v.patient_name || "").slice(0, 24).padEnd(25, " ")} Total:${String(v.test_total).padStart(6, " ")} GPay:${String(v.gpay).padStart(6, " ")} Cash:${String(v.cash_given).padStart(6, " ")}`
      ),
    ];
    const buf = buildSimplePdf(`END-OF-DAY CASH SHEET - ${day}`, lines);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="EOD_CashSheet_${day}.pdf"`);
    res.send(buf);
  });

  // Patient Master
  api.get("/reports/patient-master", (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    const dormantDays = Number(req.query.dormant_days || 0);
    const minLtv = Number(req.query.min_ltv || 0);
    const onlyUnsent = String(req.query.only_unsent || "") === "true";

    const todayDt = parseDateFlexible(todayIST())!;
    const grouped = new Map<
      string,
      {
        mobile: string;
        patient_name: string;
        sex: string;
        age: number | null;
        visit_count: number;
        lifetime_value: number;
        lifetime_paid: number;
        lifetime_balance: number;
        lifetime_discount: number;
        last_visit_date: string;
        first_visit_date: string;
        doctors: Set<string>;
      }
    >();

    const sorted = [...store.visits].sort(
      (a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time)
    );
    for (const v of sorted) {
      if (q && !v.patient_name.toLowerCase().includes(q) && !v.mobile.toLowerCase().includes(q)) {
        continue;
      }
      const key = (v.mobile || "").trim() || v.patient_id;
      let g = grouped.get(key);
      if (!g) {
        g = {
          mobile: v.mobile,
          patient_name: v.patient_name,
          sex: v.sex,
          age: v.age,
          visit_count: 0,
          lifetime_value: 0,
          lifetime_paid: 0,
          lifetime_balance: 0,
          lifetime_discount: 0,
          last_visit_date: v.date,
          first_visit_date: v.date,
          doctors: new Set<string>(),
        };
        grouped.set(key, g);
      }
      g.visit_count += 1;
      g.lifetime_value += v.test_total;
      g.lifetime_paid += v.gpay + v.cash_given;
      g.lifetime_balance += v.cash_balance;
      g.lifetime_discount += v.discount;
      if (v.date < g.first_visit_date) g.first_visit_date = v.date;
      if (v.date > g.last_visit_date) g.last_visit_date = v.date;
      g.doctors.add(v.doctor_name?.trim() || "JMDC");
    }

    const rows: Record<string, unknown>[] = [];
    const totals = {
      unique_patients: 0,
      total_visits: 0,
      lifetime_value: 0,
      lifetime_paid: 0,
      lifetime_balance: 0,
    };
    const dormant90 = { count: 0, value: 0 };

    for (const g of Array.from(grouped.values()).sort((a, b) => b.lifetime_value - a.lifetime_value)) {
      const lv = parseDateFlexible(g.last_visit_date);
      const daysSince = lv ? Math.round((todayDt.getTime() - lv.getTime()) / 86400000) : null;
      const monthsSince = daysSince !== null ? Math.max(1, Math.floor(daysSince / 30)) : null;
      const mob = (g.mobile || "").trim();
      const reeng = store.reengagementLog.get(mob)?.sent_at || null;

      if (dormantDays > 0 && (daysSince === null || daysSince < dormantDays)) continue;
      if (minLtv > 0 && g.lifetime_value < minLtv) continue;
      if (onlyUnsent && reeng) continue;

      rows.push({
        mobile: g.mobile,
        patient_name: g.patient_name,
        sex: g.sex,
        age: g.age,
        visit_count: g.visit_count,
        lifetime_value: g.lifetime_value,
        lifetime_paid: g.lifetime_paid,
        lifetime_balance: g.lifetime_balance,
        lifetime_discount: g.lifetime_discount,
        last_visit_date: g.last_visit_date,
        first_visit_date: g.first_visit_date,
        doctors: Array.from(g.doctors).sort(),
        days_since_last_visit: daysSince,
        months_since_last_visit: monthsSince,
        reengaged_at: reeng,
        wa_reengagement_link:
          mob && monthsSince !== null
            ? waLink(mob, buildReengagementMsg(g.patient_name, g.sex, monthsSince))
            : "",
      });

      totals.unique_patients += 1;
      totals.total_visits += g.visit_count;
      totals.lifetime_value += g.lifetime_value;
      totals.lifetime_paid += g.lifetime_paid;
      totals.lifetime_balance += g.lifetime_balance;
      if (daysSince !== null && daysSince >= 90) {
        dormant90.count += 1;
        dormant90.value += g.lifetime_value;
      }
    }

    res.json({ rows, totals, dormant_90plus: dormant90 });
  });

  api.post("/reports/patient-master/mark-reengaged", (req, res) => {
    const mob = String(req.body?.mobile || "").trim();
    if (!mob) return res.status(400).json({ detail: "mobile is required" });
    const stamp = nowIso();
    store.reengagementLog.set(mob, {
      mobile: mob,
      patient_name: String(req.body?.patient_name || ""),
      sent_at: stamp,
    });
    return res.json({ mobile: mob, sent_at: stamp });
  });

  api.post("/reports/patient-master/unmark-reengaged", (req, res) => {
    const mob = String(req.body?.mobile || "").trim();
    if (!mob) return res.status(400).json({ detail: "mobile is required" });
    store.reengagementLog.delete(mob);
    return res.json({ mobile: mob, cleared: true });
  });

  // Discount Audit
  api.get("/reports/discount-audit", (req, res) => {
    const threshold = Number(req.query.threshold ?? 100);
    const month = String(req.query.month || "").trim();
    let list = store.visits.filter((v) => v.discount >= threshold);
    if (month) {
      const start = `${month}-01`;
      const end = nextMonthFirst(start);
      list = list.filter((v) => v.date >= start && v.date < end);
    }
    list = [...list].sort((a, b) => b.discount - a.discount || b.date.localeCompare(a.date));

    let totalDiscount = 0;
    const byStaff = new Map<string, { staff: string; count: number; total_discount: number }>();
    const rows = list.map((d) => {
      totalDiscount += d.discount;
      const s = (d.staff || "— Unknown —").trim() || "— Unknown —";
      const cur = byStaff.get(s) || { staff: s, count: 0, total_discount: 0 };
      cur.count += 1;
      cur.total_discount += d.discount;
      byStaff.set(s, cur);
      return {
        id: d.id,
        patient_id: d.patient_id,
        date: d.date,
        patient_name: d.patient_name,
        mobile: d.mobile,
        doctor_name: d.doctor_name,
        staff: d.staff,
        test_total: d.test_total,
        discount: d.discount,
        payable: d.payable,
        tests: (d.tests || []).map((t) => t.name).join(", "),
      };
    });

    res.json({
      threshold,
      month: month || null,
      rows,
      total_discount: totalDiscount,
      count: rows.length,
      by_staff: Array.from(byStaff.values()).sort((a, b) => b.total_discount - a.total_discount),
    });
  });

  // ECG Reports Registry
  api.get("/reports/ecg", (req, res) => {
    const month = String(req.query.month || "").trim();
    const onlyFindings = String(req.query.only_with_findings || "") === "true";
    const q = String(req.query.q || "").trim().toLowerCase();

    let list = store.visits.filter((v) => (v.tests || []).some((t) => t.type === "ECG"));
    if (onlyFindings) list = list.filter((v) => Boolean(v.ecg_findings));
    if (q) {
      list = list.filter(
        (v) =>
          v.patient_name.toLowerCase().includes(q) || v.doctor_name.toLowerCase().includes(q)
      );
    }
    if (month) {
      const start = `${month}-01`;
      const end = nextMonthFirst(start);
      list = list.filter((v) => v.date >= start && v.date < end);
    }

    const rows = [...list]
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))
      .map((d) => ({
        id: d.id,
        patient_id: d.patient_id,
        date: d.date,
        time: d.time,
        patient_name: d.patient_name,
        sex: d.sex,
        age: d.age,
        mobile: d.mobile,
        doctor_name: d.doctor_name,
        doctor_mobile: d.doctor_mobile,
        ecg_findings: d.ecg_findings,
        status: d.status,
        sent_flags: d.sent_flags || {},
      }));

    res.json({
      rows,
      count: rows.length,
      with_findings: rows.filter((r) => Boolean(r.ecg_findings)).length,
    });
  });

  // Monthly Report
  api.get("/reports/monthly", (req, res) => {
    const month = String(req.query.month || todayIST().slice(0, 7));
    const data = buildMonthlyGroups(month);
    if (!data) return res.status(400).json({ detail: "month must be YYYY-MM" });
    return res.json(data);
  });

  api.get("/reports/monthly.pdf", (req, res) => {
    const month = String(req.query.month || todayIST().slice(0, 7));
    const doctor = String(req.query.doctor || "").trim();
    const data = buildMonthlyGroups(month);
    if (!data) return res.status(400).json({ detail: "month must be YYYY-MM" });

    if (doctor) {
      const target = data.groups.find(
        (g) => g.doctor.trim().toLowerCase() === doctor.toLowerCase()
      );
      if (!target) return res.status(404).json({ detail: "No visits for that doctor" });
      const lines = [
        `Doctor: ${target.doctor}   Month: ${monthLabel(month)}`,
        `Visits: ${target.count}   Revenue: Rs ${target.revenue.toFixed(0)}   RC: Rs ${target.rc.toFixed(0)}`,
        "------------------------------------------------------------------------",
        ...target.rows.map(
          (r: Record<string, unknown>) =>
            `${r.date} ${String(r.patient || "").slice(0, 22).padEnd(23, " ")} Total: Rs ${Number(r.test_total || 0).toFixed(0).padStart(6, " ")}  RC: Rs ${Number(r.tentative_rc || 0).toFixed(0)}`
        ),
      ];
      const buf = buildSimplePdf(`DOCTOR PAYOUT STATEMENT - ${target.doctor}`, lines);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="RC_Payout_${target.doctor.replace(/\s+/g, "_")}_${month}.pdf"`
      );
      return res.send(buf);
    }

    const lines = [
      `Month: ${monthLabel(month)}   Visits: ${data.total.count}   Revenue: Rs ${data.total.revenue.toFixed(0)}   Collected: Rs ${data.total.collected.toFixed(0)}`,
      "------------------------------------------------------------------------",
      ...data.groups.map(
        (g) =>
          `${g.doctor.slice(0, 28).padEnd(29, " ")} V:${String(g.count).padStart(3, " ")} Rev:${g.revenue.toFixed(0).padStart(7, " ")} Col:${g.collected.toFixed(0).padStart(7, " ")} RC:${g.rc.toFixed(0).padStart(6, " ")}`
      ),
    ];
    const buf = buildSimplePdf(`MONTHLY CLOSE-OUT REPORT - ${monthLabel(month)}`, lines);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="Monthly_Report_${month}.pdf"`);
    return res.send(buf);
  });

  // Reminders Queue
  api.get("/reminders/queue", (_req, res) => {
    const todayS = todayIST();
    const weekLater = formatDateYYYYMMDD(getISTDate(7));
    const weekAgo = formatDateYYYYMMDD(getISTDate(-7));

    const welcomes: Record<string, unknown>[] = [];
    const bills: Record<string, unknown>[] = [];
    const doctorReports: Record<string, unknown>[] = [];
    const reviews: Record<string, unknown>[] = [];
    const appointments: Record<string, unknown>[] = [];

    const sorted = [...store.visits].sort(
      (a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time)
    );
    for (const v of sorted) {
      const sf = v.sent_flags || {};
      const isToday = v.date === todayS;
      const isRecent = v.date >= weekAgo;
      const common = {
        id: v.id,
        patient_id: v.patient_id,
        patient_name: v.patient_name,
        mobile: v.mobile,
        doctor_name: v.doctor_name,
        date: v.date,
      };

      if (isToday && v.mobile && !sf.welcome) {
        welcomes.push({
          ...common,
          kind: "welcome",
          wa_link: waLink(v.mobile, buildWelcomeMsg(v.patient_name, v.sex)),
        });
      }
      if (isToday && v.mobile && v.cash_balance === 0 && v.test_total > 0 && !sf.bill) {
        bills.push({
          ...common,
          kind: "bill",
          wa_link: waLink(
            v.mobile,
            buildBillMsg(v.patient_name, v.sex, v.cash_given, v.gpay)
          ),
        });
      }
      const drSpecs: Array<[string, keyof Visit, keyof SentFlags]> = [
        ["X-ray", "xray_report", "doctor_xray"],
        ["USG", "usg_report", "doctor_usg"],
        ["ECG", "ecg_findings", "doctor_ecg"],
      ];
      for (const [typ, field, key] of drSpecs) {
        const rep = String(v[field] || "");
        if (isRecent && rep && v.doctor_mobile && !sf[key]) {
          doctorReports.push({
            ...common,
            kind: key,
            kind_label: `${typ} report`,
            report_snippet: rep.slice(0, 80),
            doctor_mobile: v.doctor_mobile,
            wa_link: waLink(
              v.doctor_mobile,
              buildDoctorReportMsg(typ, v.doctor_name, v.patient_name, rep)
            ),
          });
        }
      }
      if (isRecent && v.mobile && v.status === "Completed" && !sf.review) {
        reviews.push({
          ...common,
          kind: "review",
          wa_link: waLink(v.mobile, buildReviewMsg(v.patient_name, v.sex)),
        });
      }
      if (
        v.mobile &&
        v.next_appointment_date &&
        v.next_appointment_date >= todayS &&
        v.next_appointment_date <= weekLater &&
        !sf.appointment
      ) {
        appointments.push({
          ...common,
          kind: "appointment",
          next_date: v.next_appointment_date,
          reason: v.next_appointment_reason || "",
          wa_link: waLink(v.mobile, buildAppointmentMsg(v.patient_name, v.sex)),
        });
      }
    }

    res.json({
      welcomes,
      bills,
      doctor_reports: doctorReports,
      reviews,
      appointments,
      counts: {
        welcomes: welcomes.length,
        bills: bills.length,
        doctor_reports: doctorReports.length,
        reviews: reviews.length,
        appointments: appointments.length,
      },
    });
  });

  // CSV Import (accepts multipart/form-data or text/csv)
  api.post(
    "/import/csv",
    express.raw({ type: () => true, limit: "25mb" }),
    (req, res) => {
      const replaceAll = String(req.query.replace_all || "") === "true";
      const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ""));
      let csvText = rawBuf.toString("utf8");

      const contentType = req.headers["content-type"] || "";
      if (contentType.includes("multipart/form-data")) {
        const m = /boundary=([^\s;]+)/i.exec(contentType);
        if (m) {
          const boundary = `--${m[1]}`;
          const parts = csvText.split(boundary);
          const filePart = parts.find((p) => p.includes("filename="));
          if (filePart) {
            const sep = filePart.indexOf("\r\n\r\n");
            if (sep >= 0) {
              csvText = filePart.slice(sep + 4).replace(/\r\n--$/, "").trim();
            }
          }
        }
      }

      const rows = parseCSVRows(csvText);
      if (replaceAll) store.visits = [];

      let inserted = 0;
      let updated = 0;
      for (const r of rows) {
        const patientName =
          r["Patient Name"] || r["patient_name"] || r["Name"] || r["PATIENT"] || "";
        if (!patientName) continue;
        const pid = r["Patient ID"] || r["patient_id"] || r["ID"] || "";
        const testNameStr = r["Tests"] || r["Test"] || r["tests"] || "";
        const testTotalVal = parsePrice(r["Test Total"] || r["Charges"] || r["Total"] || 0);
        const testLines: TestLine[] = testNameStr
          ? testNameStr.split(/[,;]/).map((n, idx, arr) => {
              const trimmed = n.trim();
              const match = store.tests.find((t) => t.name.toLowerCase() === trimmed.toLowerCase());
              return {
                name: trimmed,
                code: match?.code || genCode(trimmed),
                type: match?.type || "Other",
                price: match?.price ?? (idx === 0 ? testTotalVal : arr.length ? 0 : 0),
              };
            })
          : [];

        const v = makeVisit({
          patient_id: pid || undefined,
          date: r["Date"] || r["date"] || todayIST(),
          time: r["Time"] || r["time"] || "10:00:00",
          patient_name: patientName,
          sex: r["Sex"] || r["sex"] || "",
          age: r["Age"] ? parseInt(r["Age"], 10) || null : null,
          mobile: r["Mobile"] || r["mobile"] || r["Phone"] || "",
          doctor_name: r["Doctor"] || r["Doctor Name"] || r["doctor_name"] || "JMDC",
          tests: testLines,
          discount: parsePrice(r["Discount"] || r["discount"] || 0),
          gpay: parsePrice(r["GPay"] || r["gpay"] || 0),
          cash_given: parsePrice(r["Cash"] || r["Cash Given"] || r["cash_given"] || 0),
          staff: r["Staff"] || r["staff"] || "",
          lmp: r["LMP"] || r["lmp"] || "",
        });

        const existingIdx = pid ? store.visits.findIndex((x) => x.patient_id === pid) : -1;
        if (existingIdx >= 0) {
          v.id = store.visits[existingIdx].id;
          store.visits[existingIdx] = v;
          updated++;
        } else {
          store.visits.push(v);
          inserted++;
        }
      }

      res.json({ parsed: rows.length, inserted, updated, skipped: 0 });
    }
  );

  app.use("/api", api);

  // Serve CRA frontend build
  const buildPath = path.join(process.cwd(), "frontend", "build");
  if (!fs.existsSync(path.join(buildPath, "index.html"))) {
    console.log("frontend/build not found — building frontend...");
    execSync("npm run build --workspace=frontend", { stdio: "inherit" });
  }

  app.use(express.static(buildPath));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(buildPath, "index.html"));
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
