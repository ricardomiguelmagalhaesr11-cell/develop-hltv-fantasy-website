"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Globe,
  KeyRound,
  Lock,
  PlusCircle,
  Trophy,
  Users,
} from "lucide-react";
import type { LeaderboardEntryDTO, UserDTO } from "@/lib/types";
import { AppShell } from "./AppShell";
import { LeaderboardTable } from "./LeaderboardTable";
import { RosterInspectModal } from "./RosterInspectModal";
import { useSession } from "./useSession";

interface LeagueDTO {
  id: number;
  name: string;
  description: string | null;
  inviteCode: string;
  isPublic: boolean;
  ownerId: number;
  ownerName: string;
  memberCount: number;
  isMember: boolean;
  myRank: number | null;
  leader: { username: string; rosterName: string; totalPoints: number } | null;
}

export function LeaguesClient({
  initialUser,
}: {
  initialUser: UserDTO | null;
}) {
  const session = useSession(initialUser);
  const [leagues, setLeagues] = useState<LeagueDTO[]>([]);
  const [selectedLeagueId, setSelectedLeagueId] = useState<number | null>(null);
  const [board, setBoard] = useState<LeaderboardEntryDTO[]>([]);
  const [loadingLeagues, setLoadingLeagues] = useState(true);
  const [loadingBoard, setLoadingBoard] = useState(false);

  // Create league form
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPublic, setNewPublic] = useState(false);
  const [creating, setCreating] = useState(false);

  // Join league form
  const [inviteCode, setInviteCode] = useState("");
  const [joining, setJoining] = useState(false);

  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [inspectRosterId, setInspectRosterId] = useState<number | null>(null);

  const loadLeagues = useCallback(async () => {
    setLoadingLeagues(true);
    try {
      const res = await fetch("/api/leagues", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        const list: LeagueDTO[] = d.leagues ?? [];
        setLeagues(list);
        setSelectedLeagueId((prev) =>
          prev && list.some((l) => l.id === prev) ? prev : list[0]?.id ?? null
        );
      }
    } finally {
      setLoadingLeagues(false);
    }
  }, []);

  useEffect(() => {
    loadLeagues();
  }, [loadLeagues, session.user?.id]);

  useEffect(() => {
    if (!selectedLeagueId) {
      setBoard([]);
      return;
    }
    setLoadingBoard(true);
    fetch(`/api/leaderboard?leagueId=${selectedLeagueId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setBoard(d.leaderboard ?? []))
      .catch(() => setBoard([]))
      .finally(() => setLoadingBoard(false));
  }, [selectedLeagueId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!session.user) {
      session.openAuth("register");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/leagues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          description: newDesc,
          isPublic: newPublic,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        session.showToast("error", d.error ?? "Erro ao criar liga.");
        return;
      }
      setNewName("");
      setNewDesc("");
      session.showToast(
        "success",
        `Liga criada! Código de convite: ${d.league.inviteCode}`
      );
      await loadLeagues();
      setSelectedLeagueId(d.league.id);
    } finally {
      setCreating(false);
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!session.user) {
      session.openAuth("login");
      return;
    }
    setJoining(true);
    try {
      const res = await fetch("/api/leagues/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode }),
      });
      const d = await res.json();
      if (!res.ok) {
        session.showToast("error", d.error ?? "Código inválido.");
        return;
      }
      setInviteCode("");
      session.showToast("success", d.message ?? "Entrou na liga!");
      await loadLeagues();
      setSelectedLeagueId(d.league.id);
    } finally {
      setJoining(false);
    }
  }

  function copyCode(league: LeagueDTO) {
    navigator.clipboard?.writeText(league.inviteCode);
    setCopiedId(league.id);
    session.showToast("info", `Código ${league.inviteCode} copiado!`);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const selectedLeague = leagues.find((l) => l.id === selectedLeagueId) ?? null;

  return (
    <AppShell
      user={session.user}
      authOpen={session.authOpen}
      authError={session.authError}
      authMode={session.authMode}
      onOpenAuth={session.openAuth}
      onCloseAuth={session.closeAuth}
      onAuthSuccess={session.handleAuthSuccess}
      onLogout={session.logout}
      toast={session.toast}
      onDismissToast={session.dismissToast}
    >
      <div className="hltv-box mb-3 bg-[#202933] px-4 py-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4b8bc7]">
          <Users className="h-3.5 w-3.5" /> Ligas Públicas &amp; Privadas
        </div>
        <h1 className="text-lg font-extrabold text-white">
          Ligas Fantasy — Roman Imperium Cup X
        </h1>
        <p className="text-xs text-[#929a9e]">
          Cria uma liga privada para desafiar amigos ou a tua comunidade de CS2 com código de convite instantâneo. Dica: experimenta entrar na liga VIP com o código{" "}
          <code className="rounded-[2px] bg-[#1a222b] px-1.5 py-0.5 text-[#e5a93c]">
            GAIA-LAN
          </code>
          .
        </p>
      </div>

      {/* Create & Join */}
      <div className="mb-3 grid gap-3 md:grid-cols-2">
        <form onSubmit={handleCreate} className="hltv-box overflow-hidden">
          <div className="hltv-box-header flex items-center gap-1.5">
            <PlusCircle className="h-3.5 w-3.5 text-[#4caf50]" />
            <span>Criar Nova Liga</span>
          </div>
          <div className="space-y-2.5 p-3">
            <input
              type="text"
              required
              minLength={3}
              maxLength={40}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome da liga (ex: Amigos do Discord PT)"
              className="hltv-input w-full"
            />
            <input
              type="text"
              maxLength={180}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Descrição curta (opcional)"
              className="hltv-input w-full"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#d5d9dc]">
                <input
                  type="checkbox"
                  checked={newPublic}
                  onChange={(e) => setNewPublic(e.target.checked)}
                  className="accent-[#2d6da3]"
                />
                Liga pública (visível a todos)
              </label>
              <button
                type="submit"
                disabled={creating}
                className="hltv-btn-primary px-4 py-1.5"
              >
                {creating ? "A criar..." : "Criar Liga"}
              </button>
            </div>
          </div>
        </form>

        <form onSubmit={handleJoin} className="hltv-box overflow-hidden">
          <div className="hltv-box-header flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5 text-[#e5a93c]" />
            <span>Entrar com Código de Convite</span>
          </div>
          <div className="space-y-2.5 p-3">
            <p className="text-xs text-[#929a9e]">
              Recebeste um código de uma liga privada ou pública? Introduz abaixo para entrares imediatamente.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Ex: GAIA-LAN ou PTCS2-2026"
                className="hltv-input flex-1 font-mono uppercase tracking-wider"
              />
              <button
                type="submit"
                disabled={joining}
                className="hltv-btn-primary whitespace-nowrap px-4 py-1.5"
              >
                {joining ? "A entrar..." : "Entrar"}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Leagues List + Selected Leaderboard */}
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-4">
          <div className="hltv-box overflow-hidden">
            <div className="hltv-box-header">
              Ligas Disponíveis ({leagues.length})
            </div>
            {loadingLeagues ? (
              <div className="p-6 text-center text-xs text-[#929a9e]">
                A carregar ligas...
              </div>
            ) : (
              <div className="divide-y divide-[#161a1f]">
                {leagues.map((l) => {
                  const active = l.id === selectedLeagueId;
                  return (
                    <div
                      key={l.id}
                      onClick={() => setSelectedLeagueId(l.id)}
                      className={`cursor-pointer p-3 transition-colors ${
                        active
                          ? "border-l-2 border-l-[#4b8bc7] bg-[#2d3844]"
                          : "bg-[#242e38] hover:bg-[#313e4c]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {l.isPublic ? (
                              <Globe className="h-3.5 w-3.5 shrink-0 text-[#4b8bc7]" />
                            ) : (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-[#e5a93c]" />
                            )}
                            <span className="truncate text-xs font-extrabold text-white">
                              {l.name}
                            </span>
                          </div>
                          {l.description && (
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[#929a9e]">
                              {l.description}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-[2px] bg-[#1a222b] px-1.5 py-0.5 tabular-nums text-[10px] font-bold text-[#d5d9dc]">
                          {l.memberCount} mbr
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <div className="text-[#929a9e]">
                          {l.leader ? (
                            <span className="inline-flex items-center gap-1">
                              <Trophy className="h-3 w-3 text-[#e5a93c]" />
                              {l.leader.username} ({l.leader.totalPoints} pts)
                            </span>
                          ) : (
                            "Sem equipas"
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyCode(l);
                          }}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-[#3a4654] bg-[#1a222b] px-1.5 py-0.5 font-mono text-[10px] text-[#4b8bc7] hover:border-[#4b8bc7]"
                        >
                          {copiedId === l.id ? (
                            <Check className="h-2.5 w-2.5 text-[#4caf50]" />
                          ) : (
                            <Copy className="h-2.5 w-2.5" />
                          )}
                          {l.inviteCode}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-8">
          {loadingBoard ? (
            <div className="hltv-box p-10 text-center text-xs text-[#929a9e]">
              A carregar classificação da liga...
            </div>
          ) : (
            <LeaderboardTable
              title={
                selectedLeague
                  ? `Classificação — ${selectedLeague.name}`
                  : "Classificação da Liga"
              }
              entries={board}
              currentUserId={session.user?.id}
              onInspectRoster={setInspectRosterId}
            />
          )}
        </div>
      </div>

      <RosterInspectModal
        rosterId={inspectRosterId}
        onClose={() => setInspectRosterId(null)}
      />
    </AppShell>
  );
}
