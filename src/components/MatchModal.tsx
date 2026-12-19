"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  formatRating,
  getFlag,
  getPointsClass,
  getRatingClass,
} from "@/lib/constants";
import type { MatchDTO, PlayerDTO } from "@/lib/types";
import { TeamCrest } from "./TeamCrest";

interface StatRow {
  id: number;
  playerId: number;
  teamId: number;
  kills: number;
  deaths: number;
  assists: number;
  adr: number;
  kast: number;
  rating: number;
  openingKills: number;
  awpKills: number;
  clutches: number;
  roleMetrics?:import('@/lib/scoring').FantasyRoleMetrics;
  baseFantasyPoints: number;
  nickname: string;
  country: string;
  primaryRole: string;
}

interface MatchModalProps {
  matchId: number | null;
  onClose: () => void;
}

export function MatchModal({ matchId, onClose }: MatchModalProps) {
  const [data, setData] = useState<{
    match: MatchDTO;
    stats: StatRow[];
    rosterA: PlayerDTO[];
    rosterB: PlayerDTO[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!matchId) {
      setData(null);
      return;
    }
    setLoading(true);
    fetch(`/api/matches/${matchId}`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [matchId]);

  if (!matchId) return null;

  const renderTable = (
    title: string,
    code: string,
    color: string,
    rows: StatRow[]
  ) => (
    <div className="mb-3 last:mb-0">
      <div className="flex items-center gap-2 bg-[#202933] px-3 py-1.5 text-xs font-bold text-white">
        <TeamCrest code={code} primaryColor={color} size="xs" />
        <span>{title}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#161a1f] bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
            <tr>
              <th className="px-3 py-1.5">Jogador</th>
              <th className="px-2 py-1.5 text-right">K-D</th>
              <th className="px-2 py-1.5 text-right">+/-</th>
              <th className="px-2 py-1.5 text-right">ADR</th>
              <th className="px-2 py-1.5 text-right">KAST</th>
              <th className="px-2 py-1.5 text-right">OK / AWP</th>
              {[1,2,3,4,5].map(n=><th key={n} className="px-2 text-right">1v{n}</th>)}
              <th className="px-2 py-1.5 text-right">Rating</th>
              <th className="px-3 py-1.5 text-right">Fantasy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#161a1f]">
            {rows.map((s) => {
              const diff = s.kills - s.deaths;
              return (
                <tr key={s.id} className="bg-[#242e38] hover:bg-[#313e4c]">
                  <td className="px-3 py-1.5">
                    <span className="mr-1.5">{getFlag(s.country)}</span>
                    <span className="font-bold text-white">{s.nickname}</span>
                    <span className="ml-1.5 text-[10px] text-[#929a9e]">
                      {s.primaryRole}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {s.kills}-{s.deaths}
                  </td>
                  <td
                    className={`px-2 py-1.5 text-right tabular-nums font-semibold ${
                      diff > 0
                        ? "text-[#4caf50]"
                        : diff < 0
                        ? "text-[#d9534f]"
                        : "text-[#929a9e]"
                    }`}
                  >
                    {diff > 0 ? `+${diff}` : diff}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {s.adr.toFixed(1)}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {s.kast.toFixed(1)}%
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-[#929a9e]">
                    {s.openingKills} / {s.roleMetrics?.unavailable?.includes('awpKills')?'—':s.awpKills}
                  </td>
                  {[0,1,2,3,4].map(i=><td key={i} className="px-2 text-right">{s.roleMetrics?.duels?.wins[i]??'—'}</td>)}
                  <td
                    className={`px-2 py-1.5 text-right tabular-nums ${getRatingClass(
                      s.rating
                    )}`}
                  >
                    {formatRating(s.rating)}
                  </td>
                  <td
                    className={`px-3 py-1.5 text-right tabular-nums font-extrabold ${getPointsClass(
                      s.baseFantasyPoints
                    )}`}
                  >
                    {s.baseFantasyPoints > 0 ? "+" : ""}
                    {s.baseFantasyPoints}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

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
          <span>
            {data?.match
              ? `${data.match.stage} · Bo${data.match.bestOf}${
                  data.match.mapName ? ` · ${data.match.mapName}` : ""
                }`
              : "Detalhes do Jogo"}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[#929a9e] hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading || !data?.match ? (
          <div className="p-8 text-center text-xs text-[#929a9e]">
            A carregar scoreboard...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 items-center border-b border-[#161a1f] bg-[#202933] px-4 py-5 text-center">
              <div className="flex flex-col items-center gap-1.5">
                <TeamCrest
                  code={data.match.teamA?.code ?? "TBD"}
                  primaryColor={data.match.teamA?.primaryColor}
                  size="lg"
                />
                <div className="text-sm font-extrabold text-white">
                  {data.match.teamA?.name ?? data.match.teamALabel ?? "TBD"}
                </div>
                <div className="text-[10px] text-[#929a9e]">
                  {data.match.teamA?.hltvRank
                    ? `HLTV #${data.match.teamA.hltvRank}`
                    : "Unranked"}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#929a9e]">
                  {data.match.scheduledAt}
                </div>
                {data.match.status === "scheduled" ? (
                  <div className="my-1 text-2xl font-extrabold text-[#4b8bc7]">
                    VS
                  </div>
                ) : (
                  <div className="my-1 flex items-center justify-center gap-2 tabular-nums text-3xl font-extrabold">
                    <span
                      className={
                        data.match.scoreA >= data.match.scoreB
                          ? "text-[#4caf50]"
                          : "text-[#d9534f]"
                      }
                    >
                      {data.match.scoreA}
                    </span>
                    <span className="text-[#929a9e]">:</span>
                    <span
                      className={
                        data.match.scoreB >= data.match.scoreA
                          ? "text-[#4caf50]"
                          : "text-[#d9534f]"
                      }
                    >
                      {data.match.scoreB}
                    </span>
                  </div>
                )}
                <span
                  className={`inline-block rounded-[2px] px-2 py-0.5 text-[10px] font-bold uppercase ${
                    data.match.status === "finished"
                      ? "bg-[#3a4654] text-[#d5d9dc]"
                      : data.match.status === "live"
                      ? "bg-[#d9534f] text-white"
                      : "bg-[#2d6da3]/30 text-[#4b8bc7]"
                  }`}
                >
                  {data.match.status === "finished"
                    ? "Terminado"
                    : data.match.status === "live"
                    ? "Ao Vivo"
                    : `Bo${data.match.bestOf} Agendado`}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <TeamCrest
                  code={data.match.teamB?.code ?? "TBD"}
                  primaryColor={data.match.teamB?.primaryColor}
                  size="lg"
                />
                <div className="text-sm font-extrabold text-white">
                  {data.match.teamB?.name ?? data.match.teamBLabel ?? "TBD"}
                </div>
                <div className="text-[10px] text-[#929a9e]">
                  {data.match.teamB?.hltvRank
                    ? `HLTV #${data.match.teamB.hltvRank}`
                    : "Unranked"}
                </div>
              </div>
            </div>

            <div className="p-4">
              {data.stats.length > 0 ? (
                <>
                  {data.match.teamA &&
                    renderTable(
                      data.match.teamA.name,
                      data.match.teamA.code,
                      data.match.teamA.primaryColor,
                      data.stats.filter((s) => s.teamId === data.match.teamAId)
                    )}
                  {data.match.teamB &&
                    renderTable(
                      data.match.teamB.name,
                      data.match.teamB.code,
                      data.match.teamB.primaryColor,
                      data.stats.filter((s) => s.teamId === data.match.teamBId)
                    )}
                </>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { team: data.match.teamA, roster: data.rosterA, label: data.match.teamALabel },
                    { team: data.match.teamB, roster: data.rosterB, label: data.match.teamBLabel },
                  ].map((side, i) => (
                    <div
                      key={i}
                      className="rounded-[2px] border border-[#161a1f] bg-[#202933] p-3"
                    >
                      <div className="mb-2 text-xs font-bold text-white">
                        Lineup {side.team?.name ?? side.label ?? "TBD"}
                      </div>
                      {side.roster.length === 0 ? (
                        <div className="text-xs text-[#929a9e]">
                          A aguardar apuramento.
                        </div>
                      ) : (
                        <ul className="space-y-1 text-xs">
                          {side.roster.map((p) => (
                            <li
                              key={p.id}
                              className="flex items-center justify-between border-b border-[#161a1f]/70 py-1 last:border-b-0"
                            >
                              <span>
                                {getFlag(p.country)}{" "}
                                <span className="font-bold text-white">
                                  {p.nickname}
                                </span>{" "}
                                <span className="text-[10px] text-[#929a9e]">
                                  {p.primaryRole}
                                </span>
                              </span>
                              <span
                                className={`tabular-nums ${getRatingClass(
                                  p.rating
                                )}`}
                              >
                                {formatRating(p.rating)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
