import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Layout, { PageHeader } from "@/components/Layout";
import { listUsers, updateUserRole, userAuditLog } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Lock, ShieldCheck, UserCog, History } from "lucide-react";
import { toast } from "sonner";

const ROLES = [
  { value: "admin", label: "Admin", tone: "text-rose-700 bg-rose-50 border-rose-200" },
  { value: "finance", label: "Finance", tone: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  { value: "front_desk", label: "Front Desk", tone: "text-slate-700 bg-slate-100 border-slate-200" },
];

function RolePill({ role }) {
  const r = ROLES.find((x) => x.value === role) || ROLES[2];
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${r.tone}`} data-testid={`role-pill-${role}`}>
      {r.label}
    </span>
  );
}

export default function UserManagement() {
  const { user: me, isAdmin, isAuthenticated, login } = useAuth();
  const usersQ = useQuery({
    queryKey: ["admin-users"],
    queryFn: listUsers,
    enabled: isAdmin,
    refetchOnWindowFocus: false,
  });
  const auditQ = useQuery({
    queryKey: ["admin-users-audit"],
    queryFn: () => userAuditLog(50),
    enabled: isAdmin,
    refetchOnWindowFocus: false,
  });

  const [saving, setSaving] = useState({});

  const handleRoleChange = async (u, newRole) => {
    if (newRole === u.role) return;
    setSaving((s) => ({ ...s, [u.user_id]: true }));
    try {
      await updateUserRole(u.user_id, { role: newRole });
      toast.success(`Role updated → ${newRole}`);
      usersQ.refetch();
      auditQ.refetch();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Update failed");
    } finally {
      setSaving((s) => ({ ...s, [u.user_id]: false }));
    }
  };

  const handleActiveToggle = async (u, active) => {
    setSaving((s) => ({ ...s, [u.user_id]: true }));
    try {
      await updateUserRole(u.user_id, { active });
      toast.success(active ? "User activated" : "User deactivated (sessions revoked)");
      usersQ.refetch();
      auditQ.refetch();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Update failed");
    } finally {
      setSaving((s) => ({ ...s, [u.user_id]: false }));
    }
  };

  const users = useMemo(() => usersQ.data || [], [usersQ.data]);
  const audit = auditQ.data || [];

  if (!isAdmin) {
    return (
      <Layout>
        <PageHeader title="User Management" subtitle="Role-Based Access Control (RBAC)" testId="admin-users-header" />
        <div className="p-8">
          <div className="card-clinical p-10 text-center" data-testid="admin-gate">
            <Lock className="w-8 h-8 mx-auto text-slate-400" />
            <div className="mt-3 text-lg font-bold text-slate-900" style={{ fontFamily: "Manrope, sans-serif" }}>Admin access required</div>
            <div className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              {isAuthenticated
                ? "Only administrators can manage users and roles. Please contact Dr Prashant Shinde to request Admin access."
                : "Please sign in with an authorized Admin Google account."}
            </div>
            {!isAuthenticated ? (
              <Button data-testid="admin-gate-signin" onClick={login} className="mt-5">Sign in with Google</Button>
            ) : null}
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <PageHeader
        title="User Management"
        subtitle="Role-Based Access Control — Admin · Finance · Front Desk"
        testId="admin-users-header"
      />
      <div className="p-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ROLES.map((r) => {
            const count = users.filter((u) => u.role === r.value && u.active !== false).length;
            return (
              <div key={r.value} className="card-clinical p-4" data-testid={`role-summary-${r.value}`}>
                <div className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Active {r.label}</div>
                <div className="mt-1 text-2xl font-bold text-slate-900" style={{ fontFamily: "Manrope, sans-serif" }}>{count}</div>
              </div>
            );
          })}
        </div>

        <div className="card-clinical overflow-hidden" data-testid="admin-users-table">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
            <UserCog className="w-4 h-4 text-slate-500" />
            <div className="text-sm font-semibold text-slate-900">All users ({users.length})</div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="text-left px-5 py-2.5 font-semibold">User</th>
                  <th className="text-left px-5 py-2.5 font-semibold">Email</th>
                  <th className="text-left px-5 py-2.5 font-semibold">Role</th>
                  <th className="text-left px-5 py-2.5 font-semibold">Active</th>
                  <th className="text-left px-5 py-2.5 font-semibold">Last login</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersQ.isLoading ? (
                  <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-500">Loading…</td></tr>
                ) : users.length === 0 ? (
                  <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-500">No users yet</td></tr>
                ) : users.map((u) => {
                  const isMe = me && u.user_id === me.user_id;
                  const isSaving = !!saving[u.user_id];
                  return (
                    <tr key={u.user_id} data-testid={`user-row-${u.user_id}`} className={u.active === false ? "bg-slate-50/60" : ""}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          {u.picture ? (
                            <img src={u.picture} alt="" className="w-7 h-7 rounded-full" />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center">
                              {(u.name || u.email || "?").slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              {u.name || "—"}
                              {isMe ? <span className="text-[10px] uppercase tracking-wider text-sky-700 bg-sky-50 px-1.5 rounded">you</span> : null}
                              {u.admin_access ? <ShieldCheck className="w-3.5 h-3.5 text-rose-600" /> : null}
                            </div>
                            <div className="text-[11px] text-slate-500">Member since {(u.created_at || "").slice(0, 10) || "—"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-700">{u.email}</td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <RolePill role={u.role} />
                          <Select
                            value={u.role}
                            onValueChange={(v) => handleRoleChange(u, v)}
                            disabled={isSaving || (isMe && u.role === "admin")}
                          >
                            <SelectTrigger className="w-[140px] h-8" data-testid={`role-select-${u.user_id}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ROLES.map((r) => (
                                <SelectItem key={r.value} value={r.value} data-testid={`role-option-${r.value}`}>{r.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={u.active !== false}
                            onCheckedChange={(v) => handleActiveToggle(u, v)}
                            disabled={isSaving || isMe}
                            data-testid={`active-toggle-${u.user_id}`}
                          />
                          <span className={`text-xs font-semibold ${u.active === false ? "text-slate-400" : "text-emerald-700"}`}>
                            {u.active === false ? "Inactive" : "Active"}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-500 text-xs">
                        {(u.last_login_at || "").replace("T", " ").slice(0, 16) || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card-clinical overflow-hidden" data-testid="admin-users-audit">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <div className="text-sm font-semibold text-slate-900">Role & activation audit log</div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="text-left px-5 py-2.5 font-semibold">When</th>
                  <th className="text-left px-5 py-2.5 font-semibold">Actor</th>
                  <th className="text-left px-5 py-2.5 font-semibold">Target</th>
                  <th className="text-left px-5 py-2.5 font-semibold">Before</th>
                  <th className="text-left px-5 py-2.5 font-semibold">After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audit.length === 0 ? (
                  <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-500">No changes yet</td></tr>
                ) : audit.map((a) => (
                  <tr key={a.id} data-testid={`audit-row-${a.id}`}>
                    <td className="px-5 py-2 text-xs text-slate-500">{(a.at || "").replace("T", " ").slice(0, 16)}</td>
                    <td className="px-5 py-2 text-slate-700">{a.actor_email}</td>
                    <td className="px-5 py-2 text-slate-700">{a.target_email}</td>
                    <td className="px-5 py-2 text-slate-500 text-xs">{a.before?.role} · {a.before?.active === false ? "inactive" : "active"}</td>
                    <td className="px-5 py-2 text-slate-900 text-xs font-semibold">{a.after?.role} · {a.after?.active === false ? "inactive" : "active"}</td>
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
