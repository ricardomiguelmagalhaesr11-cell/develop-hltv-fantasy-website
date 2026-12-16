"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Database,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Swords,
  Unlock,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { CS2_MAPS, formatPrice, getFlag } from "@/lib/constants";
import type {
  MatchDTO,
  PlayerDTO,
  TeamDTO,
  TournamentDTO,
  TournamentPayloadDTO,
  UserDTO,
} from "@/lib/types";
import { AppShell } from "./AppShell";
import { useSession } from "./useSession";

interface EditableStat {
  playerId: number;
  teamId: number;
  nickname: string;
  teamCode: string;
  kills: number;
  deaths: number;
  assists: number;
  flashAssists: number;
  adr: number;
  kast: number;
  rating: number;
  openingKills: number;
  awpKills: number;
  clutches: number;
  multiKills: number;
}

type AdminTab = "matches" | "players" | "import" | "settings";

const SAMPLE_MATCH_JSON = JSON.stringify(
  {
    mode: "match_stats",
    teamACode: "WBT",
    teamBCode: "ZTX",
    mapName: "Mirage",
    scoreA: 13,
    scoreB: 10,
    status: "finished",
    players: [
      { nickname: "kL1o", kills: 21, deaths: 13, assists: 4, adr: 92.5, kast: 78.3, rating: 1.44, openingKills: 4, awpKills: 10, clutches: 1, multiKills: 5 },
      { nickname: "fl1peR", kills: 19, deaths: 15, assists: 5, adr: 88.0, kast: 73.9, rating: 1.28, openingKills: 5, awpKills: 0, clutches: 0, multiKills: 4 },
      { nickname: "marat2k", kills: 16, deaths: 14, assists: 6, adr: 76.4, kast: 78.3, rating: 1.15, openingKills: 2, awpKills: 0, clutches: 0, multiKills: 3 },
      { nickname: "tired73", kills: 14, deaths: 14, assists: 8, flashAssists: 4, adr: 69.2, kast: 82.6, rating: 1.07, openingKills: 1, awpKills: 0, clutches: 0, multiKills: 2 },
      { nickname: "NxStep", kills: 11, deaths: 16, assists: 7, adr: 59.0, kast: 69.6, rating: 0.89, openingKills: 0, awpKills: 0, clutches: 0, multiKills: 1 },
      { nickname: "byr9", kills: 18, deaths: 16, assists: 2, adr: 81.2, kast: 69.6, rating: 1.12, openingKills: 3, awpKills: 8, clutches: 1, multiKills: 4 },
      { nickname: "EsD", kills: 16, deaths: 17, assists: 4, adr: 77.5, kast: 65.2, rating: 1.01, openingKills: 2, awpKills: 0, clutches: 0, multiKills: 3 },
      { nickname: "n1neteenn", kills: 14, deaths: 17, assists: 3, adr: 70.1, kast: 60.9, rating: 0.92, openingKills: 3, awpKills: 0, clutches: 0, multiKills: 2 },
      { nickname: "flee", kills: 13, deaths: 15, assists: 6, flashAssists: 3, adr: 64.0, kast: 73.9, rating: 0.90, openingKills: 1, awpKills: 0, clutches: 0, multiKills: 1 },
      { nickname: "certa1n", kills: 11, deaths: 16, assists: 5, adr: 55.8, kast: 60.9, rating: 0.78, openingKills: 0, awpKills: 0, clutches: 0, multiKills: 1 },
    ],
  },
  null,
  2
);

const SAMPLE_RATINGS_JSON = JSON.stringify(
  {
    mode: "player_ratings",
    updates: [
      { nickname: "story", rating: 1.22, adr: 78.4, kast: 76.1 },
      { nickname: "arrozdoce", rating: 1.19, adr: 84.0, kast: 74.5 },
    ],
  },
  null,
  2
);

export function AdminClient({
  initialData,
  initialUser,
}: {
  initialData: TournamentPayloadDTO;
  initialUser: UserDTO | null;
}) {
  const session = useSession(initialUser);
  const [data, setData] = useState<TournamentPayloadDTO>(initialData);
  const [tab, setTab] = useState<AdminTab>("matches");

  // Matches editor
  const [selectedMatchId, setSelectedMatchId] = useState<number>(
    initialData.matches.find((m) => m.status === "scheduled" && m.teamAId && m.teamBId)?.id ??
      initialData.matches[0]?.id ??
      0
  );
  const [scoreA, setScoreA] = useState(13);
  const [scoreB, setScoreB] = useState(9);
  const [mapName, setMapName] = useState("Mirage");
  const [matchStatus, setMatchStatus] = useState<"scheduled" | "live" | "finished">("finished");
  const [editTeamAId, setEditTeamAId] = useState<string>("");
  const [editTeamBId, setEditTeamBId] = useState<string>("");
  const [editStats, setEditStats] = useState<EditableStat[]>([]);
  const [savingMatch, setSavingMatch] = useState(false);

  // New match modal/inline
  const [newStage, setNewStage] = useState<
    "Group A" | "Group B" | "Playoffs UB" | "Playoffs LB" | "Grand Final"
  >("Playoffs UB");
  const [newBo, setNewBo] = useState<1 | 3 | 5>(3);
  const [newTeamA, setNewTeamA] = useState("");
  const [newTeamB, setNewTeamB] = useState("");
  const [newDate, setNewDate] = useState("18/12/2026 15:00");

  // Player editor
  const [playerQuery, setPlayerQuery] = useState("");
  const [editingPlayer, setEditingPlayer] = useState<PlayerDTO | null>(null);
  const [pNick, setPNick] = useState("");
  const [pPhotoUrl, setPPhotoUrl] = useState("");
  const [pRole, setPRole] = useState("Rifler");
  const [pRating, setPRating] = useState("1.00");
  const [pAdr, setPAdr] = useState("72");
  const [pKast, setPKast] = useState("70");
  const [pOverride, setPOverride] = useState("");
  const [savingPlayer, setSavingPlayer] = useState(false);

  // JSON Import
  const [jsonInput, setJsonInput] = useState(SAMPLE_MATCH_JSON);
  const [importing, setImporting] = useState(false);
  const [integrations, setIntegrations] = useState<{
    pandascoreConfigured: boolean;
    gridConfigured: boolean;
    hltvOfficialApi: boolean;
  } | null>(null);

  const isAdmin = session.user?.role === "admin";

  const reloadAll = useCallback(async () => {
    const res = await fetch("/api/tournament", { cache: "no-store" });
    if (res.ok) {
      const next: TournamentPayloadDTO = await res.json();
      setData(next);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    fetch("/api/admin/import")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.integrations) setIntegrations(d.integrations);
      })
      .catch(() => {});
  }, [isAdmin]);

  const loadMatchForEdit = useCallback(
    async (matchId: number) => {
      if (!matchId) return;
      const res = await fetch(`/api/matches/${matchId}`, { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      const m: MatchDTO = d.match;
      setScoreA(m.status === "scheduled" ? (m.bestOf >= 3 ? 2 : 13) : m.scoreA);
      setScoreB(m.status === "scheduled" ? (m.bestOf >= 3 ? 1 : 9) : m.scoreB);
      setMapName(m.mapName ?? "Mirage");
      setMatchStatus(
        m.status === "scheduled" ? "finished" : (m.status as "live" | "finished")
      );
      setEditTeamAId(m.teamAId ? String(m.teamAId) : "");
      setEditTeamBId(m.teamBId ? String(m.teamBId) : "");

      const existingStats = new Map<number, Record<string, number>>();
      for (const s of d.stats ?? []) {
        existingStats.set(s.playerId, s);
      }

      const rosterA: PlayerDTO[] = d.rosterA ?? [];
      const rosterB: PlayerDTO[] = d.rosterB ?? [];
      const rows: EditableStat[] = [
        ...rosterA.map((p) => {
          const s = existingStats.get(p.id);
          return {
            playerId: p.id,
            teamId: p.teamId,
            nickname: p.nickname,
            teamCode: m.teamA?.code ?? "A",
            kills: s?.kills ?? 15,
            deaths: s?.deaths ?? 14,
            assists: s?.assists ?? 4,
            flashAssists: s?.flashAssists ?? 1,
            adr: s?.adr ?? p.adr,
            kast: s?.kast ?? p.kast,
            rating: s?.rating ?? p.rating,
            openingKills: s?.openingKills ?? 2,
            awpKills: s?.awpKills ?? (p.primaryRole === "AWPer" ? 6 : 0),
            clutches: s?.clutches ?? 0,
            multiKills: s?.multiKills ?? 3,
          };
        }),
        ...rosterB.map((p) => {
          const s = existingStats.get(p.id);
          return {
            playerId: p.id,
            teamId: p.teamId,
            nickname: p.nickname,
            teamCode: m.teamB?.code ?? "B",
            kills: s?.kills ?? 13,
            deaths: s?.deaths ?? 15,
            assists: s?.assists ?? 3,
            flashAssists: s?.flashAssists ?? 1,
            adr: s?.adr ?? p.adr,
            kast: s?.kast ?? p.kast,
            rating: s?.rating ?? p.rating,
            openingKills: s?.openingKills ?? 1,
            awpKills: s?.awpKills ?? (p.primaryRole === "AWPer" ? 5 : 0),
            clutches: s?.clutches ?? 0,
            multiKills: s?.multiKills ?? 2,
          };
        }),
      ];
      setEditStats(rows);
    },
    []
  );

  useEffect(() => {
    if (isAdmin && selectedMatchId) {
      loadMatchForEdit(selectedMatchId);
    }
  }, [isAdmin, selectedMatchId, loadMatchForEdit]);

  async function saveMatch(autoSimulate = false) {
    setSavingMatch(true);
    try {
      const res = await fetch(`/api/admin/matches/${selectedMatchId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamAId: editTeamAId ? Number(editTeamAId) : null,
          teamBId: editTeamBId ? Number(editTeamBId) : null,
          mapName,
          scoreA: Number(scoreA),
          scoreB: Number(scoreB),
          status: matchStatus,
          autoSimulate,
          stats: autoSimulate ? undefined : editStats,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        session.showToast("error", d.error ?? "Erro ao guardar jogo.");
        return;
      }
      session.showToast("success", d.message ?? "Jogo atualizado!");
      await reloadAll();
      await loadMatchForEdit(selectedMatchId);
    } finally {
      setSavingMatch(false);
    }
  }

  async function createMatch(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stage: newStage,
        bestOf: newBo,
        teamAId: newTeamA ? Number(newTeamA) : null,
        teamBId: newTeamB ? Number(newTeamB) : null,
        scheduledAt: newDate,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      session.showToast("error", d.error ?? "Erro ao criar jogo.");
      return;
    }
    session.showToast("success", "Novo jogo adicionado ao calendário!");
    await reloadAll();
    setSelectedMatchId(d.match.id);
  }

  function startEditPlayer(p: PlayerDTO) {
    setEditingPlayer(p);
    setPNick(p.nickname);
    setPPhotoUrl(p.photoUrl ?? "");
    setPRole(p.primaryRole);
    setPRating(String(p.rating));
    setPAdr(String(p.adr));
    setPKast(String(p.kast));
    setPOverride(p.priceOverride != null ? String(p.priceOverride) : "");
  }

  async function savePlayerEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlayer) return;
    setSavingPlayer(true);
    try {
      const res = await fetch("/api/admin/tournament", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerUpdate: {
            id: editingPlayer.id,
            nickname: pNick,
            photoUrl: pPhotoUrl.trim() || null,
            primaryRole: pRole,
            rating: Number(pRating),
            adr: Number(pAdr),
            kast: Number(pKast),
            priceOverride: pOverride.trim() ? Number(pOverride) : null,
            isTba: pNick.toUpperCase().includes("TBA"),
          },
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        session.showToast("error", d.error ?? "Erro ao atualizar jogador.");
        return;
      }
      session.showToast(
        "success",
        `${pNick} atualizado e preços do torneio recalculados!`
      );
      setEditingPlayer(null);
      await reloadAll();
    } finally {
      setSavingPlayer(false);
    }
  }

  async function handleImportJson() {
    setImporting(true);
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonInput);
      } catch {
        session.showToast("error", "JSON mal formatado. Verifique a sintaxe.");
        return;
      }
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const d = await res.json();
      if (!res.ok) {
        session.showToast("error", d.error ?? "Erro ao importar.");
        return;
      }
      session.showToast("success", d.message ?? "Importado com sucesso!");
      await reloadAll();
    } finally {
      setImporting(false);
    }
  }

  async function updateTournamentSettings(
    patch: Partial<TournamentDTO> & { recalculateScores?: boolean }
  ) {
    const res = await fetch("/api/admin/tournament", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const d = await res.json();
    if (!res.ok) {
      session.showToast("error", d.error ?? "Erro ao guardar definição.");
      return;
    }
    session.showToast("success", "Definições do torneio atualizadas!");
    await reloadAll();
  }

  const filteredPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    return data.players.filter(
      (p) =>
        !q ||
        p.nickname.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q)
    );
  }, [data.players, playerQuery]);

  const sortedTeams: TeamDTO[] = useMemo(
    () => [...data.teams].sort((a, b) => a.name.localeCompare(b.name)),
    [data.teams]
  );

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
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#e5a93c]">
          <ShieldCheck className="h-3.5 w-3.5" /> Painel de Organização — Roman Imperium Cup X
        </div>
        <h1 className="text-lg font-extrabold text-white">
          Gestão de Jogos, Estatísticas, Preços &amp; API
        </h1>
      </div>

      {!isAdmin ? (
        <div className="hltv-box mx-auto max-w-lg p-8 text-center">
          <Lock className="mx-auto mb-3 h-8 w-8 text-[#e5a93c]" />
          <h2 className="text-base font-extrabold text-white">
            Acesso Restrito a Administradores
          </h2>
          <p className="mt-1 text-xs text-[#929a9e]">
            Inicia sessão com a conta de organizador para registar resultados de jogos, importar estatísticas no formato JSON desta aplicação, trancar o draft e editar jogadores.
          </p>
          <p className="mt-3 rounded-[2px] border border-[#3a4654] bg-[#202933] px-3 py-2 text-xs text-[#d5d9dc]">
            Demo Admin: <strong className="text-[#e5a93c]">admin@romanimperium.pt</strong> /{" "}
            <strong className="text-white">admin123</strong>
          </p>
          <button
            type="button"
            onClick={() => session.openAuth("login")}
            className="hltv-btn-primary mt-4 px-5 py-2"
          >
            Entrar como Administrador
          </button>
        </div>
      ) : (
        <>
          <div className="mb-3 flex overflow-x-auto rounded-[2px] border border-[#161a1f] bg-[#1a222b]">
            {(
              [
                { id: "matches", label: "Jogos & Stats", icon: Swords },
                { id: "players", label: "Jogadores & Preços", icon: Users },
                { id: "import", label: "API & Importar JSON", icon: Upload },
                { id: "settings", label: "Definições & Lock", icon: Settings },
              ] as { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-r border-[#161a1f] px-4 py-2.5 text-xs font-bold uppercase ${
                    tab === t.id
                      ? "border-b-2 border-b-[#e5a93c] bg-[#2d3844] text-white"
                      : "text-[#929a9e] hover:bg-[#242e38] hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: MATCHES */}
          {tab === "matches" && (
            <div className="space-y-3">
              <div className="hltv-box overflow-hidden">
                <div className="hltv-box-header">
                  Lançar Resultado &amp; Estatísticas (Recalcula Fantasy Automaticamente)
                </div>
                <div className="space-y-3 p-3">
                  <div className="grid gap-2 md:grid-cols-12">
                    <div className="md:col-span-5">
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Selecionar Jogo
                      </label>
                      <select
                        value={selectedMatchId}
                        onChange={(e) => setSelectedMatchId(Number(e.target.value))}
                        className="hltv-input w-full"
                      >
                        {data.matches.map((m) => (
                          <option key={m.id} value={m.id}>
                            [{m.stage}] {m.teamA?.name ?? m.teamALabel ?? "TBD"} vs{" "}
                            {m.teamB?.name ?? m.teamBLabel ?? "TBD"} —{" "}
                            {m.status === "finished"
                              ? `${m.scoreA}-${m.scoreB}`
                              : m.scheduledAt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Mapa
                      </label>
                      <select
                        value={mapName}
                        onChange={(e) => setMapName(e.target.value)}
                        className="hltv-input w-full"
                      >
                        {CS2_MAPS.map((mp) => (
                          <option key={mp} value={mp}>
                            {mp}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-1">
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Score A
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={scoreA}
                        onChange={(e) => setScoreA(Number(e.target.value))}
                        className="hltv-input w-full tabular-nums font-bold"
                      />
                    </div>
                    <div className="md:col-span-1">
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Score B
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={scoreB}
                        onChange={(e) => setScoreB(Number(e.target.value))}
                        className="hltv-input w-full tabular-nums font-bold"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Estado
                      </label>
                      <select
                        value={matchStatus}
                        onChange={(e) =>
                          setMatchStatus(
                            e.target.value as "scheduled" | "live" | "finished"
                          )
                        }
                        className="hltv-input w-full"
                      >
                        <option value="scheduled">Agendado</option>
                        <option value="live">Ao Vivo</option>
                        <option value="finished">Terminado (Pontuar)</option>
                      </select>
                    </div>
                  </div>

                  {/* Allow setting TBD teams for Playoffs */}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Equipa A
                      </label>
                      <select
                        value={editTeamAId}
                        onChange={(e) => setEditTeamAId(e.target.value)}
                        className="hltv-input w-full"
                      >
                        <option value="">— TBD —</option>
                        {sortedTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Equipa B
                      </label>
                      <select
                        value={editTeamBId}
                        onChange={(e) => setEditTeamBId(e.target.value)}
                        className="hltv-input w-full"
                      >
                        <option value="">— TBD —</option>
                        {sortedTeams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingMatch}
                      onClick={() => saveMatch(false)}
                      className="hltv-btn-primary flex items-center gap-1.5 px-4 py-2"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingMatch
                        ? "A guardar..."
                        : "Guardar & Recalcular Fantasy"}
                    </button>
                    <button
                      type="button"
                      disabled={savingMatch || !editTeamAId || !editTeamBId}
                      onClick={() => saveMatch(true)}
                      className="hltv-btn-secondary flex items-center gap-1.5 px-3 py-2"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#e5a93c]" />
                      Simular Stats Realistas &amp; Guardar
                    </button>
                  </div>

                  {/* Per-player editable table */}
                  {editStats.length > 0 && (
                    <div className="overflow-x-auto rounded-[2px] border border-[#161a1f]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
                          <tr>
                            <th className="px-2 py-1.5">Jogador</th>
                            <th className="px-1 py-1.5 text-center">K</th>
                            <th className="px-1 py-1.5 text-center">D</th>
                            <th className="px-1 py-1.5 text-center">A</th>
                            <th className="px-1 py-1.5 text-center">ADR</th>
                            <th className="px-1 py-1.5 text-center">KAST</th>
                            <th className="px-1 py-1.5 text-center">Rating</th>
                            <th className="px-1 py-1.5 text-center">OK</th>
                            <th className="px-1 py-1.5 text-center">AWP</th>
                            <th className="px-1 py-1.5 text-center">Clutch</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#161a1f]">
                          {editStats.map((st, idx) => (
                            <tr key={st.playerId} className="bg-[#242e38]">
                              <td className="whitespace-nowrap px-2 py-1 font-bold text-white">
                                <span className="mr-1 text-[10px] text-[#4b8bc7]">
                                  [{st.teamCode}]
                                </span>
                                {st.nickname}
                              </td>
                              {(
                                [
                                  ["kills", 1],
                                  ["deaths", 1],
                                  ["assists", 1],
                                  ["adr", 0.5],
                                  ["kast", 0.5],
                                  ["rating", 0.01],
                                  ["openingKills", 1],
                                  ["awpKills", 1],
                                  ["clutches", 1],
                                ] as [keyof EditableStat, number][]
                              ).map(([field, step]) => (
                                <td key={field} className="px-1 py-1 text-center">
                                  <input
                                    type="number"
                                    step={step}
                                    value={st[field] as number}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      setEditStats((prev) =>
                                        prev.map((row, i) =>
                                          i === idx ? { ...row, [field]: val } : row
                                        )
                                      );
                                    }}
                                    className="hltv-input w-14 px-1 py-0.5 text-center tabular-nums text-[11px]"
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Add new match */}
              <form onSubmit={createMatch} className="hltv-box overflow-hidden">
                <div className="hltv-box-header flex items-center gap-1.5">
                  <Plus className="h-3.5 w-3.5 text-[#4caf50]" />
                  <span>Adicionar Novo Jogo (ex: Playoffs)</span>
                </div>
                <div className="grid gap-2 p-3 sm:grid-cols-6">
                  <select
                    value={newStage}
                    onChange={(e) =>
                      setNewStage(e.target.value as typeof newStage)
                    }
                    className="hltv-input"
                  >
                    <option value="Group A">Group A</option>
                    <option value="Group B">Group B</option>
                    <option value="Playoffs UB">Playoffs UB</option>
                    <option value="Playoffs LB">Playoffs LB</option>
                    <option value="Grand Final">Grand Final</option>
                  </select>
                  <select
                    value={newBo}
                    onChange={(e) => setNewBo(Number(e.target.value) as 1 | 3 | 5)}
                    className="hltv-input"
                  >
                    <option value={1}>Bo1</option>
                    <option value={3}>Bo3</option>
                    <option value={5}>Bo5</option>
                  </select>
                  <select
                    value={newTeamA}
                    onChange={(e) => setNewTeamA(e.target.value)}
                    className="hltv-input"
                  >
                    <option value="">Equipa A (TBD)</option>
                    {sortedTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newTeamB}
                    onChange={(e) => setNewTeamB(e.target.value)}
                    className="hltv-input"
                  >
                    <option value="">Equipa B (TBD)</option>
                    {sortedTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    placeholder="18/12/2026 15:00"
                    className="hltv-input"
                  />
                  <button type="submit" className="hltv-btn-primary py-1.5">
                    Criar Jogo
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: PLAYERS */}
          {tab === "players" && (
            <div className="grid gap-3 lg:grid-cols-12">
              <div className="hltv-box overflow-hidden lg:col-span-8">
                <div className="hltv-box-header flex items-center justify-between gap-2">
                  <span>Editar Jogadores ({filteredPlayers.length})</span>
                  <input
                    type="text"
                    value={playerQuery}
                    onChange={(e) => setPlayerQuery(e.target.value)}
                    placeholder="Filtrar nickname ou equipa..."
                    className="hltv-input w-48 py-1 text-[11px]"
                  />
                </div>
                <div className="max-h-[520px] overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
                      <tr>
                        <th className="px-3 py-2">Jogador</th>
                        <th className="px-2 py-2">Equipa</th>
                        <th className="px-2 py-2">Função</th>
                        <th className="px-2 py-2 text-right">Rating</th>
                        <th className="px-2 py-2 text-right">Preço</th>
                        <th className="px-3 py-2 text-right">Editar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#161a1f]">
                      {filteredPlayers.map((p) => (
                        <tr
                          key={p.id}
                          className={`bg-[#242e38] hover:bg-[#313e4c] ${
                            p.isTba ? "bg-[#3a2f1d]/40" : ""
                          }`}
                        >
                          <td className="px-3 py-1.5 font-bold text-white">
                            {getFlag(p.country)} {p.nickname}
                            {p.priceOverride != null && (
                              <span className="ml-1.5 text-[9px] text-[#e5a93c]">
                                MANUAL
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-[#929a9e]">
                            {p.teamCode}
                          </td>
                          <td className="px-2 py-1.5 text-[#929a9e]">
                            {p.primaryRole}
                          </td>
                          <td className="px-2 py-1.5 text-right tabular-nums">
                            {p.rating.toFixed(2)}
                          </td>
                          <td className="px-2 py-1.5 text-right tabular-nums font-bold text-[#4caf50]">
                            {formatPrice(p.price)}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => startEditPlayer(p)}
                              className="hltv-btn-secondary px-2 py-0.5 text-[10px]"
                            >
                              Editar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="hltv-box overflow-hidden lg:col-span-4">
                <div className="hltv-box-header">
                  {editingPlayer
                    ? `Editar ${editingPlayer.nickname}`
                    : "Selecionar Jogador"}
                </div>
                {editingPlayer ? (
                  <form onSubmit={savePlayerEdit} className="space-y-2.5 p-3 text-xs">
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Nickname (útil para atualizar TBA)
                      </label>
                      <input
                        type="text"
                        required
                        value={pNick}
                        onChange={(e) => setPNick(e.target.value)}
                        className="hltv-input w-full"
                      />
                    </div>
                    <div>
                      <label htmlFor="player-photo-url" className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Fotografia do jogador (URL HTTPS)
                      </label>
                      <input
                        id="player-photo-url"
                        type="text"
                        value={pPhotoUrl}
                        onChange={(e) => setPPhotoUrl(e.target.value)}
                        placeholder="https://.../jogador.png"
                        className="hltv-input w-full"
                      />
                      <p className="mt-1 text-[10px] leading-relaxed text-[#929a9e]">
                        Cola um endereço público de uma imagem autorizada. Deixa vazio para usar a foto disponível ou a silhueta.
                      </p>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Função Principal
                      </label>
                      <select
                        value={pRole}
                        onChange={(e) => setPRole(e.target.value)}
                        className="hltv-input w-full"
                      >
                        {["AWPer", "Entry", "Rifler", "Lurker", "Support", "IGL"].map(
                          (r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                          Rating
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={pRating}
                          onChange={(e) => setPRating(e.target.value)}
                          className="hltv-input w-full tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                          ADR
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={pAdr}
                          onChange={(e) => setPAdr(e.target.value)}
                          className="hltv-input w-full tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                          KAST%
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={pKast}
                          onChange={(e) => setPKast(e.target.value)}
                          className="hltv-input w-full tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                        Override Manual de Preço (vazio = fórmula)
                      </label>
                      <input
                        type="number"
                        step="1000"
                        value={pOverride}
                        onChange={(e) => setPOverride(e.target.value)}
                        placeholder={`Base: ${editingPlayer.basePrice}`}
                        className="hltv-input w-full tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingPlayer}
                      className="hltv-btn-primary w-full py-2"
                    >
                      {savingPlayer ? "A guardar..." : "Guardar & Recalcular Preços"}
                    </button>
                  </form>
                ) : (
                  <div className="p-6 text-center text-xs text-[#929a9e]">
                    Escolhe um jogador na lista para alterar nickname (ex: substituir{" "}
                    <strong className="text-white">TBA (RVX)</strong>), rating base ou definir preço manual.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: IMPORT & API */}
          {tab === "import" && (
            <div className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-3">
                {[
                  {
                    name: "HLTV Official API",
                    ok: false,
                    note: "Não existe API pública de Fantasy; usa o modelo JSON deste painel.",
                  },
                  {
                    name: "PandaScore CS2 API",
                    ok: Boolean(integrations?.pandascoreConfigured),
                    note: integrations?.pandascoreConfigured
                      ? "Chave presente; integração direta ainda não implementada"
                      : "Integração direta ainda não implementada",
                  },
                  {
                    name: "Importação JSON manual",
                    ok: true,
                    note: "Usa o modelo deste painel; sem ligação direta a fornecedores.",
                  },
                ].map((c) => (
                  <div
                    key={c.name}
                    className="hltv-box flex items-start gap-2.5 bg-[#202933] p-3 text-xs"
                  >
                    {c.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4caf50]" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#d9534f]" />
                    )}
                    <div>
                      <div className="font-bold text-white">{c.name}</div>
                      <div className="text-[11px] text-[#929a9e]">{c.note}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hltv-box overflow-hidden">
                <div className="hltv-box-header flex flex-wrap items-center justify-between gap-2">
                  <span>Importação Direta via JSON (PostgreSQL)</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setJsonInput(SAMPLE_MATCH_JSON)}
                      className="hltv-btn-secondary px-2 py-0.5 text-[10px]"
                    >
                      Modelo: Resultado de Jogo
                    </button>
                    <button
                      type="button"
                      onClick={() => setJsonInput(SAMPLE_RATINGS_JSON)}
                      className="hltv-btn-secondary px-2 py-0.5 text-[10px]"
                    >
                      Modelo: Atualizar Ratings
                    </button>
                  </div>
                </div>
                <div className="space-y-3 p-3">
                  <textarea
                    rows={15}
                    value={jsonInput}
                    onChange={(e) => setJsonInput(e.target.value)}
                    className="hltv-input w-full font-mono text-[11px] leading-relaxed"
                  />
                  <button
                    type="button"
                    disabled={importing}
                    onClick={handleImportJson}
                    className="hltv-btn-primary flex items-center gap-1.5 px-4 py-2"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {importing ? "A importar..." : "Importar JSON & Recalcular"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SETTINGS */}
          {tab === "settings" && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="hltv-box overflow-hidden">
                <div className="hltv-box-header">Controlo do Draft &amp; Fase</div>
                <div className="space-y-3 p-4 text-xs">
                  <div className="flex items-center justify-between rounded-[2px] border border-[#161a1f] bg-[#202933] p-3">
                    <div>
                      <div className="font-bold text-white">
                        Estado do Mercado / Draft
                      </div>
                      <div className="text-[11px] text-[#929a9e]">
                        {data.tournament.draftLocked
                          ? "Trancado — jogadores não podem editar equipas."
                          : "Aberto — jogadores podem criar e alterar lineups."}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateTournamentSettings({
                          draftLocked: !data.tournament.draftLocked,
                        })
                      }
                      className={`flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 font-bold text-white ${
                        data.tournament.draftLocked
                          ? "bg-[#4caf50] hover:bg-[#43a047]"
                          : "bg-[#d9534f] hover:bg-[#c9302c]"
                      }`}
                    >
                      {data.tournament.draftLocked ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" /> Abrir Draft
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" /> Trancar Draft
                        </>
                      )}
                    </button>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                      Fase Atual
                    </label>
                    <select
                      value={data.tournament.currentStage}
                      onChange={(e) =>
                        updateTournamentSettings({ currentStage: e.target.value })
                      }
                      className="hltv-input w-full"
                    >
                      <option value="Group Stage">Group Stage (Bo1)</option>
                      <option value="Playoffs">Playoffs (Bo3)</option>
                      <option value="Grand Final">Grand Final</option>
                      <option value="Finished">Concluído</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateTournamentSettings({ recalculateScores: true })
                    }
                    className="hltv-btn-secondary flex w-full items-center justify-center gap-1.5 py-2"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[#4b8bc7]" />
                    Forçar Recálculo Total de Grupos &amp; Pontos
                  </button>
                </div>
              </div>

              <div className="hltv-box overflow-hidden">
                <div className="hltv-box-header">Resumo da Base de Dados</div>
                <div className="grid grid-cols-2 gap-2.5 p-4 text-xs">
                  {[
                    { label: "Equipas", val: data.teams.length },
                    { label: "Jogadores", val: data.players.length },
                    { label: "Jogos", val: data.matches.length },
                    { label: "Equipas Fantasy", val: data.participantCount },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-[2px] border border-[#161a1f] bg-[#202933] p-3 text-center"
                    >
                      <Database className="mx-auto mb-1 h-4 w-4 text-[#4b8bc7]" />
                      <div className="tabular-nums text-xl font-extrabold text-white">
                        {s.val}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-[#929a9e]">
                        {s.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
