"use client";

import { useCallback, useEffect, useState } from "react";
import type { RosterDetailDTO, UserDTO } from "@/lib/types";

export interface ToastMessage {
  type: "success" | "error" | "info";
  text: string;
}

export function useSession(initialUser?: UserDTO | null) {
  const [user, setUser] = useState<UserDTO | null>(initialUser ?? null);
  const [roster, setRoster] = useState<RosterDetailDTO | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const showToast = useCallback(
    (type: ToastMessage["type"], text: string) => {
      setToast({ type, text });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
        setRoster(data.roster ?? null);
      }
    } catch {
      // ignore network error
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const err = params.get("authError");
    const ok = params.get("auth");
    if (err) {
      const messages: Record<string, string> = {
        twitch_not_configured: "O login com a Twitch ainda não está disponível. Entra com o teu email e palavra-passe.",
        twitch_state: "A sessão de login da Twitch expirou. Tenta novamente.",
        twitch_token: "Não foi possível confirmar a tua conta Twitch. Tenta novamente.",
        twitch_profile: "Não foi possível ler o teu perfil Twitch.",
        twitch_callback: "Ocorreu um erro no login com a Twitch.",
        twitch_email_conflict: "O email da tua conta Twitch já está associado a uma conta. Entra com o teu email e palavra-passe.",
        access_denied: "O login com a Twitch foi cancelado.",
      };
      setAuthError(Object.hasOwn(messages, err) ? messages[err] : "Não foi possível iniciar sessão com a Twitch.");
      setAuthMode("login");
      setAuthOpen(true);
      window.history.replaceState({}, "", window.location.pathname);
    } else if (ok === "success") {
      showToast("success", "Sessão iniciada com a Twitch!");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [showToast]);

  const openAuth = useCallback((mode: "login" | "register" = "login") => {
    setAuthError(null);
    setAuthMode(mode);
    setAuthOpen(true);
  }, []);

  const closeAuth = useCallback(() => {
    setAuthOpen(false);
    setAuthError(null);
  }, []);

  const handleAuthSuccess = useCallback(
    (u: UserDTO) => {
      setUser(u);
      refreshSession();
      showToast("success", `Bem-vindo, ${u.username}!`);
    },
    [refreshSession, showToast]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setRoster(null);
    showToast("info", "Sessão terminada.");
  }, [showToast]);

  return {
    user,
    roster,
    setRoster,
    loadingSession,
    authOpen,
    authMode,
    authError,
    openAuth,
    closeAuth,
    handleAuthSuccess,
    logout,
    refreshSession,
    toast,
    showToast,
    dismissToast: () => setToast(null),
  };
}
