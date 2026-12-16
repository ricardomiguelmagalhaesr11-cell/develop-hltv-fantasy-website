"use client";

import React, { useEffect, useState } from "react";
import { Shield, UserPlus, LogIn, X } from "lucide-react";
import type { UserDTO } from "@/lib/types";

interface AuthModalProps {
  open: boolean;
  initialMode?: "login" | "register";
  initialError?: string | null;
  onClose: () => void;
  onSuccess: (user: UserDTO) => void;
}

export function AuthModal({
  open,
  initialMode = "login",
  initialError = null,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [country, setCountry] = useState("PT");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(initialError);
    }
  }, [open, initialMode, initialError]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { identifier, password }
          : { username, email, password, country };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Erro de autenticação.");
        return;
      }
      onSuccess(data.user);
      onClose();
    } catch {
      setError("Erro de rede. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(type: "user" | "admin") {
    setMode("login");
    setError(null);
    if (type === "admin") {
      setIdentifier("admin@romanimperium.pt");
      setPassword("admin123");
    } else {
      setIdentifier("jogador@romanimperium.pt");
      setPassword("demo123");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="hltv-box w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hltv-box-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-[#4b8bc7]" />
            <span>
              {mode === "login"
                ? "Iniciar Sessão — Imperium Fantasy"
                : "Criar Conta Fantasy"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#929a9e] hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-[#161a1f] bg-[#202933]">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
              mode === "login"
                ? "border-b-2 border-[#4b8bc7] bg-[#2d3844] text-white"
                : "text-[#929a9e] hover:text-[#d5d9dc]"
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
              mode === "register"
                ? "border-b-2 border-[#4b8bc7] bg-[#2d3844] text-white"
                : "text-[#929a9e] hover:text-[#d5d9dc]"
            }`}
          >
            Registar
          </button>
        </div>

        <div className="space-y-3 p-4">
          {error && (
            <div className="rounded-[2px] border border-[#d9534f]/60 bg-[#d9534f]/15 px-3 py-2 text-xs text-[#f2a29f]">
              {error}
            </div>
          )}

          <a
            href="/api/auth/twitch"
            className="flex w-full items-center justify-center gap-2 rounded-[2px] border border-[#7d5bbe] bg-[#6441a5] px-3 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-[#7652b8]"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-current"><path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0 1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"/></svg>
            Continuar com a Twitch
          </a>
          <p className="text-center text-[10px] text-[#929a9e]">Recomendado para login rápido com a tua conta Twitch.</p>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-[#3a4654]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7f8d99]">ou com email</span>
            <div className="h-px flex-1 bg-[#3a4654]" />
          </div>

        <form onSubmit={handleSubmit} className="space-y-3">

          {mode === "login" ? (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#929a9e]">
                  Email ou Nickname
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="jogador@romanimperium.pt"
                  className="hltv-input w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#929a9e]">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="hltv-input w-full"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#929a9e]">
                    Nickname
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ex: TugaClutch"
                    className="hltv-input w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#929a9e]">
                    País
                  </label>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="hltv-input w-full"
                  >
                    <option value="PT">🇵🇹 PT</option>
                    <option value="BR">🇧🇷 BR</option>
                    <option value="UA">🇺🇦 UA</option>
                    <option value="DE">🇩🇪 DE</option>
                    <option value="PL">🇵🇱 PL</option>
                    <option value="SE">🇸🇪 SE</option>
                    <option value="US">🇺🇸 US</option>
                    <option value="EU">🇪🇺 EU</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#929a9e]">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@exemplo.pt"
                  className="hltv-input w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#929a9e]">
                  Password (mín. 6 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="hltv-input w-full"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="hltv-btn-primary flex w-full items-center justify-center gap-2 py-2.5"
          >
            {mode === "login" ? (
              <>
                <LogIn className="h-3.5 w-3.5" />
                {loading ? "A entrar..." : "Entrar na Conta"}
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5" />
                {loading ? "A criar conta..." : "Criar Conta & Entrar na Liga"}
              </>
            )}
          </button>

        </form>

          <div className="border-t border-[#3a4654] pt-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#929a9e]">
              Contas de demonstração rápidas
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo("user")}
                className="hltv-btn-secondary px-2 py-1.5 text-left text-[11px]"
              >
                <div className="font-bold text-[#d5d9dc]">🇵🇹 GaiaFragger</div>
                <div className="text-[10px] text-[#929a9e]">Jogador Demo</div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("admin")}
                className="hltv-btn-secondary px-2 py-1.5 text-left text-[11px]"
              >
                <div className="font-bold text-[#e5a93c]">★ ImperiumAdmin</div>
                <div className="text-[10px] text-[#929a9e]">Organizador / Admin</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
