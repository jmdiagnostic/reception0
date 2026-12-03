import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // null = checking, object = logged in, false = not logged in
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkAuth = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me", { withCredentials: true });
      setUser(data);
    } catch (e) {
      setUser(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // CRITICAL: If returning from OAuth callback, skip the /me check.
    // AuthCallback will exchange the session_id and establish the session first.
    if (window.location.hash?.includes("session_id=")) {
      setLoading(false);
      return;
    }
    checkAuth();
  }, [checkAuth]);

  const login = async () => {
    try {
      const { data } = await api.post("/auth/session", { session_id: "local-admin-session" }, { withCredentials: true });
      if (data?.user) {
        setUser(data.user);
        return;
      }
    } catch (e) {
      // Fallback to checking current session
    }
    await checkAuth();
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout", {}, { withCredentials: true });
    } catch (e) { /* ignore */ }
    setUser(false);
  };

  const value = {
    user: user || null,
    isAuthenticated: !!user,
    role: (user && user.role) || null,
    isAdmin: !!user && !!user.admin_access,
    isActive: !!user && user.active !== false,
    financeAccess: !!user && !!user.finance_access,
    loading,
    login,
    logout,
    refresh: checkAuth,
    setUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
