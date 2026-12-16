"use client";

import { useMemo } from "react";
import {
  AlertTriangle, CheckCircle2, ChevronDown, Crown, Lock, Plus, RotateCcw,
  Save, Sparkles, UserPlus, X, Zap,
} from "lucide-react";
import { FANTASY_BOOSTERS, FANTASY_ROLES, formatPrice, formatRating, getFlag, suggestDefaultRole } from "@/lib/constants";
import type { PlayerDTO, TeamDTO, TournamentDTO, UserDTO } from "@/lib/types";
import { getPlayerPhoto } from "@/lib/player-images";
import { FantasyMarket } from "./FantasyMarket";
import { PlayerPortrait } from "./PlayerPortrait";
import { TeamCrest } from "./TeamCrest";

export interface DraftSlot { playerId: number; assignedRole: string }

interface DraftBuilderProps {
  tournament: TournamentDTO;
  teams: TeamDTO[];
  players: PlayerDTO[];
  user: UserDTO | null;
  rosterName: string;
  setRosterName: (v: string) => void;
  slots: DraftSlot[];
  setSlots: React.Dispatch<React.SetStateAction<DraftSlot[]>>;
  captainPlayerId: number | null;
  setCaptainPlayerId: (id: number | null) => void;
  boosterOne: string;
  setBoosterOne: (v: string) => void;
  boosterOnePlayerId: number | null;
  setBoosterOnePlayerId: (id: number | null) => void;
  boosterTwo: string;
  setBoosterTwo: (v: string) => void;
  boosterTwoPlayerId: number | null;
  setBoosterTwoPlayerId: (id: number | null) => void;
  saving: boolean;
  onSave: () => void;
  onOpenAuth: (mode?: "login" | "register") => void;
  onInspectPlayer: (p: PlayerDTO) => void;
}

export function DraftBuilder({
  tournament, teams, players, user, rosterName, setRosterName, slots, setSlots,
  captainPlayerId, setCaptainPlayerId, boosterOne, setBoosterOne,
  boosterOnePlayerId, setBoosterOnePlayerId, boosterTwo, setBoosterTwo,
  boosterTwoPlayerId, setBoosterTwoPlayerId, saving, onSave, onOpenAuth,
  onInspectPlayer,
}: DraftBuilderProps) {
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

  const totalSpent = slots.reduce((sum, slot) => sum + (playerById.get(slot.playerId)?.price ?? 0), 0);
  const remaining = tournament.budgetCap - totalSpent;
  const openSlots = Math.max(0, 5 - slots.length);
  const averageLeft = openSlots ? Math.floor(remaining / openSlots) : 0;
  const pctUsed = Math.min(100, Math.max(0, (totalSpent / tournament.budgetCap) * 100));
  const locked = tournament.draftLocked && user?.role !== "admin";
  const chosenPlayers = slots.map((slot) => playerById.get(slot.playerId)).filter((p): p is PlayerDTO => Boolean(p));
  const featuredPhotos = ["story", "lake", "arrozdoce", "kl1o", "maden"]
    .map((nick) => players.find((p) => p.nickname.toLowerCase() === nick && !selectedIds.has(p.id) && getPlayerPhoto(p)))
    .filter((p): p is PlayerDTO => Boolean(p));

  function togglePlayer(player: PlayerDTO) {
    if (locked) return;
    if (selectedIds.has(player.id)) {
      const next = slots.filter((slot) => slot.playerId !== player.id);
      setSlots(next);
      if (captainPlayerId === player.id) setCaptainPlayerId(next[0]?.playerId ?? null);
      if (boosterOnePlayerId === player.id) setBoosterOnePlayerId(null);
      if (boosterTwoPlayerId === player.id) setBoosterTwoPlayerId(null);
      return;
    }
    if (!player.active || player.isTba || slots.length >= 5 || player.price > remaining || (teamCounts.get(player.teamId) ?? 0) >= tournament.maxPerTeam) return;
    setSlots([...slots, { playerId: player.id, assignedRole: suggestDefaultRole(player.primaryRole, takenRoles) }]);
    if (slots.length === 0) setCaptainPlayerId(player.id);
  }

  function changeRole(playerId: number, newRole: string) {
    setSlots((prev) => {
      const current = prev.find((s) => s.playerId === playerId);
      const conflict = prev.find((s) => s.playerId !== playerId && s.assignedRole === newRole);
      if (!current) return prev;
      return prev.map((s) => s.playerId === playerId ? { ...s, assignedRole: newRole } : conflict && s.playerId === conflict.playerId ? { ...s, assignedRole: current.assignedRole } : s);
    });
  }

  function clearDraft() {
    if (locked) return;
    setSlots([]);
    setCaptainPlayerId(null);
    setBoosterOne(""); setBoosterOnePlayerId(null);
    setBoosterTwo(""); setBoosterTwoPlayerId(null);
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
    setBoosterOne(""); setBoosterOnePlayerId(null);
    setBoosterTwo(""); setBoosterTwoPlayerId(null);
  }

  const boosterSettings = [
    { label: "Booster 1", value: boosterOne, set: setBoosterOne, other: boosterTwo, playerId: boosterOnePlayerId, setPlayer: setBoosterOnePlayerId },
    { label: "Booster 2", value: boosterTwo, set: setBoosterTwo, other: boosterOne, playerId: boosterTwoPlayerId, setPlayer: setBoosterTwoPlayerId },
  ];

  return (
    <div className="space-y-5">
      {locked && <div className="flex items-center gap-2 rounded border border-[#c39b50]/50 bg-[#4a3b23]/40 px-4 py-2.5 text-xs text-[#eed397]"><Lock className="h-4 w-4 shrink-0" /><span><strong>Mercado fechado.</strong> O organizador bloqueou as alterações ao plantel.</span></div>}

      <section aria-labelledby="draft-title" className="overflow-hidden rounded border border-[#354451] bg-[#202b35] shadow-[0_12px_32px_rgba(0,0,0,0.16)]">
        <div className="flex flex-col justify-between gap-3 border-b border-[#354451] bg-[#263540] px-4 py-3.5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#65b5e7]">01 / A tua seleção</p>
            <div className="mt-0.5 flex items-center gap-2.5"><h2 id="draft-title" className="text-xl font-extrabold tracking-tight text-white">A tua equipa<span className="text-[#65b5e7]">.</span></h2><span className="rounded border border-[#446478] bg-[#1d2b36] px-2 py-0.5 text-[10px] font-extrabold text-[#a9d5f1]">{slots.length} / 5</span></div>
            <p className="mt-0.5 text-[11px] text-[#a3b4bf]">Escolhe os teus 5 jogadores para entrares em jogo.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={locked} onClick={autoFillBalanced} className="hltv-btn-secondary flex h-9 items-center gap-1.5 border-[#46606f] px-3 disabled:opacity-40"><Sparkles className="h-3.5 w-3.5 text-[#e7bb64]" /> Sugestão automática</button>
            <button type="button" disabled={locked || slots.length === 0} onClick={clearDraft} title="Limpar seleção" aria-label="Limpar seleção" className="hltv-btn-secondary flex h-9 w-9 items-center justify-center border-[#46606f] disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" /></button>
            {user ? <button type="button" onClick={onSave} disabled={locked || saving || remaining < 0} className="hltv-btn-primary flex h-9 items-center gap-1.5 border-[#378abf] bg-[#3287bc] px-4"><Save className="h-3.5 w-3.5" /> {saving ? "A guardar..." : slots.length === 5 ? "Guardar equipa" : "Guardar rascunho"}</button> : <button type="button" onClick={() => onOpenAuth("register")} className="hltv-btn-primary flex h-9 items-center gap-1.5 border-[#378abf] bg-[#3287bc] px-4"><UserPlus className="h-3.5 w-3.5" /> Entrar para guardar</button>}
          </div>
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
          <div className="mb-2 flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8fa3b0]">O teu cinco inicial</span><span className="text-[10px] text-[#8095a3] sm:hidden">Desliza para o lado →</span></div>
          <div className="grid grid-flow-col auto-cols-[minmax(145px,1fr)] gap-2 overflow-x-auto pb-2 sm:gap-3">
            {[0, 1, 2, 3, 4].map((idx) => {
              const slot = slots[idx];
              const player = slot ? playerById.get(slot.playerId) : undefined;
              if (!player || !slot) {
                const preview = featuredPhotos[(idx - slots.length) % Math.max(featuredPhotos.length, 1)];
                return (
                  <a href="#mercado-jogadores" key={`empty-${idx}`} className="group relative flex min-h-[125px] flex-col items-center justify-center overflow-hidden rounded border border-dashed border-[#526675] bg-[#1b2731] text-center transition-colors hover:border-[#70bbe4] hover:bg-[#233541]">
                    {preview && <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50 grayscale"><PlayerPortrait player={preview} fit="cover" className="h-full w-full" /></span>}
                    <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#16222c]/95 via-[#1b2934]/45 to-[#1b2934]/15" />
                    <span className="relative z-10 mb-2 flex h-9 w-9 items-center justify-center rounded-full border border-[#577386] bg-[#223c4d]/95 text-[#a5ddfa] group-hover:bg-[#31516a]"><Plus className="h-4 w-4" /></span>
                    <strong className="relative z-10 text-[11px] font-extrabold text-[#dbe8ef]">Adicionar jogador</strong><span className="relative z-10 mt-1 text-[10px] text-[#9eb0bb]">Lugar {String(idx + 1).padStart(2, "0")} · vazio</span>
                  </a>
                );
              }
              const isCaptain = player.id === captainPlayerId;
              return (
                <article key={player.id} className={`overflow-hidden rounded border bg-[#263744] ${isCaptain ? "border-[#b4975b]" : "border-[#405463]"}`}>
                  <div className="relative h-[112px] overflow-hidden bg-gradient-to-b from-[#344e60] to-[#263744]">
                    <TeamCrest code={player.teamCode} primaryColor={player.teamColor} size="xl" className="absolute bottom-1 right-1 opacity-10" />
                    <button type="button" onClick={() => onInspectPlayer(player)} aria-label={`Ver perfil de ${player.nickname}`} className="absolute inset-0 w-full"><PlayerPortrait player={player} fit="cover" className="h-full w-full" /></button>
                    <button type="button" disabled={locked} onClick={() => setCaptainPlayerId(player.id)} title="Escolher capitão" aria-label={`Definir ${player.nickname} como capitão`} className={`absolute left-2 top-2 flex h-6 items-center gap-1 rounded px-1.5 text-[9px] font-extrabold ${isCaptain ? "bg-[#dfb758] text-[#241e12]" : "border border-[#67808e] bg-[#1a2831]/90 text-[#ced8dd] hover:text-[#f2ca75]"}`}><Crown className="h-3 w-3" /> {isCaptain ? "CAPITÃO" : "C"}</button>
                    {!locked && <button type="button" onClick={() => togglePlayer(player)} aria-label={`Remover ${player.nickname}`} title="Remover jogador" className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded bg-[#15212b]/90 text-[#d6e3eb] hover:bg-[#9e4a4c]"><X className="h-3.5 w-3.5" /></button>}
                  </div>
                  <div className="px-2.5 pb-2.5 pt-2"><button type="button" onClick={() => onInspectPlayer(player)} className="block max-w-full truncate text-left text-[12px] font-extrabold text-white hover:text-[#8cd1ff]">{getFlag(player.country)} {player.nickname}</button><div className="mt-0.5 flex items-center justify-between gap-1 text-[10px]"><span className="truncate text-[#a2b5c1]">{player.teamCode} · {formatRating(player.rating)}</span><span className="shrink-0 tabular-nums font-extrabold text-[#8ee0a8]">{formatPrice(player.price)}</span></div><select aria-label={`Função fantasy de ${player.nickname}`} value={slot.assignedRole} disabled={locked} onChange={(e) => changeRole(player.id, e.target.value)} className="hltv-input mt-2 h-7 w-full border-[#49606f] bg-[#1b2a35] py-0 text-[10px]"><option value="" disabled>Escolher função</option>{FANTASY_ROLES.map((role) => <option key={role.id} value={role.id}>{role.label}{takenRoles.has(role.id) && role.id !== slot.assignedRole ? " (trocar)" : ""}</option>)}</select></div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 pt-1">
          <label className="flex min-w-0 items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-[#94a9b5]">Nome <input aria-label="Nome da equipa fantasy" value={rosterName} onChange={(e) => setRosterName(e.target.value)} disabled={locked} maxLength={36} className="hltv-input h-8 w-40 border-[#405361] bg-[#17232d] normal-case tracking-normal text-white sm:w-52" /></label>
          {remaining < 0 ? <span className="flex items-center gap-1 text-[10px] font-bold text-[#f18a84]"><AlertTriangle className="h-3.5 w-3.5" /> Acima do orçamento</span> : slots.length === 5 ? <span className="flex items-center gap-1 text-[10px] font-bold text-[#8cdaa7]"><CheckCircle2 className="h-3.5 w-3.5" /> Equipa pronta a guardar</span> : <span className="text-[10px] text-[#8ea2af]">Máximo {tournament.maxPerTeam} por equipa · clica na coroa para escolher o capitão</span>}
        </div>

        <details className="group border-t border-[#354451] bg-[#1d2933]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-[11px] font-bold text-[#bdcbd4] hover:text-white"><span className="flex items-center gap-1.5"><Zap className="h-3.5 w-3.5 text-[#e7bb64]" /> Personalizar boosters <span className="font-normal text-[#8197a5]">(opcional)</span></span><ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" /></summary>
          <div className="grid gap-2 px-4 pb-3 md:grid-cols-2">{boosterSettings.map((b) => <div key={b.label} className="rounded border border-[#3b4d5a] bg-[#253540] p-2"><div className="mb-1.5 text-[10px] font-extrabold uppercase text-[#d7b66e]">{b.label}</div><div className="flex gap-2"><select aria-label={b.label} value={b.value} disabled={locked} onChange={(e) => b.set(e.target.value)} className="hltv-input min-w-0 flex-1"><option value="">Nenhum</option>{FANTASY_BOOSTERS.map((opt) => <option key={opt.id} value={opt.id} disabled={opt.id === b.other}>{opt.label}</option>)}</select><select aria-label={`Jogador para ${b.label}`} value={b.playerId ?? ""} disabled={locked || !b.value} onChange={(e) => b.setPlayer(e.target.value ? Number(e.target.value) : null)} className="hltv-input min-w-0 flex-1"><option value="">Jogador</option>{chosenPlayers.map((p) => <option key={p.id} value={p.id}>{p.nickname}</option>)}</select></div>{b.value && <p className="mt-1 text-[10px] text-[#99aeba]">{FANTASY_BOOSTERS.find((x) => x.id === b.value)?.description}</p>}</div>)}</div>
        </details>
      </section>

      <FantasyMarket players={players} teams={teams} selectedIds={selectedIds} teamCounts={teamCounts} maxPerTeam={tournament.maxPerTeam} remainingBudget={remaining} budgetCap={tournament.budgetCap} draftLocked={locked} onSelectPlayer={togglePlayer} onInspectPlayer={onInspectPlayer} />
    </div>
  );
}
