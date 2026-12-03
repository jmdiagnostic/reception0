import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import Logo from "@/components/Logo";
import { GPayQRButton } from "@/components/GPayQR";
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  Stethoscope,
  FlaskConical,
  Baby,
  AlertTriangle,
  IndianRupee,
  Activity,
  Plus,
  Send,
  Upload,
  LogIn,
  LogOut,
  ShieldCheck,
  Lock,
  FileText,
  HeartPulse,
  Percent,
  UsersRound,
  Wallet,
  Star,
  UserCog,
} from "lucide-react";

const NAV_OPEN = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/visits", label: "Visits", icon: ClipboardList },
  { to: "/reminders", label: "Reminders", icon: Send },
  { to: "/ecg-reports", label: "ECG Reports", icon: HeartPulse },
  { to: "/eod", label: "EOD Cash Sheet", icon: Wallet },
  { to: "/anc", label: "ANC Follow-ups", icon: Baby },
  { to: "/tests", label: "Test Master", icon: FlaskConical },
  { to: "/doctors", label: "Doctors", icon: Stethoscope },
  { to: "/import", label: "Import CSV", icon: Upload },
  { to: "/reviews", label: "Review Prospects", icon: Star },
];

const NAV_FINANCE = [
  { to: "/patients", label: "Patient Master", icon: UsersRound },
  { to: "/alerts", label: "Payment Alerts", icon: AlertTriangle },
  { to: "/discount-audit", label: "Discount Audit", icon: Percent },
  { to: "/rc-report", label: "RC Report", icon: IndianRupee },
  { to: "/monthly", label: "Monthly Report", icon: FileText },
];

const NAV_ADMIN = [
  { to: "/admin/users", label: "User Management", icon: UserCog },
];

export default function Layout({ children }) {
  const { user, isAuthenticated, isAdmin, role, financeAccess, login, logout } = useAuth();
  return (
    <div className="min-h-screen bg-slate-50 flex" data-testid="app-layout">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-white border-r border-slate-200 flex flex-col sticky top-0 h-screen" data-testid="sidebar">
        <div className="px-6 py-6 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <Logo className="w-9 h-[52px] shrink-0" />
            <div>
              <div className="text-[13px] font-bold tracking-tight text-slate-900" style={{ fontFamily: "Manrope, sans-serif" }}>
                J M Diagnostic
              </div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-slate-500 mt-0.5">
                Centre Management
              </div>
            </div>
          </div>
        </div>

        <div className="px-3 py-4 space-y-2">
          <NavLink
            to="/visits/new"
            data-testid="nav-new-visit"
            className="flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-md bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 transition-colors"
          >
            <Plus className="w-4 h-4" /> New Visit
          </NavLink>
          <GPayQRButton
            label="Show GPay QR"
            testId="nav-gpay-qr"
            variant="outline"
            size="sm"
            className="w-full justify-center"
          />
        </div>

        <nav className="flex-1 px-3 pb-6 space-y-0.5 overflow-y-auto">
          {NAV_OPEN.map(({ to, label, icon: Icon, exact }) => (
            <NavLink
              key={to}
              to={to}
              end={exact}
              data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`
              }
            >
              <Icon className="w-4 h-4" />
              {label}
            </NavLink>
          ))}

          <div className="pt-3 mt-3 border-t border-slate-100">
            <div className="px-3 mb-1 text-[10px] uppercase tracking-[0.18em] text-slate-400 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Finance
            </div>
            {NAV_FINANCE.map(({ to, label, icon: Icon }) => {
              const locked = !financeAccess;
              return (
                <NavLink
                  key={to}
                  to={to}
                  data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-slate-900 text-white"
                        : locked
                        ? "text-slate-400"
                        : "text-slate-700 hover:bg-slate-100"
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span className="flex-1">{label}</span>
                  {locked ? <Lock className="w-3 h-3" /> : null}
                </NavLink>
              );
            })}
          </div>

          {isAdmin ? (
            <div className="pt-3 mt-3 border-t border-slate-100">
              <div className="px-3 mb-1 text-[10px] uppercase tracking-[0.18em] text-rose-600 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Admin
              </div>
              {NAV_ADMIN.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      isActive ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </NavLink>
              ))}
            </div>
          ) : null}
        </nav>

        <div className="px-4 py-4 border-t border-slate-200 space-y-2">
          {isAuthenticated ? (
            <>
              <div className="flex items-center gap-2.5">
                {user.picture ? (
                  <img src={user.picture} alt="" className="w-8 h-8 rounded-full" data-testid="user-avatar" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                    {(user.name || user.email || "?").slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-800 truncate" data-testid="user-name">{user.name || "Signed in"}</div>
                  <div className="text-[11px] text-slate-500 truncate" data-testid="user-email">{user.email}</div>
                </div>
              </div>
              {isAdmin ? (
                <div className="text-[10px] uppercase tracking-[0.18em] text-rose-700 font-semibold flex items-center gap-1" data-testid="role-badge-admin">
                  <ShieldCheck className="w-3 h-3" /> Admin access
                </div>
              ) : financeAccess ? (
                <div className="text-[10px] uppercase tracking-[0.18em] text-emerald-700 font-semibold flex items-center gap-1" data-testid="role-badge-finance">
                  <ShieldCheck className="w-3 h-3" /> Finance access
                </div>
              ) : (
                <div className="text-[10px] uppercase tracking-[0.18em] text-slate-500" data-testid="role-badge-frontdesk">Front-desk access</div>
              )}
              <button
                data-testid="logout-btn"
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            </>
          ) : (
            <>
              <div className="text-[10px] uppercase tracking-[0.18em] text-slate-500 mb-1">Signed in as</div>
              <div className="text-sm font-semibold text-slate-800">Staff · Front Desk</div>
              <button
                data-testid="login-btn"
                onClick={login}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
              >
                <LogIn className="w-4 h-4" /> Sign in with Google
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0" data-testid="main-content">
        {children}
      </main>
    </div>
  );
}

export function PageHeader({ title, subtitle, right, testId }) {
  return (
    <div className="border-b border-slate-200 bg-white sticky top-0 z-10" data-testid={testId || "page-header"}>
      <div className="px-8 py-5 flex items-start justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900" style={{ fontFamily: "Manrope, sans-serif" }}>
            {title}
          </h1>
          {subtitle ? <p className="text-sm text-slate-500 mt-1">{subtitle}</p> : null}
        </div>
        {right ? <div className="flex items-center gap-2">{right}</div> : null}
      </div>
    </div>
  );
}

export function StatusPill({ status }) {
  const map = {
    "Completed": "pill-completed",
    "In Process": "pill-inprocess",
    "Welcome Sent": "pill-sent",
    "Bill Sent": "pill-ecgdone",
    "Report Sent": "pill-updated",
    "Sent": "pill-sent",
    "ECG Done": "pill-ecgdone",
    "Receipt Updated": "pill-updated",
    "Pending": "pill-pending",
  };
  const cls = map[status] || "pill-muted";
  return <span className={`pill ${cls}`} data-testid={`status-pill-${status}`}>{status || "-"}</span>;
}

export function FinanceGate({ children, title = "Finance access restricted" }) {
  const { isAuthenticated, financeAccess, login } = useAuth();
  if (financeAccess) return children;
  return (
    <div className="card-clinical p-10 text-center" data-testid="finance-gate">
      <Lock className="w-8 h-8 mx-auto text-slate-400" />
      <div className="mt-3 text-lg font-bold text-slate-900" style={{ fontFamily: "Manrope, sans-serif" }}>{title}</div>
      <div className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
        {isAuthenticated
          ? "Your account role does not permit finance access. Please ask your administrator to promote you to Finance or Admin."
          : "Please sign in with an authorized Google account to view revenue, RC and payment alerts."}
      </div>
      {!isAuthenticated ? (
        <button
          data-testid="finance-gate-signin"
          onClick={login}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
        >
          <LogIn className="w-4 h-4" /> Sign in with Google
        </button>
      ) : null}
    </div>
  );
}
