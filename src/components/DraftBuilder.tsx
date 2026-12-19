"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  LayoutGrid,
  List,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import { canAssignBooster, formatBoosterMatchDate, getBoosterOpponent, parseMatchStart, teamLostLastFinishedMatch } from "@/lib/booster-triggers";
import {
  FANTASY_ROLES,
  ROLE_POINTS,
  formatPrice,
  formatRating,
  getFantasyRole,
  getFlag,
  suggestDefaultRole,
  usesLegacyFantasyRoles,
  type FantasyRoleDef,
} from "@/lib/constants";
import type {
  BoosterAssignmentDTO,
  BoosterAssignmentInput,
  MatchDTO,
  PlayerDTO,
  TeamDTO,
  TournamentDTO,
  UserDTO,
} from "@/lib/types";
import { getPlayerPhoto } from "@/lib/player-images";
import { RoleGlyph } from "./BoosterIcon";
import { AssignmentPlayerPanel, BoosterPicker, PlayerAssignmentDialog } from "./BoosterPicker";
import { FantasyMarket } from "./FantasyMarket";
import { PlayerPortrait } from "./PlayerPortrait";
import { TeamCrest } from "./TeamCrest";
import { useMatchStats, type MatchStatsEntry } from "./useMatchStats";

export interface DraftSlot {
  playerId: number;
  assignedRole: string;
}

interface DraftBuilderProps {
  tournament: TournamentDTO;
  draftLocked: boolean;
  teams: TeamDTO[];
  players: PlayerDTO[];
  user: UserDTO | null;
  rosterName: string;
  setRosterName: (v: string) => void;
  slots: DraftSlot[];
  setSlots: React.Dispatch<React.SetStateAction<DraftSlot[]>>;
  captainPlayerId: number | null;
  setCaptainPlayerId: (id: number | null) => void;
  matches: MatchDTO[];
  rosterExists: boolean;
  savedPlayerIds: number[];
  savedBoosterAssignments: BoosterAssignmentDTO[];
  savingBoosters: boolean;
  onSaveBoosters: (assignments: BoosterAssignmentInput[]) => Promise<string | null>;
  saving: boolean;
  onSave: () => void;
  onOpenAuth: (mode?: "login" | "register") => void;
  onInspectPlayer: (p: PlayerDTO) => void;
}

interface RolePickerProps {
  player: PlayerDTO;
  assignedRole: string;
  occupiedRoles: ReadonlyMap<string, string>;
  locked: boolean;
  legacyScoring: boolean;
  matches: MatchDTO[];
  onAssign: (roleId: string) => void;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
}

function RolePowerView({
  role,
  entry,
  loading,
  playerId,
}: {
  role: FantasyRoleDef | undefined;
  entry: MatchStatsEntry | undefined;
  loading: boolean;
  playerId: number;
}) {
  const stats = entry && !("error" in entry) ? entry : null;
  const rows = role && stats
    ? stats.power.map((player) => ({ ...player, rate: player.roleRates[role.id] }))
    : [];
  const ranked = rows
    .filter((row) => row.rate && row.rate.sample > 0)
    .sort((a, b) =>
      (b.rate.successPct ?? -1) - (a.rate.successPct ?? -1) ||
      b.rate.sample - a.rate.sample ||
      a.nickname.localeCompare(b.nickname)
    );
  const selected = rows.find((row) => row.playerId === playerId);
  const sample = ranked.reduce((max, row) => Math.max(max, row.rate.sample), 0);

  return (
    <section aria-label="Power view da role" className="mt-4 rounded-md border border-[#405667] bg-[#1c2f3d] p-3 text-left">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-extrabold uppercase tracking-wide text-white">Power view</h4>
        {sample > 0 && <span className="text-[10px] text-[#8ba1b1]">últimos {sample} jogos</span>}
      </div>
      {!role ? (
        <p className="mt-2 text-xs text-[#a6b9c7]">Seleciona uma role para veres o desempenho.</p>
      ) : loading ? (
        <p className="mt-2 text-xs text-[#a6b9c7]">A carregar estatísticas...</p>
      ) : !entry || "error" in entry ? (
        <p className="mt-2 text-xs text-[#a6b9c7]">Não foi possível carregar as estatísticas.</p>
      ) : ranked.length === 0 ? (
        <p className="mt-2 text-xs text-[#a6b9c7]">Sem métricas Cito suficientes para avaliar esta role.</p>
      ) : (
        <>
          {selected?.rate && selected.rate.sample > 0 && (
            <p className="mt-2 rounded bg-[#263b4a] px-2 py-1.5 text-[11px] text-[#d7e4ec]">
              <strong className="text-white">{selected.nickname}:</strong>{" "}
              <span className="font-extrabold text-[#a6e6b9]">{selected.rate.successPct}% de sucesso</span>{" "}
              (+5×{selected.rate.major}, +2×{selected.rate.minor}, −2×{selected.rate.penalty})
            </p>
          )}
          <ol className="mt-2 space-y-1">
            {ranked.map((row, index) => (
              <li
                key={row.playerId}
                className={`grid grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-2 rounded px-1.5 py-1 ${
                  row.playerId === playerId ? "bg-[#29485d] ring-1 ring-[#78c7f4]" : ""
                }`}
              >
                <span className="text-right text-[10px] tabular-nums text-[#8ba1b1]">{index + 1}</span>
                <span className="min-w-0 truncate text-[11px] font-bold text-white">
                  {row.nickname} <span className="text-[9px] font-normal text-[#8ba1b1]">{row.teamCode}</span>
                </span>
                <span className="text-[11px] font-extrabold tabular-nums text-[#a6e6b9]">
                  {row.rate.successPct}%
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[10px] text-[#8ba1b1]">
            Percentagem de jogos em que a role deu pontos (+5 ou +2), nos últimos 10 jogos com box score Cito.
          </p>
        </>
      )}
    </section>
  );
}

function RolePicker({ player, assignedRole, occupiedRoles, locked, legacyScoring, matches, onAssign, onClose, onPrevious, onNext }: RolePickerProps) {
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [detailed, setDetailed] = useState(false);
  const role = getFantasyRole(previewId ?? assignedRole);
  const current = getFantasyRole(assignedRole);
  const occupiedBy = role && occupiedRoles.get(role.id);
  const alreadyAssigned = role?.id === assignedRole;
  const canAssign = role && !alreadyAssigned && (!occupiedBy || current);
  const playerMatches = matches
    .filter((match) => match.teamAId === player.teamId || match.teamBId === player.teamId)
    .sort((a, b) => parseMatchStart(a.scheduledAt) - parseMatchStart(b.scheduledAt) || a.id - b.id);
  const statsMatch = [...playerMatches].reverse().find((match) => match.status === "finished")
    ?? playerMatches.find((match) => match.status === "scheduled")
    ?? playerMatches.at(-1);
  const { entry: statsEntry, loading: statsLoading } = useMatchStats(statsMatch?.id);

  return (
    <PlayerAssignmentDialog
      title={locked ? "Consultar roles" : "Atribuir role"}
      titleId="role-picker-title"
      closeLabel="Fechar roles"
      nickname={player.nickname}
      onClose={onClose}
    >
      <section aria-label="Roles disponíveis" className="min-w-0 space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">{FANTASY_ROLES.length} roles HLTV</h3>
          <button type="button" aria-pressed={detailed} onClick={() => setDetailed((previous) => !previous)} className="hltv-btn-secondary inline-flex items-center gap-1.5 px-2 py-1 text-xs">
            {detailed ? <LayoutGrid aria-hidden="true" className="h-3.5 w-3.5" /> : <List aria-hidden="true" className="h-3.5 w-3.5" />}
            {detailed ? "Vista em grelha" : "Vista detalhada"}
          </button>
        </div>
        <div className={detailed ? "grid gap-1.5" : "grid grid-cols-3 gap-1.5 sm:grid-cols-4"}>
          {FANTASY_ROLES.map((option) => {
            const owner = occupiedRoles.get(option.id);
            const active = role?.id === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                aria-label={option.label}
                onClick={() => setPreviewId(option.id)}
                className={`flex min-w-0 rounded-md border p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ed5ff] ${
                  detailed ? "items-center gap-2 text-left" : "flex-col items-center gap-1 text-center"
                } ${active ? "border-[#7cc3ee] bg-[#29485d] text-white shadow-[0_0_12px_#6cb8ec33]" : "border-transparent text-[#d7e4ec] hover:border-[#507890] hover:bg-[#20384a]"}`}
              >
                <RoleGlyph roleId={option.hltvId} size={detailed ? "sm" : "md"} />
                <span className="min-w-0">
                  <span className="block text-[10px] font-bold leading-tight!">{option.label}</span>
                  {detailed && <span className="mt-1 block text-[10px] text-[#a6b9c7]">+{ROLE_POINTS.major}: {option.majorRule}</span>}
                  {option.id === assignedRole ? <span className="mt-0.5 block text-[10px] text-[#a5e4ba]">Atual</span> : owner && <span className="mt-0.5 block truncate text-[10px] text-[#cebb92]">{owner}</span>}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[#a6b9c7]">Cada role só pode ser usada uma vez na equipa.{!locked && " Guarda a equipa depois de atribuir as roles."}</p>
      </section>
      <section aria-label="Critérios da role" className="mx-4 mb-4 flex flex-col justify-center rounded-lg border border-[#405667] bg-[#293c4b] p-4 text-center sm:mx-5 lg:mx-0 lg:my-5">
        {role ? (
          <>
            <div className="mx-auto"><RoleGlyph roleId={role.hltvId} size="lg" /></div>
            <h3 className="mt-2 text-xl font-extrabold text-white">{role.label}</h3>
            <dl className="mt-4 divide-y divide-[#405667] text-left text-sm">
              <div className="grid grid-cols-[3.5rem_1fr] gap-2 py-2"><dt className="font-extrabold text-[#a5e4ba]">+{ROLE_POINTS.major} pts</dt><dd>{role.majorRule}</dd></div>
              <div className="grid grid-cols-[3.5rem_1fr] gap-2 py-2"><dt className="font-extrabold text-[#add9f4]">+{ROLE_POINTS.minor} pts</dt><dd>{role.minorRule}</dd></div>
              <div className="grid grid-cols-[3.5rem_1fr] gap-2 py-2"><dt className="font-extrabold text-[#f1abab]">{ROLE_POINTS.penalty} pts</dt><dd>Não cumpre nenhum dos critérios.</dd></div>
            </dl>
            <RolePowerView role={role} entry={statsEntry} loading={statsLoading} playerId={player.id} />
            {occupiedBy && <p className="mt-2 text-xs text-[#e2c78c]">Role atribuída a {occupiedBy}.</p>}
          </>
        ) : <p className="py-8 text-sm text-[#c2d2dd]">Seleciona um ícone para ver os critérios da role.</p>}
        {legacyScoring && <p className="mt-2 text-xs text-[#b4c7d3]">Critérios oficiais de referência. Este torneio mantém a pontuação original.</p>}
        {locked ? (
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#e2c78c]"><Lock aria-hidden="true" className="h-4 w-4 shrink-0" /> As roles estão bloqueadas.</p>
        ) : role && (
          <button type="button" disabled={!canAssign} className="hltv-btn-primary mt-4 w-full px-3 py-2" onClick={() => { if (canAssign) onAssign(role.id); }}>
            {alreadyAssigned ? "Role atual" : occupiedBy && !current ? "Role indisponível" : occupiedBy ? "Trocar roles" : "Atribuir role ao jogador"}
          </button>
        )}
      </section>
      <AssignmentPlayerPanel player={player} onPrevious={onPrevious} onNext={onNext} />
    </PlayerAssignmentDialog>
  );
}

export function DraftBuilder({
  tournament, draftLocked: locked, teams, players, user, rosterName, setRosterName, slots, setSlots,
  captainPlayerId, setCaptainPlayerId, matches, rosterExists, savedPlayerIds,
  savedBoosterAssignments, savingBoosters, onSaveBoosters, saving, onSave, onOpenAuth, onInspectPlayer,
}: DraftBuilderProps) {
  const [boosterPlayerId, setBoosterPlayerId] = useState<number | null>(null);
  const [rolePlayerId, setRolePlayerId] = useState<number | null>(null);

  const playerById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const selectedIds = useMemo(() => new Set(slots.map((s) => s.playerId)), [slots]);
  const takenRoles = useMemo(() => new Set(slots.map((s) => s.assignedRole)), [slots]);
  const teamCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const slot of slots) {
      const player = playerById.get(slot.playerId);
      if (player) counts.set(player.teamId, (counts.get(player.teamId) ?? 0) + 1);
    }
    return counts;
  }, [slots, playerById]);
  const lineupPlayerIds = slots.filter((slot) => playerById.has(slot.playerId)).map((slot) => slot.playerId);
  const boosterIndex = boosterPlayerId === null ? -1 : lineupPlayerIds.indexOf(boosterPlayerId);
  const boosterPlayer = boosterIndex >= 0 ? playerById.get(lineupPlayerIds[boosterIndex]) : undefined;
  const roleIndex = rolePlayerId === null ? -1 : lineupPlayerIds.indexOf(rolePlayerId);
  const rolePlayer = roleIndex >= 0 ? playerById.get(lineupPlayerIds[roleIndex]) : undefined;
  const roleSlot = slots.find((slot) => slot.playerId === rolePlayerId);
  const upcomingMatches = matches.filter((match) => canAssignBooster(match))
    .sort((a, b) => parseMatchStart(a.scheduledAt) - parseMatchStart(b.scheduledAt) || a.id - b.id);
  const totalSpent = slots.reduce((sum, slot) => sum + (playerById.get(slot.playerId)?.price ?? 0), 0);
  const remaining = tournament.budgetCap - totalSpent;
  const openSlots = Math.max(0, 5 - slots.length);
  const averageLeft = openSlots ? Math.floor(remaining / openSlots) : 0;
  const pctUsed = Math.min(100, Math.max(0, (totalSpent / tournament.budgetCap) * 100));
  const featuredPhotos = ["story", "lake", "arrozdoce", "kl1o", "maden"]
    .map((nick) => players.find((p) => p.nickname.toLowerCase() === nick && !selectedIds.has(p.id) && getPlayerPhoto(p)))
    .filter((p): p is PlayerDTO => Boolean(p));

  function togglePlayer(player: PlayerDTO) {
    if (locked) return;
    if (selectedIds.has(player.id)) {
      const next = slots.filter((slot) => slot.playerId !== player.id);
      setSlots(next);
      if (captainPlayerId === player.id) setCaptainPlayerId(next[0]?.playerId ?? null);
      setBoosterPlayerId((previous) => previous === player.id ? null : previous);
      setRolePlayerId((previous) => previous === player.id ? null : previous);
      return;
    }
    if (!player.active || player.isTba || slots.length >= 5 || player.price > remaining || (teamCounts.get(player.teamId) ?? 0) >= tournament.maxPerTeam) return;
    setSlots([...slots, { playerId: player.id, assignedRole: suggestDefaultRole(player.primaryRole, takenRoles) }]);
    if (slots.length === 0) setCaptainPlayerId(player.id);
  }

  function changeRole(playerId: number, newRole: string) {
    if (locked || !getFantasyRole(newRole)) return;
    setSlots((prev) => {
      const current = prev.find((s) => s.playerId === playerId);
      const conflict = prev.find((s) => s.playerId !== playerId && s.assignedRole === newRole);
      if (!current || (conflict && !getFantasyRole(current.assignedRole))) return prev;
      return prev.map((s) => s.playerId === playerId ? { ...s, assignedRole: newRole } : conflict && s.playerId === conflict.playerId ? { ...s, assignedRole: current.assignedRole } : s);
    });
  }

  function clearDraft() {
    if (locked) return;
    setSlots([]);
    setCaptainPlayerId(null);
    setBoosterPlayerId(null);
    setRolePlayerId(null);
  }

  function autoFillBalanced() {
    if (locked) return;
    const pool = players.filter((p) => p.active && !p.isTba);
    const ranked = [...pool].sort((a, b) => (b.expectedPoints + b.rating * 8) - (a.expectedPoints + a.rating * 8));
    const chosen: PlayerDTO[] = [];
    const counts = new Map<number, number>();
    let money = tournament.budgetCap;

    for (const candidate of ranked) {
      if (chosen.length >= 5) break;
      if (candidate.price > money || (counts.get(candidate.teamId) ?? 0) >= tournament.maxPerTeam) continue;
      const afterCounts = new Map(counts);
      afterCounts.set(candidate.teamId, (afterCounts.get(candidate.teamId) ?? 0) + 1);
      const stillNeeded = 4 - chosen.length;
      const cheapest = pool.filter((p) => p.id !== candidate.id && !chosen.some((c) => c.id === p.id)).sort((a, b) => a.price - b.price);
      let reserve = 0;
      let possible = 0;
      for (const p of cheapest) {
        if (possible >= stillNeeded) break;
        if ((afterCounts.get(p.teamId) ?? 0) >= tournament.maxPerTeam) continue;
        reserve += p.price; possible++;
        afterCounts.set(p.teamId, (afterCounts.get(p.teamId) ?? 0) + 1);
      }
      if (possible < stillNeeded || candidate.price + reserve > money) continue;
      chosen.push(candidate);
      money -= candidate.price;
      counts.set(candidate.teamId, (counts.get(candidate.teamId) ?? 0) + 1);
    }
    const used = new Set<string>();
    setSlots(chosen.map((player) => {
      const assignedRole = suggestDefaultRole(player.primaryRole, used);
      used.add(assignedRole);
      return { playerId: player.id, assignedRole };
    }));
    setCaptainPlayerId(chosen[0]?.id ?? null);
    setBoosterPlayerId(null);
    setRolePlayerId(null);
  }

  return (
    <div className="space-y-5">
      {locked && <div className="flex items-center gap-2 rounded border border-[#c39b50]/50 bg-[#4a3b23]/40 px-4 py-2.5 text-xs text-[#eed397]"><Lock className="h-4 w-4 shrink-0" /><span><strong>Fantasy fechada.</strong> Já não podes criar equipas nem alterar o plantel.</span></div>}

      <section aria-labelledby="draft-title" className="overflow-hidden rounded border border-[#354451] bg-[#202b35] shadow-[0_12px_32px_rgba(0,0,0,0.16)]">
        <div className="flex flex-col justify-between gap-3 border-b border-[#354451] bg-[#263540] px-4 py-3.5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#65b5e7]">01 / A tua seleção</p>
            <div className="mt-0.5 flex items-center gap-2.5"><h2 id="draft-title" className="text-xl font-extrabold tracking-tight text-white">A tua equipa<span className="text-[#65b5e7]">.</span></h2><span className="rounded border border-[#446478] bg-[#1d2b36] px-2 py-0.5 text-[10px] font-extrabold text-[#a9d5f1]">{slots.length} / 5</span></div>
            <p className="mt-0.5 text-[11px] text-[#a3b4bf]">{locked ? "O plantel já não pode ser alterado." : "Escolhe os teus 5 jogadores para entrares em jogo."}</p>
          </div>
          {!locked && <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={locked} onClick={autoFillBalanced} className="hltv-btn-secondary flex h-9 items-center gap-1.5 border-[#46606f] px-3 disabled:opacity-40"><Sparkles className="h-3.5 w-3.5 text-[#e7bb64]" /> Sugestão automática</button>
            <button type="button" disabled={locked || slots.length === 0} onClick={clearDraft} title="Limpar seleção" aria-label="Limpar seleção" className="hltv-btn-secondary flex h-9 w-9 items-center justify-center border-[#46606f] disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" /></button>
            {user ? <button type="button" onClick={onSave} disabled={locked || saving || remaining < 0} className="hltv-btn-primary flex h-9 items-center gap-1.5 border-[#378abf] bg-[#3287bc] px-4"><Save className="h-3.5 w-3.5" /> {saving ? "A guardar..." : slots.length === 5 ? "Guardar equipa" : "Guardar rascunho"}</button> : <button type="button" onClick={() => onOpenAuth("register")} className="hltv-btn-primary flex h-9 items-center gap-1.5 border-[#378abf] bg-[#3287bc] px-4"><UserPlus className="h-3.5 w-3.5" /> Entrar para guardar</button>}
          </div>}
        </div>

        <div className="grid gap-3 border-b border-[#354451] bg-[#1c2731] px-4 py-3 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-7">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-4"><span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#94a8b5]">Budget disponível</span><strong aria-live="polite" className={`tabular-nums text-base font-extrabold leading-none ${remaining < 0 ? "text-[#f18a84]" : "text-[#91e3ab]"}`}>{formatPrice(remaining)}</strong></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#111a22]"><div className={`h-full rounded-full transition-all ${remaining < 0 ? "bg-[#df6c65]" : "bg-[#55bd91]"}`} style={{ width: `${pctUsed}%` }} /></div>
            <p className="mt-1 text-[10px] text-[#8095a3]">de {formatPrice(tournament.budgetCap)} · {formatPrice(totalSpent)} gasto</p>
          </div>
          <div className="flex items-center gap-5 sm:contents"><div className="sm:border-l sm:border-[#344550] sm:pl-5"><span className="block text-[10px] font-bold uppercase tracking-wide text-[#899eab]">Jogadores</span><strong className="tabular-nums text-[13px] text-white">{slots.length} / 5</strong></div><div className="sm:border-l sm:border-[#344550] sm:pl-5"><span className="block text-[10px] font-bold uppercase tracking-wide text-[#899eab]">Média por lugar</span><strong className="tabular-nums text-[13px] text-white">{openSlots ? formatPrice(averageLeft) : "Equipa completa"}</strong></div></div>
        </div>

        <div className="px-3 pt-3 sm:px-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8fa3b0]">O teu cinco inicial</span>
            {!locked && <span className="hidden text-[10px] text-[#8095a3] sm:inline">Função no topo do cartão</span>}
          </div>
          <div className="grid grid-flow-col auto-cols-[minmax(180px,1fr)] gap-2 overflow-x-auto pb-2 sm:auto-cols-auto sm:grid-flow-row sm:grid-cols-5 sm:gap-3 sm:overflow-visible">
            {[0, 1, 2, 3, 4].map((idx) => {
              const slot = slots[idx];
              const player = slot ? playerById.get(slot.playerId) : undefined;
              if (!player || !slot) {
                if (locked) {
                  return (
                    <div key={`empty-${idx}`} className="flex min-h-[258px] items-center justify-center rounded border border-dashed border-[#526675] bg-[#1b2731] text-[11px] text-[#9eb0bb]">
                      Lugar {idx + 1} · vazio
                    </div>
                  );
                }
                const preview = featuredPhotos[(idx - slots.length) % Math.max(featuredPhotos.length, 1)];
                return (
                  <a href="#mercado-jogadores" key={`empty-${idx}`} className="group relative flex min-h-[258px] flex-col items-center justify-center overflow-hidden rounded border border-dashed border-[#526675] bg-[#1b2731] text-center transition-colors hover:border-[#70bbe4] hover:bg-[#233541]">
                    {preview && <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50 grayscale"><PlayerPortrait player={preview} fit="cover" className="h-full w-full" /></span>}
                    <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#16222c]/95 via-[#1b2934]/45 to-[#1b2934]/15" />
                    <span className="relative z-10 mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-[#577386] bg-[#223c4d]/95 text-[#a5ddfa] group-hover:bg-[#31516a]"><Plus className="h-4 w-4" /></span>
                    <strong className="relative z-10 text-[11px] font-extrabold text-[#dbe8ef]">Adicionar jogador</strong>
                    <span className="relative z-10 mt-1 text-[10px] text-[#9eb0bb]">Lugar {String(idx + 1).padStart(2, "0")} · vazio</span>
                  </a>
                );
              }
              const isCaptain = player.id === captainPlayerId;
              const roleDef = getFantasyRole(slot.assignedRole);
              const nextMatch = upcomingMatches.find((match) => match.teamAId === player.teamId || match.teamBId === player.teamId);
              const teamEliminated = !nextMatch && teamLostLastFinishedMatch(matches, player.teamId);
              const hasHistory = savedBoosterAssignments.some((assignment) => assignment.playerId === player.id);
              const boosterAction = nextMatch || !locked ? "Adicionar booster" : "Ver boosters";
              return (
                <article key={player.id} className={`flex min-w-0 flex-col overflow-hidden rounded border bg-[#263744] ${isCaptain ? "border-[#b4975b]" : "border-[#405463]"}`}>
                  <div className="relative z-10 border-b border-[#46637a] bg-[#13212c]">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={locked ? `Consultar roles de ${player.nickname}` : `Atribuir role a ${player.nickname}`}
                      onClick={() => setRolePlayerId(player.id)}
                      className="flex min-h-9 w-full items-center gap-1.5 bg-linear-to-r from-[#203e54] to-[#152633] px-2 text-left text-[10px] font-extrabold text-[#dce9f1] transition-colors hover:from-[#2e526c] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#8ed5ff]"
                    >
                      {roleDef && <RoleGlyph roleId={roleDef.hltvId} size="sm" />}
                      <span className="min-w-0 flex-1 truncate">{roleDef?.label ?? (locked ? "Role anterior bloqueada" : "Atribuir role")}</span>
                      {locked ? <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#8eb4ca]" /> : <Plus aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#9ccbe6]" />}
                    </button>
                  </div>
                  <div className="relative h-[148px] overflow-hidden bg-gradient-to-b from-[#344e60] to-[#263744]">
                    <TeamCrest code={player.teamCode} primaryColor={player.teamColor} size="xl" className="absolute bottom-1 right-1 opacity-10" />
                    <button type="button" onClick={() => onInspectPlayer(player)} aria-label={`Ver perfil de ${player.nickname}`} className="absolute inset-0 h-full w-full"><PlayerPortrait player={player} fit="cover" className="h-full w-full" /></button>
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-t from-[#14212b]/90 via-[#14212b]/35 to-transparent" />
                    <button type="button" disabled={locked} onClick={() => setCaptainPlayerId(player.id)} title="Escolher capitão" aria-label={`Definir ${player.nickname} como capitão`} className={`absolute left-2 top-2 z-20 flex h-6 items-center gap-1 rounded px-1.5 text-[9px] font-extrabold ${isCaptain ? "bg-[#dfb758] text-[#241e12]" : "border border-[#67808e] bg-[#1a2831]/90 text-[#ced8dd] hover:text-[#f2ca75]"}`}><Crown className="h-3 w-3" /> {isCaptain ? "CAPITÃO" : "C"}</button>
                    {!locked && <button type="button" onClick={() => togglePlayer(player)} aria-label={`Remover ${player.nickname}`} title="Remover jogador" className="absolute right-2 top-2 z-20 flex h-6 w-6 items-center justify-center rounded bg-[#15212b]/90 text-[#d6e3eb] hover:bg-[#9e4a4c]"><X className="h-3.5 w-3.5" /></button>}
                  </div>
                  <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-2">
                    <button type="button" onClick={() => onInspectPlayer(player)} className="block max-w-full truncate text-left text-[12px] font-extrabold text-white hover:text-[#8cd1ff]">{getFlag(player.country)} {player.nickname}</button>
                    <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px]"><span className="truncate text-[#a2b5c1]">{player.teamCode} · {formatRating(player.rating)}</span><span className="shrink-0 tabular-nums font-extrabold text-[#8ee0a8]">{formatPrice(player.price)}</span></div>
                    <div className="mt-2 flex flex-1 flex-col items-center justify-end gap-2 border-t border-[#3e5362] pt-2 text-center">
                      {nextMatch ? (
                        <p className="text-[10px] font-semibold text-[#d2e1ea]">
                          {formatBoosterMatchDate(nextMatch.scheduledAt)}
                          <span className="block text-[#a8bbca]">vs. {getBoosterOpponent(nextMatch, player.teamId)}</span>
                        </p>
                      ) : teamEliminated ? (
                        <p className="text-[10px] font-semibold text-[#a8bbca]">Equipa eliminada</p>
                      ) : (
                        <p className="text-[10px] text-[#a8bbca]">Próximo jogo por anunciar</p>
                      )}
                      <button
                        type="button"
                        onClick={() => setBoosterPlayerId(player.id)}
                        aria-label={`${boosterAction} de ${player.nickname}`}
                        aria-haspopup="dialog"
                        className="flex min-h-8 w-full items-center justify-center gap-1 rounded-full border border-[#577080] bg-[#1b2a36] px-1.5 py-1 text-[10px] font-bold text-[#e0edf5] transition-colors hover:border-[#92c8e7] hover:bg-[#2c4558] focus-visible:outline-2 focus-visible:outline-[#8ed5ff]"
                      >
                        <Zap aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${hasHistory ? "text-[#e7bb64]" : "text-[#8eb4ca]"}`} /> {boosterAction}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-1">
          <label className="flex min-w-0 items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-[#94a9b5]">Nome <input aria-label="Nome da equipa fantasy" value={rosterName} onChange={(e) => setRosterName(e.target.value)} disabled={locked} maxLength={36} className="hltv-input h-8 w-40 border-[#405361] bg-[#17232d] normal-case tracking-normal text-white sm:w-52" /></label>
          {locked ? <span className="text-[10px] text-[#8ea2af]">{rosterExists ? "Plantel em modo de consulta" : "Não tens uma equipa inscrita"}</span> : remaining < 0 ? <span className="flex items-center gap-1 text-[10px] font-bold text-[#f18a84]"><AlertTriangle className="h-3.5 w-3.5" /> Acima do orçamento</span> : slots.length === 5 ? <span className="flex items-center gap-1 text-[10px] font-bold text-[#8cdaa7]"><CheckCircle2 className="h-3.5 w-3.5" /> Equipa pronta a guardar</span> : <span className="text-[10px] text-[#8ea2af]">Máximo {tournament.maxPerTeam} por equipa · clica na coroa para escolher o capitão</span>}
        </div>

      </section>

      {!locked && <FantasyMarket players={players} teams={teams} selectedIds={selectedIds} teamCounts={teamCounts} maxPerTeam={tournament.maxPerTeam} remainingBudget={remaining} budgetCap={tournament.budgetCap} draftLocked={locked} onSelectPlayer={togglePlayer} onInspectPlayer={onInspectPlayer} />}

      {rolePlayer && roleSlot && (
        <RolePicker
          key={`role-${rolePlayer.id}`}
          player={rolePlayer}
          assignedRole={roleSlot.assignedRole}
          occupiedRoles={new Map(slots.filter((slot) => slot.playerId !== rolePlayer.id).map((slot) => [slot.assignedRole, playerById.get(slot.playerId)?.nickname ?? "Outro jogador"]))}
          locked={locked}
          legacyScoring={usesLegacyFantasyRoles(tournament.hltvId)}
          matches={matches}
          onAssign={(roleId) => { changeRole(rolePlayer.id, roleId); setRolePlayerId(null); }}
          onClose={() => setRolePlayerId(null)}
          onPrevious={roleIndex > 0 ? () => setRolePlayerId(lineupPlayerIds[roleIndex - 1]) : undefined}
          onNext={roleIndex < lineupPlayerIds.length - 1 ? () => setRolePlayerId(lineupPlayerIds[roleIndex + 1]) : undefined}
        />
      )}
      {boosterPlayer && (
        <BoosterPicker
          key={boosterPlayer.id}
          player={boosterPlayer}
          matches={matches}
          playerIsSaved={savedPlayerIds.includes(boosterPlayer.id)}
          isAuthenticated={Boolean(user)}
          assignments={savedBoosterAssignments}
          saving={savingBoosters}
          onSave={onSaveBoosters}
          onClose={() => setBoosterPlayerId(null)}
          onLogin={() => {
            setBoosterPlayerId(null);
            onOpenAuth("login");
          }}
          onPrevious={boosterIndex > 0 ? () => setBoosterPlayerId(lineupPlayerIds[boosterIndex - 1]) : undefined}
          onNext={boosterIndex < lineupPlayerIds.length - 1 ? () => setBoosterPlayerId(lineupPlayerIds[boosterIndex + 1]) : undefined}
        />
      )}
    </div>
  );
}
