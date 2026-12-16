"use client";

import React from "react";
import { Crown, Medal, Skull, Trophy } from "lucide-react";
import { formatPriceShort, getFlag, getPointsClass } from "@/lib/constants";
import type { LeaderboardEntryDTO } from "@/lib/types";

interface LeaderboardTableProps {
  entries: LeaderboardEntryDTO[];
  currentUserId?: number | null;
  onInspectRoster: (rosterId: number) => void;
  title?: string;
}

function prizeForRank(rank: number, total: number) {
  if (rank === 1) return { label: "1º Lugar", note: "Campeão Fantasy", icon: Trophy, className: "text-[#f0d77a] bg-[#5a4714]/40 border-[#8a6d1f]" };
  if (rank === 2) return { label: "2º Lugar", note: "Pódio", icon: Medal, className: "text-[#d7e1e8] bg-[#556575]/40 border-[#7f95a8]" };
  if (rank === 3) return { label: "3º Lugar", note: "Pódio", icon: Medal, className: "text-[#e3b38f] bg-[#6a4a35]/35 border-[#a06a4b]" };
  if (total >= 4 && rank === total) return { label: "Último Lugar", note: "Prémio de consolação", icon: Skull, className: "text-[#f2a29f] bg-[#5a2b2b]/35 border-[#8a4a4a]" };
  return null;
}

export function LeaderboardTable({
  entries,
  currentUserId,
  onInspectRoster,
  title = "Classificação Global Fantasy",
}: LeaderboardTableProps) {
  const total = entries.length;
  const top = entries[0];
  const second = entries[1];
  const third = entries[2];
  const last = total >= 4 ? entries[total - 1] : null;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { place: "1º Lugar", who: top, color: "border-[#8a6d1f] bg-[#3f3314]/50", accent: "text-[#f0d77a]", reward: "Vence a liga" },
          { place: "2º Lugar", who: second, color: "border-[#7f95a8] bg-[#303b45]/60", accent: "text-[#d7e1e8]", reward: "Pódio" },
          { place: "3º Lugar", who: third, color: "border-[#a06a4b] bg-[#3d2a20]/60", accent: "text-[#e3b38f]", reward: "Pódio" },
          { place: "Último Lugar", who: last, color: "border-[#8a4a4a] bg-[#3a2222]/60", accent: "text-[#f2a29f]", reward: "Prémio de consolação" },
        ].map((card) => (
          <div key={card.place} className={`rounded border px-3 py-2.5 ${card.color}`}>
            <div className={`text-[10px] font-extrabold uppercase tracking-wider ${card.accent}`}>{card.place}</div>
            <div className="mt-1 truncate text-sm font-bold text-white">{card.who ? card.who.rosterName : "—"}</div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[#b7c5cf]">
              <span className="truncate">{card.who ? `@${card.who.username}` : "À espera de equipas"}</span>
              <span className={`tabular-nums font-bold ${card.accent}`}>{card.who ? `${card.who.totalPoints > 0 ? "+" : ""}${card.who.totalPoints} pts` : card.reward}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="hltv-box overflow-hidden">
        <div className="hltv-box-header flex items-center justify-between">
          <span>
            {title} ({entries.length})
          </span>
          <span className="text-[10px] font-normal normal-case tracking-normal text-[#929a9e]">
            1º, 2º, 3º e último lugar recebem destaque na classificação
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-[#161a1f] bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
              <tr>
                <th className="w-12 px-3 py-2 text-center">#</th>
                <th className="px-2 py-2">Manager / Equipa</th>
                <th className="hidden px-2 py-2 md:table-cell">Lineup (5)</th>
                <th className="hidden px-2 py-2 text-right sm:table-cell">Custo</th>
                <th className="hidden px-2 py-2 text-right sm:table-cell">Últ.</th>
                <th className="px-3 py-2 text-right">Pontos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#161a1f]">
              {entries.map((entry) => {
                const isMe = currentUserId === entry.userId;
                const prize = prizeForRank(entry.rank, total);
                const PrizeIcon = prize?.icon;
                const rankColor =
                  entry.rank === 1
                    ? "text-[#f0d77a]"
                    : entry.rank === 2
                    ? "text-[#d7e1e8]"
                    : entry.rank === 3
                    ? "text-[#e3b38f]"
                    : total >= 4 && entry.rank === total
                    ? "text-[#f2a29f]"
                    : "text-[#929a9e]";

                return (
                  <tr
                    key={entry.rosterId}
                    onClick={() => onInspectRoster(entry.rosterId)}
                    className={`cursor-pointer transition-colors ${
                      isMe
                        ? "bg-[#2d6da3]/25 hover:bg-[#2d6da3]/35"
                        : prize
                        ? "bg-[#28343f] hover:bg-[#334452]"
                        : "bg-[#242e38] hover:bg-[#33404e]"
                    }`}
                  >
                    <td className={`px-3 py-2 text-center tabular-nums font-extrabold ${rankColor}`}>
                      <div className="flex flex-col items-center leading-none">
                        <span>{entry.rank}</span>
                        {entry.rank <= 3 && <span className="mt-1 text-[8px] uppercase tracking-wider opacity-80">Top</span>}
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{getFlag(entry.country)}</span>
                        <span className="font-bold text-white">{entry.rosterName}</span>
                        {isMe && (
                          <span className="rounded-[2px] bg-[#2d6da3] px-1 py-0.5 text-[9px] font-bold uppercase text-white">
                            TU
                          </span>
                        )}
                        {!entry.isComplete && (
                          <span className="rounded-[2px] bg-[#e5a93c]/20 px-1 py-0.5 text-[9px] font-bold text-[#e5a93c]">
                            {entry.players.length}/5
                          </span>
                        )}
                        {prize && PrizeIcon && (
                          <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${prize.className}`}>
                            <PrizeIcon className="h-3 w-3" /> {prize.label}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#929a9e]">
                        <span>{entry.username}</span>
                        {prize && <span className="text-[#b7c5cf]">· {prize.note}</span>}
                      </div>
                    </td>
                    <td className="hidden px-2 py-2 md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {entry.players.map((pl) => {
                          const isCap = entry.captainPlayerId === pl.playerId;
                          return (
                            <span
                              key={pl.playerId}
                              className={`inline-flex items-center gap-0.5 rounded-[2px] border px-1.5 py-0.5 text-[10px] ${
                                isCap
                                  ? "border-[#e5a93c]/70 bg-[#e5a93c]/15 font-bold text-[#f5d08a]"
                                  : "border-[#3a4654] bg-[#1a222b] text-[#d5d9dc]"
                              }`}
                            >
                              {isCap && <Crown className="h-2.5 w-2.5" />}
                              {pl.nickname}
                              <span className="text-[9px] text-[#929a9e]">
                                {pl.teamCode}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="hidden px-2 py-2 text-right tabular-nums text-[#929a9e] sm:table-cell">
                      {formatPriceShort(entry.totalSpent)}
                    </td>
                    <td
                      className={`hidden px-2 py-2 text-right tabular-nums text-[11px] font-semibold sm:table-cell ${getPointsClass(
                        entry.lastDelta
                      )}`}
                    >
                      {entry.lastDelta > 0 ? `+${entry.lastDelta}` : entry.lastDelta}
                    </td>
                    <td className={`px-3 py-2 text-right tabular-nums text-sm font-extrabold ${getPointsClass(entry.totalPoints)}`}>
                      {entry.totalPoints > 0 ? "+" : ""}
                      {entry.totalPoints}
                    </td>
                  </tr>
                );
              })}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[#929a9e]">
                    Ainda não existem equipas registadas nesta classificação.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
