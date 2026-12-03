import axios from "axios";

const BACKEND_URL = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/$/, "");
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({
  baseURL: API,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

// Test rates
export const listTests = (params = {}) => api.get("/tests", { params }).then(r => r.data);
export const listFrequentTests = (limit = 20, days = 90) => api.get("/tests/frequent", { params: { limit, days } }).then(r => r.data);
export const createTest = (data) => api.post("/tests", data).then(r => r.data);
export const updateTest = (id, data) => api.put(`/tests/${id}`, data).then(r => r.data);
export const deleteTest = (id) => api.delete(`/tests/${id}`).then(r => r.data);
export const refreshMasters = () => api.post("/masters/refresh").then(r => r.data);

// Doctors
export const listDoctors = (params = {}) => api.get("/doctors", { params }).then(r => r.data);
export const createDoctor = (data) => api.post("/doctors", data).then(r => r.data);
export const updateDoctor = (id, data) => api.put(`/doctors/${id}`, data).then(r => r.data);
export const deleteDoctor = (id) => api.delete(`/doctors/${id}`).then(r => r.data);

// Visits
export const listVisits = (params = {}) => api.get("/visits", { params }).then(r => r.data);
export const getVisit = (id) => api.get(`/visits/${id}`).then(r => r.data);
export const createVisit = (data) => api.post("/visits", data).then(r => r.data);
export const updateVisit = (id, data) => api.put(`/visits/${id}`, data).then(r => r.data);
export const bulkReclassify = (visit_ids, doctor_name) =>
  api.post("/visits/bulk-reclassify", { visit_ids, doctor_name }).then(r => r.data);
export const listVisitAudit = (id) => api.get(`/visits/${id}/audit`).then(r => r.data);
export const deleteVisit = (id) => api.delete(`/visits/${id}`).then(r => r.data);
export const visitWhatsApp = (id) => api.get(`/visits/${id}/whatsapp`).then(r => r.data);
export const receiptPdfUrl = (id) => `${API}/visits/${id}/bill.pdf`;
export const billPdfUrl = (id) => `${API}/visits/${id}/bill.pdf`;
export const ecgPdfUrl = (id) => `${API}/visits/${id}/ecg.pdf`;
export const recordPayment = (visitId, data) => api.post(`/visits/${visitId}/payment`, data).then(r => r.data);
export const listPaymentEvents = (visitId) => api.get(`/visits/${visitId}/payment-events`).then(r => r.data);

// Dashboard & reports
export const dashboardStats = () => api.get("/dashboard/stats").then(r => r.data);
export const rcReport = (month) => api.get("/reports/rc", { params: { month } }).then(r => r.data);
export const rcPdfUrl = (month) => `${API}/reports/rc.pdf?month=${month}`;
export const emailRcReport = (month, recipient) => {
  const params = new URLSearchParams();
  if (month) params.set("month", month);
  if (recipient) params.set("recipient", recipient);
  return api.post(`/reports/rc/email?${params.toString()}`).then(r => r.data);
};
export const rcScheduleInfo = () => api.get("/reports/rc/schedule").then(r => r.data);
export const rcPayoutLedger = (month) => api.get("/reports/rc/ledger", { params: month ? { month } : {} }).then(r => r.data);
export const paymentAlerts = () => api.get("/reports/payment-alerts").then(r => r.data);
export const ancFollowups = (includeExcluded = false) =>
  api.get("/anc/followups", { params: includeExcluded ? { include_excluded: true } : {} }).then(r => r.data);

export const remindersQueue = () => api.get("/reminders/queue").then(r => r.data);
export const markSent = (visitId, kind) => api.post(`/visits/${visitId}/mark-sent/${kind}`).then(r => r.data);
export const unmarkSent = (visitId, kind) => api.post(`/visits/${visitId}/unmark-sent/${kind}`).then(r => r.data);
export const importCSV = (file, replaceAll = false) => {
  const fd = new FormData();
  fd.append("file", file);
  return api.post(`/import/csv?replace_all=${replaceAll}`, fd, { headers: { "Content-Type": "multipart/form-data" }, timeout: 120000 }).then(r => r.data);
};

export const monthlyReport = (month) => api.get("/reports/monthly", { params: { month } }).then(r => r.data);
export const monthlyPdfUrl = (month, doctor) => {
  const q = new URLSearchParams({ month });
  if (doctor) q.set("doctor", doctor);
  return `${API}/reports/monthly.pdf?${q.toString()}`;
};

export const eodReport = (day) => api.get("/reports/eod", { params: day ? { date: day } : {} }).then(r => r.data);
export const eodPdfUrl = (day) => `${API}/reports/eod.pdf${day ? `?date=${day}` : ""}`;

export const patientMaster = (params = {}) => api.get("/reports/patient-master", { params }).then(r => r.data);
export const markReengaged = (mobile, patient_name) => api.post("/reports/patient-master/mark-reengaged", { mobile, patient_name }).then(r => r.data);
export const unmarkReengaged = (mobile) => api.post("/reports/patient-master/unmark-reengaged", { mobile }).then(r => r.data);
export const discountAudit = (params = {}) => api.get("/reports/discount-audit", { params }).then(r => r.data);
export const ecgReports = (params = {}) => api.get("/reports/ecg", { params }).then(r => r.data);

export const inr = (n) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(n || 0));

// Admin — RBAC
export const listUsers = () => api.get("/admin/users").then(r => r.data);
export const updateUserRole = (user_id, payload) => api.patch(`/admin/users/${user_id}`, payload).then(r => r.data);
export const userAuditLog = (limit = 100) => api.get("/admin/users/audit", { params: { limit } }).then(r => r.data);
