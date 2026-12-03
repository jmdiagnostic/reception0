import React from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { Toaster } from "sonner";

import Dashboard from "@/pages/Dashboard";
import Visits from "@/pages/Visits";
import VisitForm from "@/pages/VisitForm";
import VisitDetail from "@/pages/VisitDetail";
import TestMaster from "@/pages/TestMaster";
import Doctors from "@/pages/Doctors";
import ANC from "@/pages/ANC";
import RCReport from "@/pages/RCReport";
import Portal from "@/pages/Portal";
import ReviewProspects from "@/pages/ReviewProspects";
import PaymentAlerts from "@/pages/PaymentAlerts";
import Reminders from "@/pages/Reminders";
import ImportCSV from "@/pages/ImportCSV";
import MonthlyReport from "@/pages/MonthlyReport";
import PatientMaster from "@/pages/PatientMaster";
import DiscountAudit from "@/pages/DiscountAudit";
import ECGReports from "@/pages/ECGReports";
import EODCashSheet from "@/pages/EODCashSheet";
import AuthCallback from "@/pages/AuthCallback";
import UserManagement from "@/pages/UserManagement";
import { AuthProvider } from "@/lib/auth";

function AppRouter() {
  const location = useLocation();
  // Detect OAuth callback synchronously (before any /auth/me race)
  if (location.hash?.includes("session_id=")) {
    return <AuthCallback />;
  }
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/portal/:token" element={<Portal />} />
      <Route path="/visits" element={<Visits />} />
      <Route path="/visits/new" element={<VisitForm />} />
      <Route path="/visits/:id" element={<VisitDetail />} />
      <Route path="/visits/:id/edit" element={<VisitForm />} />
      <Route path="/reminders" element={<Reminders />} />
      <Route path="/tests" element={<TestMaster />} />
      <Route path="/doctors" element={<Doctors />} />
      <Route path="/anc" element={<ANC />} />
      <Route path="/rc-report" element={<RCReport />} />
      <Route path="/monthly" element={<MonthlyReport />} />
      <Route path="/patients" element={<PatientMaster />} />
      <Route path="/discount-audit" element={<DiscountAudit />} />
      <Route path="/ecg-reports" element={<ECGReports />} />
      <Route path="/eod" element={<EODCashSheet />} />
      <Route path="/alerts" element={<PaymentAlerts />} />
      <Route path="/import" element={<ImportCSV />} />
      <Route path="/reviews" element={<ReviewProspects />} />
      <Route path="/admin/users" element={<UserManagement />} />
    </Routes>
  );
}

function App() {
  React.useEffect(() => {
    document.title = "J M Diagnostic Centre";
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/svg+xml";
      document.head.appendChild(link);
    }
    link.href = "/logo.svg";
  }, []);
  return (
    <AuthProvider>
      <div className="App">
        <BrowserRouter>
          <AppRouter />
        </BrowserRouter>
        <Toaster richColors position="top-right" />
      </div>
    </AuthProvider>
  );
}

export default App;
