"use client";

import React, { useEffect, useState } from "react";
import { Crown, X, Zap } from "lucide-react";
import {
  FANTASY_BOOSTERS,
  formatPrice,
  formatRating,
  getFlag,
  getPointsClass,
  getRatingClass,
} from "@/lib/constants";
import type { RosterDetailDTO } from "@/lib/types";
import { TeamCrest } from "./TeamCrest";

interface RosterInspectModalProps {
  rosterId: number | null;
  onClose: () => void;
}

export function RosterInspectModal({
  rosterId,
  onClose,
}: RosterInspectModalProps) {
  const [roster, setRoster] = useState<RosterDetailDTO | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!rosterId) {
      setRoster(null);
      return;
    }
    setLoading(true);
    fetch(`/api/rosters/${rosterId}`)
      .then((r) => r.json())
      .then((d) => setRoster(d.roster ?? null))
      .catch(() => setRoster(null))
      .finally(() => setLoading(false));
  }, [rosterId]);

  if (!rosterId) return null;

  const boosterLabel = (id: string | null) =>
    FANTASY_BOOSTERS.find((b) => b.id === id)?.label ?? id;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="hltv-box max-h-[90vh] w-full max-w-3xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hltv-box-header flex items-center justify-between">
          <span>Inspeção de Equipa Fantasy</span>
          <button
            type="button"
            onClick={onClose}
            className="text-[#929a9e] hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading || !roster ? (
          <div className="p-8 text-center text-xs text-[#929a9e]">
            {loading ? "A carregar equipa..." : "Equipa não encontrada."}
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#161a1f] bg-[#202933] p-4">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  {roster.name}
                </h3>
                <p className="text-xs text-[#929a9e]">
                  Manager: {getFlag(roster.country)}{" "}
                  <span className="font-bold text-[#d5d9dc]">
                    {roster.username}
                  </span>{" "}
                  · Orçamento gasto:{" "}
                  <span className="tabular-nums font-bold text-[#d5d9dc]">
                    {formatPrice(roster.totalSpent)}
                  </span>
                </p>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-[#929a9e]">
                  Pontuação Total
                </div>
                <div
                  className={`tabular-nums text-2xl font-extrabold ${getPointsClass(
                    roster.totalPoints
                  )}`}
                >
                  {roster.totalPoints > 0 ? "+" : ""}
                  {roster.totalPoints} pts
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#161a1f]">
              {roster.slots.map((slot) => {
                const boosters: string[] = [];
                if (roster.boosterOnePlayerId === slot.playerId && roster.boosterOne) {
                  boosters.push(boosterLabel(roster.boosterOne) ?? "");
                }
                if (roster.boosterTwoPlayerId === slot.playerId && roster.boosterTwo) {
                  boosters.push(boosterLabel(roster.boosterTwo) ?? "");
                }
                return (
                  <div key={slot.playerId} className="bg-[#242e38] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <TeamCrest
                          code={slot.teamCode}
                          primaryColor={slot.teamColor}
                          size="sm"
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span>{getFlag(slot.country)}</span>
                            <span className="font-bold text-white">
                              {slot.nickname}
                            </span>
                            <span className="text-[11px] text-[#929a9e]">
                              ({slot.teamName})
                            </span>
                            {slot.isCaptain && (
                              <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-[#e5a93c]/20 px-1.5 py-0.5 text-[10px] font-extrabold text-[#e5a93c]">
                                <Crown className="h-3 w-3" /> CAP +25%
                              </span>
                            )}
                            {boosters.map((b) => (
                              <span
                                key={b}
                                className="inline-flex items-center gap-0.5 rounded-[2px] bg-[#4b8bc7]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#4b8bc7]"
                              >
                                <Zap className="h-2.5 w-2.5" /> {b}
                              </span>
                            ))}
                          </div>
                          <div className="text-[11px] text-[#929a9e]">
                            Role atribuída:{" "}
                            <span className="font-semibold text-[#d5d9dc]">
                              {slot.assignedRole}
                            </span>{" "}
                            · Custo:{" "}
                            <span className="tabular-nums">
                              {formatPrice(slot.purchasePrice)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div
                        className={`tabular-nums text-base font-extrabold ${getPointsClass(
                          slot.pointsEarned
                        )}`}
                      >
                        {slot.pointsEarned > 0 ? "+" : ""}
                        {slot.pointsEarned} pts
                      </div>
                    </div>

                    {slot.matchLogs.length > 0 && (
                      <div className="mt-2 space-y-1 pl-8">
                        {slot.matchLogs.map((log) => (
                          <div
                            key={log.matchId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#161a1f] bg-[#1e2630] px-2.5 py-1 text-[11px]"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#d5d9dc]">
                                vs {log.opponentCode}
                              </span>
                              <span className="text-[#929a9e]">
                                {log.mapName ?? log.stage}
                              </span>
                              <span
                                className={`tabular-nums font-bold ${
                                  log.won ? "text-[#4caf50]" : "text-[#d9534f]"
                                }`}
                              >
                                {log.scoreText}
                              </span>
                              <span className="tabular-nums text-[#929a9e]">
                                {log.kills}-{log.deaths} ·{" "}
                                <span className={getRatingClass(log.rating)}>
                                  {formatRating(log.rating)}
                                </span>
                              </span>
                            </div>
                            <div className="flex items-center gap-2 tabular-nums">
                              <span className="text-[#929a9e]">
                                Base {log.basePts >= 0 ? "+" : ""}
                                {log.basePts}
                              </span>
                              <span className="text-[#4b8bc7]">
                                Role +{log.rolePts}
                              </span>
                              {log.boosterPts > 0 && (
                                <span className="text-[#e5a93c]">
                                  Boost +{log.boosterPts}
                                </span>
                              )}
                              {log.captainBonus > 0 && (
                                <span className="text-[#e5a93c]">
                                  Cap +{log.captainBonus}
                                </span>
                              )}
                              <span
                                className={`font-extrabold ${getPointsClass(
                                  log.finalPts
                                )}`}
                              >
                                = {log.finalPts >= 0 ? "+" : ""}
                                {log.finalPts}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
