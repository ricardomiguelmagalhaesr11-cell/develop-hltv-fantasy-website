"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Info,
  Lock,
  MapPin,
  SlidersHorizontal,
  Trophy,
  Unlock,
  Users,
  Zap,
} from "lucide-react";
import {
  FANTASY_BOOSTERS,
  FANTASY_ROLES,
  PRIZE_DISTRIBUTION,
  formatPrice,
  formatPriceShort,
  formatRating,
  getFlag,
  getPointsClass,
  getRatingClass,
} from "@/lib/constants";
import type {
  MatchDTO,
  PlayerDTO,
  TeamDTO,
  TournamentPayloadDTO,
  UserDTO,
} from "@/lib/types";
import { AppShell } from "./AppShell";
import { DraftBuilder, type DraftSlot } from "./DraftBuilder";
import { LeaderboardTable } from "./LeaderboardTable";
import { MatchModal } from "./MatchModal";
import { PlayerMarketTable } from "./PlayerMarketTable";
import { PlayerModal } from "./PlayerModal";
import { PlayerPortrait } from "./PlayerPortrait";
import { RosterInspectModal } from "./RosterInspectModal";
import { TeamCrest } from "./TeamCrest";
import { useSession } from "./useSession";

type HubTab = "overview" | "my-team" | "players" | "leaderboard" | "rules";

interface EventHubClientProps {
  initialData: TournamentPayloadDTO;
  initialUser: UserDTO | null;
  initialTab?: HubTab;
}

export function EventHubClient({
  initialData,
  initialUser,
  initialTab = "my-team",
}: EventHubClientProps) {
  const session = useSession(initialUser);
  const [data, setData] = useState<TournamentPayloadDTO>(initialData);
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [showLineups, setShowLineups] = useState(true);

  // Draft state
  const [rosterName, setRosterName] = useState("Minha Legião RIC X");
  const [slots, setSlots] = useState<DraftSlot[]>([]);
  const [captainPlayerId, setCaptainPlayerId] = useState<number | null>(null);
  const [boosterOne, setBoosterOne] = useState("");
  const [boosterOnePlayerId, setBoosterOnePlayerId] = useState<number | null>(null);
  const [boosterTwo, setBoosterTwo] = useState("");
  const [boosterTwoPlayerId, setBoosterTwoPlayerId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Modals
  const [inspectPlayer, setInspectPlayer] = useState<PlayerDTO | null>(null);
  const [inspectRosterId, setInspectRosterId] = useState<number | null>(null);
  const [inspectMatchId, setInspectMatchId] = useState<number | null>(null);

  // Hydrate draft state whenever logged-in user's roster loads
  useEffect(() => {
    if (session.roster) {
      setRosterName(session.roster.name);
      setSlots(
        session.roster.slots.map((s) => ({
          playerId: s.playerId,
          assignedRole: s.assignedRole,
        }))
      );
      setCaptainPlayerId(session.roster.captainPlayerId);
      setBoosterOne(session.roster.boosterOne ?? "");
      setBoosterOnePlayerId(session.roster.boosterOnePlayerId);
      setBoosterTwo(session.roster.boosterTwo ?? "");
      setBoosterTwoPlayerId(session.roster.boosterTwoPlayerId);
    } else if (session.user) {
      setRosterName(`${session.user.username} Five`);
    }
  }, [session.roster, session.user]);

  async function refreshTournament() {
    const res = await fetch("/api/tournament", { cache: "no-store" });
    if (res.ok) {
      const next = await res.json();
      setData(next);
    }
  }

  async function handleSaveRoster() {
    if (!session.user) {
      session.openAuth("login");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/roster", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: rosterName,
          slots,
          captainPlayerId,
          boosterOne: boosterOne || null,
          boosterOnePlayerId: boosterOne ? boosterOnePlayerId : null,
          boosterTwo: boosterTwo || null,
          boosterTwoPlayerId: boosterTwo ? boosterTwoPlayerId : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        session.showToast("error", json.error ?? "Erro ao guardar equipa.");
        return;
      }
      session.setRoster(json.roster);
      await refreshTournament();
      session.showToast("success", json.message ?? "Equipa guardada!");
    } catch {
      session.showToast("error", "Erro de rede ao guardar equipa.");
    } finally {
      setSaving(false);
    }
  }

  const { tournament, teams, players, matches, leaderboard, participantCount } = data;

  const groupATeams = useMemo(
    () => teams.filter((t) => t.groupName === "Group A"),
    [teams]
  );
  const groupBTeams = useMemo(
    () => teams.filter((t) => t.groupName === "Group B"),
    [teams]
  );

  const orderedTeamsForGrid = useMemo(() => {
    const score = (t: TeamDTO) =>
      t.groupName === "Playoffs" ? 0 : t.hltvRank ?? 999;
    return [...teams].sort((a, b) => score(a) - score(b));
  }, [teams]);

  const playersByTeam = useMemo(() => {
    const map = new Map<number, PlayerDTO[]>();
    for (const p of players) {
      const arr = map.get(p.teamId) ?? [];
      arr.push(p);
      map.set(p.teamId, arr);
    }
    return map;
  }, [players]);

  const topValuePlayers = useMemo(
    () =>
      [...players]
        .filter((p) => !p.isTba)
        .sort(
          (a, b) =>
            (b.priceBreakdown?.valueIndex ?? 100) -
            (a.priceBreakdown?.valueIndex ?? 100)
        )
        .slice(0, 5),
    [players]
  );

  const myLeaderboardEntry = useMemo(
    () =>
      session.user
        ? leaderboard.find((e) => e.userId === session.user!.id) ?? null
        : null,
    [leaderboard, session.user]
  );

  const recentMatches = useMemo(() => {
    const finished = matches.filter((m) => m.status === "finished").slice(-3).reverse();
    const upcoming = matches.filter((m) => m.status !== "finished").slice(0, 4);
    return [...finished, ...upcoming];
  }, [matches]);

  const selectedIds = useMemo(
    () => new Set(slots.map((s) => s.playerId)),
    [slots]
  );
  const playerById = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );
  const draftSpent = slots.reduce(
    (acc, s) => acc + (playerById.get(s.playerId)?.price ?? 0),
    0
  );

  function togglePlayerFromOutside(player: PlayerDTO) {
    setInspectPlayer(null);
    setTab("my-team");
    if (tournament.draftLocked && session.user?.role !== "admin") {
      session.showToast("error", "O mercado está fechado de momento.");
      return;
    }
    if (selectedIds.has(player.id)) {
      const next = slots.filter((slot) => slot.playerId !== player.id);
      setSlots(next);
      if (captainPlayerId === player.id) setCaptainPlayerId(next[0]?.playerId ?? null);
      if (boosterOnePlayerId === player.id) setBoosterOnePlayerId(null);
      if (boosterTwoPlayerId === player.id) setBoosterTwoPlayerId(null);
      return;
    }
    const sameTeam = slots.filter((s) => playerById.get(s.playerId)?.teamId === player.teamId).length;
    if (!player.active || player.isTba) {
      session.showToast("info", "Este jogador ainda não está disponível para seleção.");
    } else if (slots.length >= 5) {
      session.showToast("info", "A tua equipa já tem 5 jogadores. Remove um primeiro.");
    } else if (sameTeam >= tournament.maxPerTeam) {
      session.showToast("error", `Máximo ${tournament.maxPerTeam} jogadores de ${player.teamName}.`);
    } else if (player.price > tournament.budgetCap - draftSpent) {
      session.showToast("error", "Não tens budget suficiente para este jogador.");
    } else {
      const role = FANTASY_ROLES.find((r) => !slots.some((x) => x.assignedRole === r.id))?.id ?? "Fragger";
      setSlots([...slots, { playerId: player.id, assignedRole: role }]);
      if (slots.length === 0) setCaptainPlayerId(player.id);
    }
  }

  const isFullWidthTab = tab === "my-team";

  const renderStandings = (title: string, list: TeamDTO[]) => (
    <div className="hltv-box overflow-hidden">
      <div className="hltv-box-header flex items-center justify-between">
        <span>{title}</span>
        <span className="text-[10px] font-normal normal-case text-[#929a9e]">
          Top 3 → Playoffs
        </span>
      </div>
      <table className="w-full text-left text-xs">
        <thead className="border-b border-[#161a1f] bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
          <tr>
            <th className="w-7 px-2 py-1.5 text-center">#</th>
            <th className="px-2 py-1.5">Equipa</th>
            <th className="px-1.5 py-1.5 text-center">J</th>
            <th className="px-1.5 py-1.5 text-center">V-D</th>
            <th className="px-1.5 py-1.5 text-right">RD</th>
            <th className="px-2.5 py-1.5 text-right">Pts</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#161a1f]">
          {list.map((t, i) => {
            const qual = i < 3;
            return (
              <tr
                key={t.id}
                className="bg-[#242e38] transition-colors hover:bg-[#313e4c]"
              >
                <td
                  className={`border-l-2 px-2 py-1.5 text-center tabular-nums font-bold ${
                    qual
                      ? "border-l-[#4caf50] text-[#4caf50]"
                      : "border-l-transparent text-[#929a9e]"
                  }`}
                >
                  {i + 1}
                </td>
                <td className="px-2 py-1.5">
                  <div className="flex items-center gap-1.5">
                    <TeamCrest
                      code={t.code}
                      primaryColor={t.primaryColor}
                      secondaryColor={t.secondaryColor}
                      size="xs"
                    />
                    <span className="font-bold text-white">{t.name}</span>
                    {t.hltvRank && (
                      <span className="text-[10px] text-[#929a9e]">
                        #{t.hltvRank}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-1.5 py-1.5 text-center tabular-nums text-[#929a9e]">
                  {t.wins + t.losses}
                </td>
                <td className="px-1.5 py-1.5 text-center tabular-nums">
                  {t.wins}-{t.losses}
                </td>
                <td
                  className={`px-1.5 py-1.5 text-right tabular-nums ${
                    t.roundDiff > 0
                      ? "text-[#4caf50]"
                      : t.roundDiff < 0
                      ? "text-[#d9534f]"
                      : "text-[#929a9e]"
                  }`}
                >
                  {t.roundDiff > 0 ? `+${t.roundDiff}` : t.roundDiff}
                </td>
                <td className="px-2.5 py-1.5 text-right tabular-nums font-extrabold text-white">
                  {t.points}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const renderMatchRow = (m: MatchDTO) => (
    <button
      key={m.id}
      type="button"
      onClick={() => setInspectMatchId(m.id)}
      className="flex w-full items-center justify-between gap-2 border-b border-[#161a1f] bg-[#242e38] px-2.5 py-2 text-left text-xs transition-colors last:border-b-0 hover:bg-[#313e4c]"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <TeamCrest
              code={m.teamA?.code ?? "TBD"}
              primaryColor={m.teamA?.primaryColor}
              size="xs"
            />
            <span
              className={`truncate ${
                m.status === "finished" && m.scoreA > m.scoreB
                  ? "font-bold text-white"
                  : "text-[#d5d9dc]"
              }`}
            >
              {m.teamA?.name ?? m.teamALabel ?? "TBD"}
            </span>
          </div>
          <span
            className={`tabular-nums font-bold ${
              m.status === "finished"
                ? m.scoreA > m.scoreB
                  ? "text-[#4caf50]"
                  : "text-[#d9534f]"
                : "text-[#929a9e]"
            }`}
          >
            {m.status === "scheduled" ? "-" : m.scoreA}
          </span>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <TeamCrest
              code={m.teamB?.code ?? "TBD"}
              primaryColor={m.teamB?.primaryColor}
              size="xs"
            />
            <span
              className={`truncate ${
                m.status === "finished" && m.scoreB > m.scoreA
                  ? "font-bold text-white"
                  : "text-[#d5d9dc]"
              }`}
            >
              {m.teamB?.name ?? m.teamBLabel ?? "TBD"}
            </span>
          </div>
          <span
            className={`tabular-nums font-bold ${
              m.status === "finished"
                ? m.scoreB > m.scoreA
                  ? "text-[#4caf50]"
                  : "text-[#d9534f]"
                : "text-[#929a9e]"
            }`}
          >
            {m.status === "scheduled" ? "-" : m.scoreB}
          </span>
        </div>
      </div>
      <div className="shrink-0 border-l border-[#3a4654] pl-2 text-right text-[10px]">
        {m.status === "finished" ? (
          <>
            <div className="font-bold uppercase text-[#929a9e]">FIM</div>
            <div className="text-[#4b8bc7]">{m.mapName ?? `Bo${m.bestOf}`}</div>
          </>
        ) : (
          <>
            <div className="font-bold text-white">
              {m.scheduledAt.split(" ")[1] ?? "TBD"}
            </div>
            <div className="uppercase text-[#929a9e]">Bo{m.bestOf}</div>
          </>
        )}
      </div>
    </button>
  );

  return (
    <AppShell
      user={session.user}
      authOpen={session.authOpen}
      authError={session.authError}
      authMode={session.authMode}
      onOpenAuth={session.openAuth}
      onCloseAuth={session.closeAuth}
      onAuthSuccess={(u) => {
        session.handleAuthSuccess(u);
        refreshTournament();
      }}
      onLogout={() => {
        session.logout();
        setSlots([]);
        setCaptainPlayerId(null);
      }}
      toast={session.toast}
      onDismissToast={session.dismissToast}
    >
      {/* Event Hero Banner (HLTV style) */}
      <div className="hltv-box mb-3 overflow-hidden">
        <div className={`relative flex flex-col justify-between overflow-hidden ${tab === "my-team" ? "min-h-[100px] sm:min-h-[110px]" : "min-h-[150px] sm:min-h-[168px]"}`}>
          <img
            src="/images/ric-x-banner.png"
            alt="Roman Imperium Cup X Arena"
            className="absolute inset-0 h-full w-full -scale-x-100 object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#12171d]/95 via-[#161e26]/70 to-[#12171d]/35" />
          <div className="relative z-10 flex flex-1 flex-col justify-between gap-3 p-4 sm:flex-row sm:items-end">
            <div className="flex items-center gap-3.5">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[2px] border border-[#e5a93c]/60 bg-[#202933] sm:h-20 sm:w-20">
                <img
                  src="/images/ric-x-logo.png"
                  alt="Roman Imperium Cup X Logo"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#929a9e]">
                  <span>HLTV Event #{tournament.hltvId}</span>
                  <span>·</span>
                  <span className="text-[#4b8bc7]">{tournament.currentStage}</span>
                  <span>·</span>
                  {tournament.draftLocked ? (
                    <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-[#d9534f]/25 px-1.5 py-0.5 text-[#f2a29f]">
                      <Lock className="h-2.5 w-2.5" /> Draft Trancado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-[#4caf50]/25 px-1.5 py-0.5 text-[#9ce09f]">
                      <Unlock className="h-2.5 w-2.5" /> Draft Aberto
                    </span>
                  )}
                </div>
                <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  {tournament.name}{" "}
                  <span className="text-[#e5a93c]">Fantasy</span>
                </h1>
                <p className="mt-0.5 text-xs text-[#d5d9dc]/85">
                  Cria a tua equipa de 5 jogadores com{" "}
                  <strong className="tabular-nums text-white">$1,000,000</strong>{" "}
                  de orçamento · Preços equilibrados automaticamente
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab("my-team");
                  if (tab === "my-team") document.getElementById("mercado-jogadores")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="hltv-btn-primary flex items-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs"
              >
                <Zap className="h-3.5 w-3.5" />
                Escolher jogadores
              </button>
              <Link
                href="/pricing"
                className="hltv-btn-secondary flex items-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#4b8bc7]" />
                Preços &amp; API
              </Link>
            </div>
          </div>
        </div>

        {/* HLTV Metadata Strip */}
        <div className={`${tab === "my-team" ? "hidden" : "grid"} grid-cols-2 border-t border-[#161a1f] bg-[#202933] text-xs sm:grid-cols-5`}>
          {[
            {
              icon: Calendar,
              label: "Datas",
              value: "16 – 19 Dez 2026",
            },
            {
              icon: Trophy,
              label: "Prize Pool",
              value: formatPrice(tournament.prizePool),
            },
            {
              icon: Users,
              label: "Equipas",
              value: `${teams.length} (${players.length} jogadores)`,
            },
            {
              icon: MapPin,
              label: "Local",
              value: `${getFlag("PT")} Vila Nova de Gaia, PT`,
            },
            {
              icon: Zap,
              label: "Managers Fantasy",
              value: `${participantCount} equipas`,
            },
          ].map((meta) => {
            const Icon = meta.icon;
            return (
              <div
                key={meta.label}
                className="border-r border-[#161a1f] px-3 py-2 last:border-r-0"
              >
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#929a9e]">
                  <Icon className="h-3 w-3 text-[#4b8bc7]" />
                  {meta.label}
                </div>
                <div className="tabular-nums font-bold text-white">
                  {meta.value}
                </div>
              </div>
            );
          })}
        </div>

        {/* Event Sub-Tabs */}
        <div className="flex overflow-x-auto border-t border-[#161a1f] bg-[#1a222b]">
          {(
            [
              {
                id: "my-team",
                label: `A Minha Equipa (${slots.length}/5)`,
              },
              { id: "overview", label: "Resumo do evento" },
              { id: "players", label: "Lista de jogadores" },
              { id: "leaderboard", label: "Classificação" },
              { id: "rules", label: "Regras & Pontos" },
            ] as { id: HubTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 whitespace-nowrap border-r border-[#161a1f] px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                tab === t.id
                  ? "border-b-2 border-b-[#4b8bc7] bg-[#2d3844] text-white"
                  : "text-[#929a9e] hover:bg-[#242e38] hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="border-t border-[#364653] bg-[#202c36] px-4 py-2 text-[10px] text-[#aabcc8]">
          <strong className="mr-1.5 uppercase tracking-wider text-[#d4b879]">Demonstração</strong>
          Preços estimados; estatísticas e resultados de exemplo não são dados em direto da HLTV.
        </div>
      </div>

      {/* Main Content Layout */}
      <div
        className={
          isFullWidthTab
            ? "block"
            : "grid grid-cols-1 gap-3 lg:grid-cols-12"
        }
      >
        {/* Main Column */}
        <div className={isFullWidthTab ? "w-full" : "min-w-0 space-y-3 lg:col-span-9"}>
          {tab === "overview" && (
            <>
              {/* Direct answer banner about HLTV API & Balanced Pricing */}
              <div className="hltv-box flex flex-col gap-3 border-l-2 border-l-[#4b8bc7] bg-[#24303c] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#4b8bc7]" />
                  <div className="text-xs">
                    <div className="font-bold text-white">
                      Sobre a API da HLTV &amp; os Preços Equilibrados da Roman Imperium Cup X
                    </div>
                    <p className="mt-0.5 text-[#d5d9dc]/85">
                      Esta é uma Fantasy independente inspirada na HLTV, com base de dados própria e preços estimados. As estatísticas, classificações e resultados apresentados são exemplos e devem ser confirmados pela organização; não existe sincronização automática com a HLTV. O painel de administração permite introduzir dados manualmente.
                    </p>
                  </div>
                </div>
                <Link
                  href="/pricing"
                  className="hltv-btn-secondary inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-3 py-1.5 text-[11px]"
                >
                  Ver Fórmula &amp; API <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              {/* Group A & B Standings */}
              <div className="grid gap-3 md:grid-cols-2">
                {renderStandings("Grupo A · Round-Robin Bo1", groupATeams)}
                {renderStandings("Grupo B · Round-Robin Bo1", groupBTeams)}
              </div>

              {/* High Seeds & Prize Distribution */}
              <div className="grid gap-3 md:grid-cols-12">
                <div className="hltv-box overflow-hidden md:col-span-7">
                  <div className="hltv-box-header flex items-center justify-between">
                    <span>Playoffs · High Seeds Diretos</span>
                    <span className="text-[10px] font-normal normal-case text-[#929a9e]">
                      Dupla Eliminação Bo3
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 p-3">
                    {teams
                      .filter((t) => t.groupName === "Playoffs")
                      .map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded-[2px] border border-[#3a4654] bg-[#202933] px-3 py-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <TeamCrest
                              code={t.code}
                              primaryColor={t.primaryColor}
                              secondaryColor={t.secondaryColor}
                              size="md"
                            />
                            <div>
                              <div className="text-sm font-extrabold text-white">
                                {getFlag(t.country)} {t.name}
                              </div>
                              <div className="text-[10px] text-[#929a9e]">
                                HLTV #{t.hltvRank} · VRS #{t.vrsRank}
                              </div>
                            </div>
                          </div>
                          <span className="rounded-[2px] bg-[#e5a93c]/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#e5a93c]">
                            Seed
                          </span>
                        </div>
                      ))}
                  </div>
                  <div className="border-t border-[#161a1f] bg-[#1e2630] px-3 py-2 text-[11px] text-[#929a9e]">
                    <strong className="text-[#d5d9dc]">Formato:</strong> Fase de grupos em Bo1 todos contra todos. Top 3 de cada grupo avança aos Playoffs Bo3 onde entram M80 e SAW.
                  </div>
                </div>

                <div className="hltv-box overflow-hidden md:col-span-5">
                  <div className="hltv-box-header">Distribuição de Prémios</div>
                  <div className="divide-y divide-[#161a1f]">
                    {PRIZE_DISTRIBUTION.map((pr) => (
                      <div
                        key={pr.place}
                        className="flex items-center justify-between bg-[#242e38] px-3 py-2 text-xs"
                      >
                        <span
                          className="font-extrabold"
                          style={{ color: pr.color }}
                        >
                          {pr.place} Lugar
                        </span>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="text-[11px] text-[#929a9e]">
                            {pr.pct}
                          </span>
                          <span className="font-extrabold text-white">
                            {pr.amount}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 13 Attending Teams Grid (HLTV signature) */}
              <div className="hltv-box overflow-hidden">
                <div className="hltv-box-header flex items-center justify-between">
                  <span>Equipas Participantes ({teams.length})</span>
                  <button
                    type="button"
                    onClick={() => setShowLineups((v) => !v)}
                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#4b8bc7] hover:underline"
                  >
                    {showLineups ? (
                      <>
                        Ocultar lineups <ChevronUp className="h-3 w-3" />
                      </>
                    ) : (
                      <>
                        Mostrar lineups <ChevronDown className="h-3 w-3" />
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2.5 bg-[#202933] p-3 sm:grid-cols-2 lg:grid-cols-3">
                  {orderedTeamsForGrid.map((t) => {
                    const tPlayers = playersByTeam.get(t.id) ?? [];
                    const avgPrice = tPlayers.length
                      ? Math.round(
                          tPlayers.reduce((a, b) => a + b.price, 0) /
                            tPlayers.length
                        )
                      : 0;
                    return (
                      <div
                        key={t.id}
                        className="overflow-hidden rounded-[2px] border border-[#161a1f] bg-[#2d3844]"
                      >
                        <div className="flex items-center justify-between border-b border-[#161a1f] bg-[#242e38] px-2.5 py-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <TeamCrest
                              code={t.code}
                              primaryColor={t.primaryColor}
                              secondaryColor={t.secondaryColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-extrabold text-white">
                                {t.name}
                              </div>
                              <div className="text-[10px] text-[#929a9e]">
                                {t.groupName}
                                {t.coach ? ` · Coach: ${t.coach}` : ""}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <div className="text-[10px] font-bold text-[#4b8bc7]">
                              {t.hltvRank ? `HLTV #${t.hltvRank}` : "Unranked"}
                            </div>
                            <div className="text-[10px] text-[#929a9e]">
                              méd. {formatPriceShort(avgPrice)}
                            </div>
                          </div>
                        </div>

                        {showLineups && (
                          <div className="divide-y divide-[#161a1f]/70">
                            {tPlayers.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setInspectPlayer(p)}
                                className="flex w-full items-center justify-between px-2.5 py-1 text-left text-[11px] hover:bg-[#384554]"
                              >
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <span className="h-7 w-7 shrink-0 overflow-hidden rounded bg-[#394b58]"><PlayerPortrait player={p} className="h-full w-full" /></span>
                                  <span>{getFlag(p.country)}</span>
                                  <span className="truncate font-semibold text-[#f0f3f5]">
                                    {p.nickname}
                                  </span>
                                  <span className="text-[9px] text-[#929a9e]">
                                    {p.primaryRole}
                                  </span>
                                </span>
                                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                                  <span className={getRatingClass(p.rating)}>
                                    {formatRating(p.rating)}
                                  </span>
                                  <span className="font-bold text-[#d5d9dc]">
                                    {formatPriceShort(p.price)}
                                  </span>
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === "my-team" && (
            <DraftBuilder
              tournament={tournament}
              teams={teams}
              players={players}
              user={session.user}
              rosterName={rosterName}
              setRosterName={setRosterName}
              slots={slots}
              setSlots={setSlots}
              captainPlayerId={captainPlayerId}
              setCaptainPlayerId={setCaptainPlayerId}
              boosterOne={boosterOne}
              setBoosterOne={setBoosterOne}
              boosterOnePlayerId={boosterOnePlayerId}
              setBoosterOnePlayerId={setBoosterOnePlayerId}
              boosterTwo={boosterTwo}
              setBoosterTwo={setBoosterTwo}
              boosterTwoPlayerId={boosterTwoPlayerId}
              setBoosterTwoPlayerId={setBoosterTwoPlayerId}
              saving={saving}
              onSave={handleSaveRoster}
              onOpenAuth={session.openAuth}
              onInspectPlayer={setInspectPlayer}
            />
          )}

          {tab === "players" && (
            <PlayerMarketTable
              players={players}
              teams={teams}
              selectedIds={selectedIds}
              onInspectPlayer={setInspectPlayer}
              onSelectPlayer={togglePlayerFromOutside}
            />
          )}

          {tab === "leaderboard" && (
            <LeaderboardTable
              entries={leaderboard}
              currentUserId={session.user?.id}
              onInspectRoster={setInspectRosterId}
            />
          )}

          {tab === "rules" && (
            <div className="space-y-3">
              <div className="hltv-box overflow-hidden">
                <div className="hltv-box-header flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 text-[#4b8bc7]" />
                  <span>Sistema de Pontuação (Estilo HLTV Fantasy)</span>
                </div>
                <div className="grid gap-3 p-4 text-xs sm:grid-cols-2">
                  {[
                    {
                      title: "Rating 2.1",
                      val: "(Rating − 1.00) × 50",
                      desc: "Ex: Rating 1.30 dá +15 pts. Rating 0.80 tira −10 pts.",
                    },
                    {
                      title: "Vitória / Derrota da Equipa",
                      val: "+6 pts / −3 pts",
                      desc: "Atribuído em cada jogo concluído. Em Bo3, 2-0 dá +3 bónus sweep (0-2 tira −2).",
                    },
                    {
                      title: "Clutches Ganhos",
                      val: "+2 pts / clutch",
                      desc: "Cada ronda 1vX vencida soma +2 pontos base.",
                    },
                    {
                      title: "Capitão (C)",
                      val: "+25% bónus",
                      desc: "Escolhe 1 jogador como Capitão. Todos os jogos positivos recebem +25% extra.",
                    },
                  ].map((r) => (
                    <div
                      key={r.title}
                      className="rounded-[2px] border border-[#161a1f] bg-[#202933] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{r.title}</span>
                        <span className="tabular-nums font-extrabold text-[#4caf50]">
                          {r.val}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#929a9e]">{r.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="hltv-box overflow-hidden">
                <div className="hltv-box-header">
                  Roles Fantasy (cada role só pode ser usada 1×)
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#161a1f] bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
                    <tr>
                      <th className="px-3 py-2">Role</th>
                      <th className="px-3 py-2">Trigger Major (+5)</th>
                      <th className="px-3 py-2">Trigger Minor (+2)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#161a1f]">
                    {FANTASY_ROLES.map((role) => (
                      <tr key={role.id} className="bg-[#242e38]">
                        <td className="px-3 py-2 font-bold text-white">
                          {role.label}
                        </td>
                        <td className="px-3 py-2 text-[#4caf50]">
                          {role.majorRule}
                        </td>
                        <td className="px-3 py-2 text-[#929a9e]">
                          {role.minorRule}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="hltv-box overflow-hidden">
                <div className="hltv-box-header">
                  Boosters (escolhe até 2 para o torneio)
                </div>
                <div className="grid gap-2.5 p-3 sm:grid-cols-2 lg:grid-cols-3">
                  {FANTASY_BOOSTERS.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-[2px] border border-[#161a1f] bg-[#202933] p-3"
                    >
                      <div
                        className="text-xs font-extrabold"
                        style={{ color: b.badgeColor }}
                      >
                        ⚡ {b.label}
                      </div>
                      <p className="mt-1 text-[11px] text-[#929a9e]">
                        {b.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Narrow HLTV Sidebar */}
        {!isFullWidthTab && (
          <aside className="min-w-0 space-y-3 lg:col-span-3">
            {/* My Draft Widget */}
            <div className="hltv-box overflow-hidden">
              <div className="hltv-box-header flex items-center justify-between">
                <span>O Meu Draft</span>
                <span className="tabular-nums text-[10px] text-[#4b8bc7]">
                  {slots.length}/5
                </span>
              </div>
              <div className="space-y-2.5 p-3">
                {session.user ? (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-bold text-white">
                        {rosterName}
                      </span>
                      <span className="tabular-nums font-extrabold text-[#4caf50]">
                        {myLeaderboardEntry
                          ? `${myLeaderboardEntry.totalPoints > 0 ? "+" : ""}${myLeaderboardEntry.totalPoints} pts`
                          : "0 pts"}
                      </span>
                    </div>
                    {myLeaderboardEntry && (
                      <div className="text-[11px] text-[#929a9e]">
                        Rank Global:{" "}
                        <strong className="tabular-nums text-white">
                          #{myLeaderboardEntry.rank}
                        </strong>{" "}
                        de {leaderboard.length}
                      </div>
                    )}
                    <div className="space-y-1">
                      {[0, 1, 2, 3, 4].map((i) => {
                        const s = slots[i];
                        const p = s ? playerById.get(s.playerId) : null;
                        return (
                          <div
                            key={i}
                            className="flex items-center justify-between rounded-[2px] border border-[#161a1f] bg-[#202933] px-2 py-1 text-[11px]"
                          >
                            {p ? (
                              <>
                                <span className="truncate font-semibold text-white">
                                  {getFlag(p.country)} {p.nickname}
                                </span>
                                <span className="tabular-nums text-[10px] text-[#929a9e]">
                                  {formatPriceShort(p.price)}
                                </span>
                              </>
                            ) : (
                              <span className="text-[#929a9e]/70">
                                — Slot vazio —
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#929a9e]">
                      <span>Restante:</span>
                      <span className="tabular-nums font-bold text-[#4caf50]">
                        {formatPrice(tournament.budgetCap - draftSpent)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab("my-team")}
                      className="hltv-btn-primary w-full py-1.5"
                    >
                      Gerir Equipa
                    </button>
                  </>
                ) : (
                  <div className="space-y-2 text-center">
                    <p className="text-xs text-[#929a9e]">
                      Inicia sessão ou cria conta para montar a tua equipa de{" "}
                      <strong className="text-white">$1,000,000</strong> e competir nas ligas.
                    </p>
                    <button
                      type="button"
                      onClick={() => session.openAuth("register")}
                      className="hltv-btn-primary w-full py-1.5"
                    >
                      Começar Agora
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Matches Sidebar Widget */}
            <div className="hltv-box overflow-hidden">
              <div className="hltv-box-header flex items-center justify-between">
                <span>Jogos &amp; Resultados</span>
                <Link
                  href="/matches"
                  className="text-[10px] font-bold text-[#4b8bc7] hover:underline"
                >
                  Ver todos
                </Link>
              </div>
              <div>{recentMatches.map(renderMatchRow)}</div>
            </div>

            {/* Top Value Picks */}
            <div className="hltv-box overflow-hidden">
              <div className="hltv-box-header">Top Valor (Custo/Benefício)</div>
              <div className="divide-y divide-[#161a1f]">
                {topValuePlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setInspectPlayer(p)}
                    className="flex w-full items-center justify-between bg-[#242e38] px-2.5 py-1.5 text-left text-xs hover:bg-[#313e4c]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span>{getFlag(p.country)}</span>
                      <span className="truncate font-bold text-white">
                        {p.nickname}
                      </span>
                      <span className="text-[10px] text-[#929a9e]">
                        {p.teamCode}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 tabular-nums">
                      <span className="text-[10px] font-bold text-[#4caf50]">
                        V{p.priceBreakdown?.valueIndex ?? 100}
                      </span>
                      <span className="font-bold text-white">
                        {formatPriceShort(p.price)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Mini Leaderboard */}
            <div className="hltv-box overflow-hidden">
              <div className="hltv-box-header flex items-center justify-between">
                <span>Top 5 Global</span>
                <button
                  type="button"
                  onClick={() => setTab("leaderboard")}
                  className="text-[10px] font-bold uppercase text-[#4b8bc7] hover:underline"
                >
                  Ver tudo
                </button>
              </div>
              <div className="divide-y divide-[#161a1f]">
                {leaderboard.slice(0, 5).map((e) => (
                  <button
                    key={e.rosterId}
                    type="button"
                    onClick={() => setInspectRosterId(e.rosterId)}
                    className="flex w-full items-center justify-between bg-[#242e38] px-2.5 py-1.5 text-left text-xs hover:bg-[#313e4c]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`w-4 tabular-nums font-extrabold ${
                          e.rank === 1 ? "text-[#e5a93c]" : "text-[#929a9e]"
                        }`}
                      >
                        {e.rank}.
                      </span>
                      <span className="truncate font-semibold text-white">
                        {getFlag(e.country)} {e.username}
                      </span>
                    </div>
                    <span
                      className={`tabular-nums font-extrabold ${getPointsClass(
                        e.totalPoints
                      )}`}
                    >
                      {e.totalPoints > 0 ? "+" : ""}
                      {e.totalPoints}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Modals */}
      <PlayerModal
        player={inspectPlayer}
        onClose={() => setInspectPlayer(null)}
        inDraft={inspectPlayer ? selectedIds.has(inspectPlayer.id) : false}
        onToggleDraft={togglePlayerFromOutside}
      />
      <RosterInspectModal
        rosterId={inspectRosterId}
        onClose={() => setInspectRosterId(null)}
      />
      <MatchModal
        matchId={inspectMatchId}
        onClose={() => setInspectMatchId(null)}
      />
    </AppShell>
  );
}
