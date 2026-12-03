import React, { useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

export default function AuthCallback() {
  const nav = useNavigate();
  const location = useLocation();
  const { setUser } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const hash = location.hash || window.location.hash || "";
    const m = hash.match(/session_id=([^&]+)/);
    const sessionId = m ? decodeURIComponent(m[1]) : null;

    if (!sessionId) {
      toast.error("No session id found");
      nav("/", { replace: true });
      return;
    }

    (async () => {
      try {
        const { data } = await api.post(
          "/auth/session",
          { session_id: sessionId },
          { withCredentials: true },
        );
        setUser(data.user);
        // Clean the URL — remove hash
        window.history.replaceState(null, "", window.location.pathname);
        toast.success(`Welcome ${data.user?.name || data.user?.email}`);
        nav("/", { replace: true, state: { user: data.user } });
      } catch (e) {
        toast.error("Login failed");
        nav("/", { replace: true });
      }
    })();
  }, [location.hash, nav, setUser]);

  return (
    <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm" data-testid="auth-callback">
      Signing you in…
    </div>
  );
}
