"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, TrendingUp, X } from "lucide-react";
import {
  formatPrice,
  formatRating,
  getCountryName,
  getFlag,
  getPlayerTier,
  getPointsClass,
  getRatingClass,
  TIER_META,
} from "@/lib/constants";
import type { PlayerDTO } from "@/lib/types";
import { TeamCrest } from "./TeamCrest";
import { PlayerPortrait } from "./PlayerPortrait";

interface PlayerHistoryRow {
  matchId: number;
  stage: string;
  mapName: string | null;
  scheduledAt: string;
  opponentCode: string;
  opponentName: string;
  scoreText: string;
  won: boolean;
  kills: number;
  deaths: number;
  assists: number;
  adr: number;
  kast: number;
  rating: number;
  openingKills: number;
  awpKills: number;
  clutches: number;
  baseFantasyPoints: number;
}

interface PlayerModalProps {
  player: PlayerDTO | null;
  onClose: () => void;
  inDraft?: boolean;
  onToggleDraft?: (player: PlayerDTO) => void;
}

export function PlayerModal({
  player,
  onClose,
  inDraft,
  onToggleDraft,
}: PlayerModalProps) {
  const [history, setHistory] = useState<PlayerHistoryRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!player) return;
    setLoading(true);
    fetch(`/api/players/${player.id}`)
      .then((r) => r.json())
      .then((d) => setHistory(d.history ?? []))
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  }, [player]);

  if (!player) return null;
  const bd = player.priceBreakdown;
  const tier = getPlayerTier(player.price);
  const tm = TIER_META[tier];

  const formatDelta = (val: number) =>
    `${val >= 0 ? "+" : ""}${formatPrice(val)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="hltv-box max-h-[90vh] w-full max-w-2xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hltv-box-header flex items-center justify-between">
          <span>Perfil Fantasy &amp; Detalhe de Preço</span>
          <button
            type="button"
            onClick={onClose}
            className="text-[#929a9e] hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Header */}
        <div className="flex flex-col gap-4 border-b border-[#161a1f] bg-[#202933] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[2px] border border-[#3a4654] bg-[#262b33]">
              <PlayerPortrait player={player} className="h-full w-full" />
              <div
                className="absolute bottom-0 left-0 right-0 h-1"
                style={{ backgroundColor: player.teamColor }}
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg">{getFlag(player.country)}</span>
                <h3 className="text-xl font-extrabold text-white">
                  {player.nickname}
                </h3>
                <span className="rounded-[2px] border border-[#3a4654] bg-[#2d3844] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#4b8bc7]">
                  {player.primaryRole}
                </span>
                <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${tm.badge}`}>
                  {tm.label}
                </span>
              </div>
              <p className="text-xs text-[#929a9e]">
                {player.fullName ? `${player.fullName} · ` : ""}
                {getCountryName(player.country)}
              </p>
              <div className="mt-1.5 flex items-center gap-2">
                <TeamCrest
                  code={player.teamCode}
                  primaryColor={player.teamColor}
                  secondaryColor={player.teamSecondaryColor}
                  size="xs"
                />
                <span className="text-xs font-bold text-[#d5d9dc]">
                  {player.teamName}
                </span>
                <span className="text-[11px] text-[#929a9e]">
                  · {player.groupName} ·{" "}
                  {player.hltvRank ? `HLTV #${player.hltvRank}` : "Unranked"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#929a9e]">
                Preço Fantasy
              </div>
              <div className="tabular-nums text-2xl font-extrabold text-[#4caf50]">
                {formatPrice(player.price)}
              </div>
              {player.priceOverride != null && (
                <div className="text-[10px] text-[#e5a93c]">
                  Ajuste manual (base {formatPrice(player.basePrice)})
                </div>
              )}
            </div>
            {onToggleDraft && (
              <button
                type="button"
                onClick={() => onToggleDraft(player)}
                className={
                  inDraft
                    ? "flex items-center gap-1.5 rounded-[2px] border border-[#d9534f] bg-[#d9534f]/20 px-3 py-1.5 text-xs font-bold text-[#f2a29f] hover:bg-[#d9534f]/30"
                    : "hltv-btn-primary flex items-center gap-1.5 px-3 py-1.5"
                }
              >
                {inDraft ? (
                  <>
                    <Trash2 className="h-3.5 w-3.5" /> Remover do Draft
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" /> Adicionar à Equipa
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Baseline 3M stats */}
        <div className="grid grid-cols-3 border-b border-[#161a1f] bg-[#242e38] sm:grid-cols-6">
          {[
            {
              label: "Rating 2.1",
              val: formatRating(player.rating),
              cls: getRatingClass(player.rating),
            },
            { label: "ADR", val: player.adr.toFixed(1), cls: "text-white" },
            { label: "KAST", val: `${player.kast.toFixed(1)}%`, cls: "text-white" },
            { label: "KPR", val: player.kpr.toFixed(2), cls: "text-white" },
            { label: "DPR", val: player.dpr.toFixed(2), cls: "text-white" },
            {
              label: "Escolhido",
              val: `${player.pickPct.toFixed(1)}%`,
              cls: "text-[#4b8bc7]",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="border-r border-[#161a1f] px-3 py-2.5 text-center last:border-r-0"
            >
              <div className="text-[10px] font-bold uppercase text-[#929a9e]">
                {item.label}
              </div>
              <div className={`tabular-nums text-sm font-bold ${item.cls}`}>
                {item.val}
              </div>
            </div>
          ))}
        </div>

        {/* Transparent Price Breakdown */}
        {bd && (
          <div className="border-b border-[#161a1f] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
                <TrendingUp className="h-3.5 w-3.5 text-[#4b8bc7]" />
                Porque custa {formatPrice(player.price)}?
              </h4>
              <span
                className={`rounded-[2px] px-2 py-0.5 text-[10px] font-bold uppercase ${
                  bd.valueIndex >= 106
                    ? "bg-[#4caf50]/20 text-[#4caf50]"
                    : bd.valueIndex <= 94
                    ? "bg-[#d9534f]/20 text-[#e09390]"
                    : "bg-[#3a4654] text-[#d5d9dc]"
                }`}
              >
                Índice de Valor: {bd.valueIndex} · ~{bd.expectedPts} pts/jogo
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {[
                {
                  label: `Rating 2.1 (${formatRating(player.rating)})`,
                  pct: Math.max(4, Math.min(100, Math.round(bd.ratingNorm * 100))),
                  delta: bd.ratingDelta,
                },
                {
                  label: `Força da Equipa (Rank efetivo #${bd.effectiveRank})`,
                  pct: Math.max(4, Math.min(100, Math.round(bd.teamRankNorm * 100))),
                  delta: bd.teamDelta,
                },
                {
                  label: `ADR (${player.adr.toFixed(1)}) & KAST (${player.kast.toFixed(1)}%)`,
                  pct: Math.max(4, Math.min(100, Math.round(bd.adrKastNorm * 100))),
                  delta: bd.adrKastDelta,
                },
                {
                  label: `Função (${player.primaryRole}) & Fase (${player.groupName})`,
                  pct: Math.max(4, Math.min(100, Math.round(bd.roleStageNorm * 100))),
                  delta: bd.roleStageDelta,
                },
              ].map((row) => (
                <div key={row.label} className="grid grid-cols-12 items-center gap-2">
                  <div className="col-span-5 text-[11px] text-[#d5d9dc]">
                    {row.label}
                  </div>
                  <div className="col-span-5 h-2 overflow-hidden rounded-[1px] bg-[#1a222b]">
                    <div
                      className="h-full bg-[#2d6da3]"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                  <div
                    className={`col-span-2 text-right tabular-nums text-[11px] font-bold ${
                      row.delta >= 0 ? "text-[#4caf50]" : "text-[#e09390]"
                    }`}
                  >
                    {formatDelta(row.delta)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Match History */}
        <div className="p-4">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-white">
            Histórico na Roman Imperium Cup X ({history.length} jogos)
          </h4>
          {loading ? (
            <div className="py-4 text-center text-xs text-[#929a9e]">
              A carregar jogos...
            </div>
          ) : history.length === 0 ? (
            <div className="rounded-[2px] border border-[#3a4654] bg-[#202933] px-3 py-4 text-center text-xs text-[#929a9e]">
              Ainda sem jogos concluídos neste torneio.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#202933] text-[10px] uppercase text-[#929a9e]">
                  <tr>
                    <th className="px-2 py-1.5">Fase</th>
                    <th className="px-2 py-1.5">Adversário</th>
                    <th className="px-2 py-1.5">Mapa</th>
                    <th className="px-2 py-1.5 text-center">Res.</th>
                    <th className="px-2 py-1.5 text-right">K-D</th>
                    <th className="px-2 py-1.5 text-right">ADR</th>
                    <th className="px-2 py-1.5 text-right">Rating</th>
                    <th className="px-2 py-1.5 text-right">Pts Base</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#161a1f]">
                  {history.map((h) => (
                    <tr key={h.matchId} className="bg-[#242e38]">
                      <td className="px-2 py-1.5 text-[11px] text-[#929a9e]">
                        {h.stage}
                      </td>
                      <td className="px-2 py-1.5 font-bold text-white">
                        vs {h.opponentName}
                      </td>
                      <td className="px-2 py-1.5 text-[#929a9e]">
                        {h.mapName ?? "—"}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-center tabular-nums font-bold ${
                          h.won ? "text-[#4caf50]" : "text-[#d9534f]"
                        }`}
                      >
                        {h.scoreText}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        {h.kills}-{h.deaths}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        {h.adr.toFixed(1)}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-right tabular-nums ${getRatingClass(
                          h.rating
                        )}`}
                      >
                        {formatRating(h.rating)}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-right tabular-nums font-extrabold ${getPointsClass(
                          h.baseFantasyPoints
                        )}`}
                      >
                        {h.baseFantasyPoints > 0 ? "+" : ""}
                        {h.baseFantasyPoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
