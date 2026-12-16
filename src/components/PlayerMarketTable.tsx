"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpDown, Check, Info, Plus, Search, X } from "lucide-react";
import {
  formatPrice,
  formatRating,
  getFlag,
  getPointsClass,
  getRatingClass,
} from "@/lib/constants";
import type { PlayerDTO, TeamDTO } from "@/lib/types";
import { TeamCrest } from "./TeamCrest";
import { PlayerPortrait } from "./PlayerPortrait";

interface PlayerMarketTableProps {
  players: PlayerDTO[];
  teams: TeamDTO[];
  selectedIds?: Set<number>;
  teamCounts?: Map<number, number>;
  maxPerTeam?: number;
  remainingBudget?: number;
  draftLocked?: boolean;
  onSelectPlayer?: (player: PlayerDTO) => void;
  onInspectPlayer: (player: PlayerDTO) => void;
  compact?: boolean;
}

type SortKey = "price" | "rating" | "adr" | "kast" | "value" | "points" | "pickPct";

export function PlayerMarketTable({
  players,
  teams,
  selectedIds,
  teamCounts,
  maxPerTeam = 2,
  remainingBudget,
  draftLocked = false,
  onSelectPlayer,
  onInspectPlayer,
}: PlayerMarketTableProps) {
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState<string>("ALL");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("price");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players
      .filter((p) => {
        if (q) {
          const hit =
            p.nickname.toLowerCase().includes(q) ||
            p.teamName.toLowerCase().includes(q) ||
            p.teamCode.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (teamFilter !== "ALL" && String(p.teamId) !== teamFilter) return false;
        if (groupFilter !== "ALL" && p.groupName !== groupFilter) return false;
        if (roleFilter !== "ALL" && p.primaryRole !== roleFilter) return false;
        if (
          affordableOnly &&
          remainingBudget !== undefined &&
          !selectedIds?.has(p.id) &&
          p.price > remainingBudget
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const getVal = (p: PlayerDTO) => {
          switch (sortKey) {
            case "price":
              return p.price;
            case "rating":
              return p.rating;
            case "adr":
              return p.adr;
            case "kast":
              return p.kast;
            case "value":
              return p.priceBreakdown?.valueIndex ?? 100;
            case "points":
              return p.fantasyPointsTotal;
            case "pickPct":
              return p.pickPct;
          }
        };
        const diff = getVal(a) - getVal(b);
        return sortDir === "desc" ? -diff : diff;
      });
  }, [
    players,
    search,
    teamFilter,
    groupFilter,
    roleFilter,
    affordableOnly,
    remainingBudget,
    selectedIds,
    sortKey,
    sortDir,
  ]);

  const sortBtn = (label: string, key: SortKey, align: "left" | "right" = "right") => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      className={`inline-flex items-center gap-0.5 whitespace-nowrap font-bold uppercase tracking-wider hover:text-white ${
        sortKey === key ? "text-[#4b8bc7]" : "text-[#929a9e]"
      } ${align === "right" ? "ml-auto justify-end" : ""}`}
    >
      {label}
      <ArrowUpDown className="h-2.5 w-2.5" />
    </button>
  );

  const sortedTeams = useMemo(
    () => [...teams].sort((a, b) => a.name.localeCompare(b.name)),
    [teams]
  );

  return (
    <div className="hltv-box overflow-hidden">
      <div className="hltv-box-header flex flex-wrap items-center justify-between gap-2">
        <span>Mercado de Jogadores ({filtered.length}/{players.length})</span>
        <span className="text-[10px] font-normal normal-case tracking-normal text-[#929a9e]">
          Clique num jogador para ver a decomposição do preço
        </span>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#161a1f] bg-[#202933] p-2.5">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#929a9e]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Procurar jogador ou equipa..."
            className="hltv-input w-full pl-8 pr-7"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#929a9e] hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="hltv-input"
        >
          <option value="ALL">Todas as Equipas (13)</option>
          {sortedTeams.map((t) => (
            <option key={t.id} value={String(t.id)}>
              {t.name} ({t.code})
            </option>
          ))}
        </select>

        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="hltv-input"
        >
          <option value="ALL">Todas as Fases</option>
          <option value="Playoffs">High Seed (Playoffs)</option>
          <option value="Group A">Grupo A</option>
          <option value="Group B">Grupo B</option>
        </select>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="hltv-input"
        >
          <option value="ALL">Todas as Funções</option>
          <option value="AWPer">AWPer</option>
          <option value="Entry">Entry</option>
          <option value="Rifler">Rifler</option>
          <option value="Lurker">Lurker</option>
          <option value="Support">Support</option>
          <option value="IGL">IGL</option>
        </select>

        {remainingBudget !== undefined && (
          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#3a4654] bg-[#1a222b] px-2.5 py-1.5 text-[11px] text-[#d5d9dc]">
            <input
              type="checkbox"
              checked={affordableOnly}
              onChange={(e) => setAffordableOnly(e.target.checked)}
              className="accent-[#2d6da3]"
            />
            Apenas acessíveis
          </label>
        )}
      </div>

      {/* Table */}
      <div className="max-h-[540px] overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-[#161a1f] bg-[#1a222b] text-[10px]">
            <tr>
              <th className="px-3 py-2 font-bold uppercase text-[#929a9e]">
                Jogador
              </th>
              <th className="px-2 py-2 font-bold uppercase text-[#929a9e]">
                Equipa
              </th>
              <th className="hidden px-2 py-2 font-bold uppercase text-[#929a9e] sm:table-cell">
                Função
              </th>
              <th className="px-2 py-2 text-right">{sortBtn("Rating", "rating")}</th>
              <th className="hidden px-2 py-2 text-right md:table-cell">
                {sortBtn("ADR", "adr")}
              </th>
              <th className="hidden px-2 py-2 text-right lg:table-cell">
                {sortBtn("KAST", "kast")}
              </th>
              <th className="hidden px-2 py-2 text-right sm:table-cell">
                {sortBtn("Valor", "value")}
              </th>
              <th className="px-2 py-2 text-right">{sortBtn("Pts", "points")}</th>
              <th className="hidden px-2 py-2 text-right md:table-cell">
                {sortBtn("Pick%", "pickPct")}
              </th>
              <th className="px-2 py-2 text-right">{sortBtn("Preço", "price")}</th>
              {onSelectPlayer && (
                <th className="px-3 py-2 text-right font-bold uppercase text-[#929a9e]">
                  Ação
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#161a1f]">
            {filtered.map((p) => {
              const isSelected = selectedIds?.has(p.id) ?? false;
              const rosterFull = (selectedIds?.size ?? 0) >= 5 && !isSelected;
              const teamFull =
                !isSelected && (teamCounts?.get(p.teamId) ?? 0) >= maxPerTeam;
              const overBudget =
                !isSelected &&
                remainingBudget !== undefined &&
                p.price > remainingBudget;
              const disabled =
                draftLocked || (!isSelected && (rosterFull || teamFull));
              const valIdx = p.priceBreakdown?.valueIndex ?? 100;

              return (
                <tr
                  key={p.id}
                  className={`transition-colors ${
                    isSelected
                      ? "bg-[#2d6da3]/20 hover:bg-[#2d6da3]/30"
                      : "bg-[#242e38] hover:bg-[#33404e]"
                  }`}
                >
                  <td className="px-3 py-1.5">
                    <button
                      type="button"
                      onClick={() => onInspectPlayer(p)}
                      className="flex items-center gap-1.5 text-left hover:text-[#4b8bc7]"
                    >
                      <span className="h-8 w-8 shrink-0 overflow-hidden rounded bg-[#394b58]"><PlayerPortrait player={p} className="h-full w-full" /></span>
                      <span>{getFlag(p.country)}</span>
                      <span className="font-bold text-white">{p.nickname}</span>
                      <Info className="h-3 w-3 text-[#929a9e]" />
                    </button>
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="flex items-center gap-1.5">
                      <TeamCrest
                        code={p.teamCode}
                        primaryColor={p.teamColor}
                        secondaryColor={p.teamSecondaryColor}
                        size="xs"
                      />
                      <span className="whitespace-nowrap text-[11px] text-[#d5d9dc]">
                        {p.teamCode}
                      </span>
                      <span className="hidden text-[10px] text-[#929a9e] xl:inline">
                        {p.hltvRank ? `#${p.hltvRank}` : "UR"}
                      </span>
                    </div>
                  </td>
                  <td className="hidden px-2 py-1.5 sm:table-cell">
                    <span className="rounded-[2px] border border-[#3a4654] bg-[#1a222b] px-1.5 py-0.5 text-[10px] font-semibold text-[#929a9e]">
                      {p.primaryRole}
                    </span>
                  </td>
                  <td
                    className={`px-2 py-1.5 text-right tabular-nums ${getRatingClass(
                      p.rating
                    )}`}
                  >
                    {formatRating(p.rating)}
                  </td>
                  <td className="hidden px-2 py-1.5 text-right tabular-nums text-[#d5d9dc] md:table-cell">
                    {p.adr.toFixed(1)}
                  </td>
                  <td className="hidden px-2 py-1.5 text-right tabular-nums text-[#929a9e] lg:table-cell">
                    {p.kast.toFixed(1)}%
                  </td>
                  <td className="hidden px-2 py-1.5 text-right tabular-nums sm:table-cell">
                    <span
                      className={`text-[11px] font-bold ${
                        valIdx >= 106
                          ? "text-[#4caf50]"
                          : valIdx <= 94
                          ? "text-[#e09390]"
                          : "text-[#929a9e]"
                      }`}
                    >
                      {valIdx}
                    </span>
                  </td>
                  <td
                    className={`px-2 py-1.5 text-right tabular-nums font-bold ${getPointsClass(
                      p.fantasyPointsTotal
                    )}`}
                  >
                    {p.fantasyPointsTotal > 0 ? "+" : ""}
                    {p.fantasyPointsTotal}
                  </td>
                  <td className="hidden px-2 py-1.5 text-right tabular-nums text-[#929a9e] md:table-cell">
                    {p.pickPct.toFixed(0)}%
                  </td>
                  <td
                    className={`px-2 py-1.5 text-right tabular-nums font-extrabold ${
                      overBudget ? "text-[#d9534f]" : "text-white"
                    }`}
                  >
                    {formatPrice(p.price)}
                  </td>
                  {onSelectPlayer && (
                    <td className="px-3 py-1.5 text-right">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onSelectPlayer(p)}
                        title={
                          draftLocked
                            ? "Draft trancado"
                            : teamFull
                            ? `Máx. ${maxPerTeam} jogadores de ${p.teamName}`
                            : rosterFull
                            ? "Remova um jogador primeiro"
                            : isSelected
                            ? "Remover da equipa"
                            : "Adicionar à equipa"
                        }
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-[2px] px-2 py-1 text-[10px] font-bold uppercase ${
                          isSelected
                            ? "border border-[#4caf50] bg-[#4caf50]/20 text-[#9ce09f] hover:bg-[#d9534f]/25 hover:border-[#d9534f] hover:text-[#f2a29f]"
                            : overBudget
                            ? "border border-[#d9534f]/50 bg-[#361c1b] text-[#e09390] hover:bg-[#492524]"
                            : "hltv-btn-primary"
                        } disabled:cursor-not-allowed disabled:opacity-40`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="h-3 w-3" /> Escolhido
                          </>
                        ) : teamFull ? (
                          "Máx 2/eq"
                        ) : (
                          <>
                            <Plus className="h-3 w-3" /> Add
                          </>
                        )}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={onSelectPlayer ? 11 : 10}
                  className="py-8 text-center text-xs text-[#929a9e]"
                >
                  Nenhum jogador corresponde aos filtros selecionados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
