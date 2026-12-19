"use client";

import React from "react";
import Link from "next/link";
import { AuthModal } from "./AuthModal";
import { TopNav } from "./TopNav";
import type { UserDTO } from "@/lib/types";

interface AppShellProps {
  user: UserDTO | null;
  authOpen: boolean;
  authMode: "login" | "register";
  authError?: string | null;
  onOpenAuth: (mode?: "login" | "register") => void;
  onCloseAuth: () => void;
  onAuthSuccess: (user: UserDTO) => void;
  onLogout: () => void;
  toast?: { type: "success" | "error" | "info"; text: string } | null;
  onDismissToast?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  user,
  authOpen,
  authMode,
  authError,
  onOpenAuth,
  onCloseAuth,
  onAuthSuccess,
  onLogout,
  toast,
  onDismissToast,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#1b1f23] text-[#d5d9dc]">
      <TopNav user={user} onOpenAuth={onOpenAuth} onLogout={onLogout} />

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm">
          <div
            onClick={onDismissToast}
            className={`cursor-pointer rounded-[2px] border px-4 py-2.5 text-xs font-semibold shadow-lg ${
              toast.type === "success"
                ? "border-[#4caf50] bg-[#1d3120] text-[#c8f0ca]"
                : toast.type === "error"
                ? "border-[#d9534f] bg-[#361c1b] text-[#f7c0be]"
                : "border-[#4b8bc7] bg-[#1c2b3a] text-[#cde3f7]"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1180px] flex-1 px-3 py-3">
        {children}
      </main>

      <footer className="mt-8 border-t border-[#161a1f] bg-[#202933] py-4 text-xs text-[#929a9e]">
        <div className="mx-auto flex max-w-[1180px] flex-col items-start justify-between gap-2 px-3 sm:flex-row sm:items-center">
          <div>
            <span className="font-bold text-[#d5d9dc]">ImperiumTV Fantasy</span>{" "}
            — projeto independente para a{" "}
            <span className="text-[#d5d9dc]">Roman Imperium Cup X</span>, Vila Nova de Gaia, Portugal.
          </div>
          <div className="flex items-center gap-4">
            <Link href="/pricing" className="text-[#4b8bc7] hover:underline">
              Preços
            </Link>
            <Link href="/matches" className="text-[#4b8bc7] hover:underline">
              Calendário
            </Link>
            <Link href="/leagues" className="text-[#4b8bc7] hover:underline">
              Ligas
            </Link>
            {user?.role === "admin" && (
              <Link href="/admin" className="text-[#e5a93c] hover:underline">
                Painel Admin
              </Link>
            )}
          </div>
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        initialError={authError}
        onClose={onCloseAuth}
        onSuccess={onAuthSuccess}
      />
    </div>
  );
}
