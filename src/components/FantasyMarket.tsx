"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, CircleDollarSign, Info, Plus, Search, Users, X } from "lucide-react";
import { formatPrice, formatRating, getFlag, getPlayerTier, TIER_META } from "@/lib/constants";
import { getPlayerPhoto } from "@/lib/player-images";
import type { PlayerDTO, TeamDTO } from "@/lib/types";
import { PlayerPortrait } from "./PlayerPortrait";
import { TeamCrest } from "./TeamCrest";

interface FantasyMarketProps {
  players: PlayerDTO[];
  teams: TeamDTO[];
  selectedIds: Set<number>;
  teamCounts: Map<number, number>;
  maxPerTeam: number;
  remainingBudget: number;
  budgetCap: number;
  draftLocked: boolean;
  onSelectPlayer: (player: PlayerDTO) => void;
  onInspectPlayer: (player: PlayerDTO) => void;
}

const TEAM_ORDER = ["SAW", "M80", "WBT", "RBLS", "FAM", "BIGA", "LC", "AST", "ZTX", "ABT", "SF", "RVX", "NXT"];

export function FantasyMarket({
  players, teams, selectedIds, teamCounts, maxPerTeam, remainingBudget,
  budgetCap, draftLocked, onSelectPlayer, onInspectPlayer,
}: FantasyMarketProps) {
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [sort, setSort] = useState("price-desc");
  const [affordable, setAffordable] = useState(false);

  const groups = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("pt-PT");
    return [...teams]
      .sort((a, b) => {
        const ai = TEAM_ORDER.indexOf(a.code);
        const bi = TEAM_ORDER.indexOf(b.code);
        return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || a.name.localeCompare(b.name);
      })
      .filter((team) => teamFilter === "all" || String(team.id) === teamFilter)
      .map((team) => {
        const teamMatches = !q || team.name.toLocaleLowerCase("pt-PT").includes(q) || team.code.toLowerCase().includes(q);
        const list = players.filter((player) => {
          if (player.teamId !== team.id) return false;
          if (!teamMatches && !player.nickname.toLocaleLowerCase("pt-PT").includes(q) && !(player.fullName ?? "").toLocaleLowerCase("pt-PT").includes(q)) return false;
          if (roleFilter !== "all" && player.primaryRole !== roleFilter) return false;
          if (affordable && !selectedIds.has(player.id) && player.price > remainingBudget) return false;
          return true;
        }).sort((a, b) => {
          if (sort === "price-asc") return a.price - b.price || a.nickname.localeCompare(b.nickname);
          if (sort === "rating") return b.rating - a.rating || b.price - a.price;
          return b.price - a.price || a.nickname.localeCompare(b.nickname);
        });
        return { team, players: list };
      })
      .filter((group) => group.players.length > 0);
  }, [players, teams, search, teamFilter, roleFilter, sort, affordable, remainingBudget, selectedIds]);

  const resultCount = groups.reduce((sum, group) => sum + group.players.length, 0);

  return (
    <section id="mercado-jogadores" className="scroll-mt-20 space-y-3" aria-labelledby="market-title">
      <div className="flex flex-col gap-3 border-b border-[#34414e] pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#5faee4]">02 / Mercado de jogadores</p>
          <h2 id="market-title" className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">Encontra os teus jogadores<span className="text-[#60b6ed]">.</span></h2>
          <p className="mt-1 text-[12px] text-[#9baab7]">Escolhe 5 jogadores. Podes selecionar até {maxPerTeam} da mesma equipa.</p>
        </div>
        <div className="flex items-center gap-2 self-start rounded border border-[#344c5d] bg-[#202e39] px-3 py-2 sm:self-auto" aria-live="polite">
          <CircleDollarSign className="h-4 w-4 text-[#7fda9c]" />
          <div>
            <span className="block text-[9px] font-bold uppercase tracking-wider text-[#90a4b2]">Budget restante</span>
            <strong className={`block tabular-nums text-sm leading-tight ${remainingBudget < 0 ? "text-[#f18a84]" : "text-[#8ce3a8]"}`}>{formatPrice(remainingBudget)}</strong>
          </div>
          <span className="ml-2 border-l border-[#40515d] pl-3 text-[11px] font-bold text-[#c8d4dc]">{selectedIds.size}/5</span>
        </div>
      </div>

      <div className="rounded border border-[#35434f] bg-[#222d38] p-3 shadow-[0_8px_20px_rgba(0,0,0,0.08)]">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[180px] flex-[2]">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8195a5]" />
            <input aria-label="Pesquisar jogador ou equipa" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar jogador ou equipa..." className="hltv-input h-10 w-full border-[#40515e] bg-[#17212b] pl-9! pr-8! text-[12px]" />
            {search && <button type="button" aria-label="Limpar pesquisa" onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#93a5b2] hover:text-white"><X className="h-4 w-4" /></button>}
          </div>
          <div className="relative min-w-[140px] flex-1">
            <select aria-label="Filtrar por equipa" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="hltv-input h-10 w-full appearance-none border-[#40515e] bg-[#17212b] pr-8">
              <option value="all">Todas as equipas</option>
              {[...teams].sort((a,b) => a.name.localeCompare(b.name)).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91a1ad]" />
          </div>
          <div className="relative min-w-[130px] flex-1">
            <select aria-label="Filtrar por função" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="hltv-input h-10 w-full appearance-none border-[#40515e] bg-[#17212b] pr-8">
              <option value="all">Todas as funções</option>
              {["AWPer", "Entry", "Rifler", "Lurker", "Support", "IGL"].map((role) => <option key={role} value={role}>{role}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91a1ad]" />
          </div>
          <div className="relative min-w-[135px] flex-1">
            <select aria-label="Ordenar jogadores" value={sort} onChange={(e) => setSort(e.target.value)} className="hltv-input h-10 w-full appearance-none border-[#40515e] bg-[#17212b] pr-8">
              <option value="price-desc">Preço: maior</option>
              <option value="price-asc">Preço: menor</option>
              <option value="rating">Rating: maior</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#91a1ad]" />
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#95a6b2]">
          <span>{resultCount} {resultCount === 1 ? "jogador" : "jogadores"} em {groups.length} {groups.length === 1 ? "equipa" : "equipas"} <span className="text-[#8fa6b5]">· clica no jogador para adicionar ou remover</span></span>
          <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-[#b4c3cd]"><input type="checkbox" checked={affordable} onChange={(e) => setAffordable(e.target.checked)} className="accent-[#5bbce7]" /> Apenas dentro do budget</label>
        </div>
      </div>

      <div className="sticky top-12 z-20 flex flex-wrap items-center justify-between gap-2 rounded border border-[#40515d] bg-[#1b2a35]/95 px-3 py-2 shadow-lg backdrop-blur-sm" aria-live="polite">
        <div className="flex items-center gap-2 text-[11px] text-[#aec0ca]"><Users className="h-4 w-4 text-[#78b7df]" /><strong className="text-white">A tua equipa</strong><span>{selectedIds.size}/5 jogadores</span></div>
        <div className="flex items-center gap-3"><span className="text-[10px] font-semibold text-[#9aafba]">Budget <strong className="ml-1 tabular-nums text-[12px] text-[#90e2ab]">{formatPrice(remainingBudget)}</strong></span><a href="#draft-title" className="text-[10px] font-bold text-[#86c9f2] hover:text-white">Ver equipa ↑</a></div>
      </div>
      <div className="space-y-3">
        {groups.map(({ team, players: teamPlayers }) => (
          <section key={team.id} className="overflow-hidden rounded border border-[#34424f] bg-[#202a35] shadow-[0_8px_25px_rgba(0,0,0,0.12)]" aria-labelledby={`market-team-${team.id}`}>
            <div className="flex items-center justify-between gap-3 border-b border-[#354553] bg-[#273541] px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded border border-[#3b4b58] bg-[#19232d] p-1.5"><TeamCrest code={team.code} primaryColor={team.primaryColor} secondaryColor={team.secondaryColor} size="md" /></div>
                <div>
                  <div className="flex items-center gap-2"><h3 id={`market-team-${team.id}`} className="text-[15px] font-extrabold leading-tight text-white">{team.name}</h3><span className="text-[13px]" aria-label={team.country}>{getFlag(team.country)}</span></div>
                  <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#91a4b2]">{team.groupName === "Playoffs" ? "Playoffs · Seed direto" : team.groupName.replace("Group", "Grupo")} <span className="px-1 text-[#627989]">/</span> {team.hltvRank ? `HLTV #${team.hltvRank}` : "Sem ranking"}</p>
                </div>
              </div>
              <span className="flex shrink-0 items-center gap-1.5 rounded border border-[#405361] bg-[#1c2934] px-2.5 py-1.5 text-[10px] font-bold text-[#aabdc9]"><Users className="h-3.5 w-3.5" /> {teamCounts.get(team.id) ?? 0}/{maxPerTeam} <span className="hidden sm:inline">selecionados</span></span>
            </div>

            <div className="grid grid-cols-[repeat(5,minmax(150px,1fr))] gap-2.5 overflow-x-auto p-3 sm:gap-3">
              {teamPlayers.map((player) => {
                const selected = selectedIds.has(player.id);
                const teamFull = (teamCounts.get(player.teamId) ?? 0) >= maxPerTeam;
                const full = selectedIds.size >= 5;
                const tooExpensive = player.price > remainingBudget;
                const unavailable = !player.active || player.isTba;
                const disabled = draftLocked || (!selected && (teamFull || full || tooExpensive || unavailable));
                const reason = draftLocked ? "Mercado fechado" : unavailable ? "Por confirmar" : full ? "Equipa completa" : teamFull ? "Limite da equipa" : tooExpensive ? "Sem budget" : "Adicionar";
                const tier = getPlayerTier(player.price);
                const tm = TIER_META[tier];
                return (
                  <article key={player.id} className={`relative min-w-0 overflow-hidden rounded border transition-colors ${selected ? "border-[#70c89b] bg-[#213a37]" : `${tm.ring} ${tm.glow} bg-[#263441] hover:brightness-110`}`}>
                    <div className="relative">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelectPlayer(player)}
                      title={selected ? `Remover ${player.nickname} da equipa` : reason}
                      aria-label={selected ? `Remover ${player.nickname} da equipa` : `Adicionar ${player.nickname} à equipa`}
                      className={`group relative block h-[150px] w-full overflow-hidden bg-gradient-to-b from-[#344b5a] via-[#2a3d4a] to-[#202f3b] text-left transition-opacity ${disabled ? "cursor-not-allowed opacity-75" : "cursor-pointer"}`}
                    >
                      <span className="absolute left-2 top-2 z-10 rounded bg-[#14212c]/75 px-1.5 py-0.5 text-[10px] font-bold text-[#d8e4eb]">{getFlag(player.country)} {player.primaryRole}</span>
                      <span className={`absolute right-2 top-2 z-10 rounded border px-1.5 py-0.5 text-[8px] font-extrabold tracking-wider ${tm.badge}`}>{tm.short}</span>
                      <TeamCrest code={team.code} primaryColor={team.primaryColor} size="xl" className="absolute bottom-3 right-2 opacity-[0.08]" />
                      <PlayerPortrait player={player} fit="cover" className="absolute inset-x-0 bottom-0 h-full w-full transition-transform duration-300 group-hover:scale-105" />
                      {!getPlayerPhoto(player) && <span className="absolute bottom-2 left-9 text-[9px] font-semibold text-[#a3b3be]">Foto indisponível</span>}
                      {selected && <span className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#55bd83] text-[#10241b]"><Check className="h-4 w-4" strokeWidth={3} /></span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(player)}
                      aria-label={`Ver perfil de ${player.nickname}`}
                      title="Ver perfil"
                      className="absolute bottom-2 left-2 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-[#567080] bg-[#14212c]/85 text-[#b9d0dd] transition-colors hover:border-[#7fc7ef] hover:text-white"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                    </div>
                    <div className="border-t border-[#445560] px-2.5 pb-2.5 pt-2">
                      <button type="button" disabled={disabled} onClick={() => onSelectPlayer(player)} title={selected ? `Remover ${player.nickname} da equipa` : reason} className="block max-w-full truncate text-left text-[13px] font-extrabold text-white hover:text-[#8cd1ff] disabled:cursor-not-allowed">{player.nickname}</button>
                      <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[#9badb9]"><span className="truncate">{player.primaryRole}</span><span className="shrink-0 tabular-nums">RTG {formatRating(player.rating)}</span></div>
                      <div className="mt-2.5 flex items-end justify-between gap-1 border-t border-[#40515c] pt-2"><div><span className="block text-[9px] font-bold uppercase tracking-wider text-[#9aaeb9]">Preço</span><span className={`block tabular-nums text-[15px] font-extrabold leading-5 ${tm.text}`}>{formatPrice(player.price)}</span></div><span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${tier === 'gold' ? 'bg-[#6b5212]/40 text-[#f0d77a]' : tier === 'silver' ? 'bg-[#60717f]/35 text-[#d7e1e8]' : 'bg-[#6a4a35]/35 text-[#e3b38f]'}`}>{tm.label}</span></div>
                      <button type="button" disabled={disabled} title={selected ? `Remover ${player.nickname} da equipa` : reason} aria-label={selected ? `Remover ${player.nickname}` : `Adicionar ${player.nickname}`} onClick={() => onSelectPlayer(player)} className={`mt-2 flex h-8 w-full items-center justify-center gap-1 rounded border text-[11px] font-extrabold transition-colors ${selected ? "border-[#58ab80] bg-[#315e4d] text-[#c2f3d5] hover:border-[#d77676] hover:bg-[#613c3f] hover:text-white" : disabled ? "cursor-not-allowed border-[#3a4a55] bg-[#27343e] text-[#788c99]" : "border-[#347bac] bg-[#2f79ad] text-white hover:bg-[#3996ce]"}`}>
                        {selected ? <><Check className="h-3.5 w-3.5" /> Escolhido</> : disabled ? reason : <><Plus className="h-3.5 w-3.5" strokeWidth={3} /> Adicionar</>}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
        {groups.length === 0 && <div className="rounded border border-dashed border-[#405260] bg-[#202a35] px-6 py-12 text-center"><Search className="mx-auto mb-3 h-6 w-6 text-[#71899a]" /><p className="font-bold text-white">Nenhum jogador encontrado</p><p className="mt-1 text-xs text-[#9badb9]">Tenta outro nome ou altera os filtros.</p><button type="button" onClick={() => { setSearch(""); setTeamFilter("all"); setRoleFilter("all"); setAffordable(false); }} className="mt-3 text-xs font-bold text-[#78c6fa] hover:underline">Limpar filtros</button></div>}
      </div>
      <div className="flex flex-col gap-1 border-t border-[#34414e] pt-3 text-xs leading-relaxed text-[#8fa1ae] sm:flex-row sm:justify-between">
        <p>Preços definidos para o evento; estatísticas e classificações atualizadas pela organização.</p>
        <p>Fotos de referência: <a href="https://csdailygame.com/" target="_blank" rel="noreferrer" className="text-[#8cbddd] hover:underline">CS Daily Game</a>. Algumas fotografias podem mostrar equipamentos anteriores.</p>
      </div>
      <span className="sr-only">Orçamento inicial: {formatPrice(budgetCap)}</span>
    </section>
  );
}
