"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Swords } from "lucide-react";
import type { MatchDTO, TeamDTO, TournamentDTO, UserDTO } from "@/lib/types";
import { AppShell } from "./AppShell";
import { MatchModal } from "./MatchModal";
import { TeamCrest } from "./TeamCrest";
import { useSession } from "./useSession";

interface MatchesClientProps {
  tournament: TournamentDTO;
  teams: TeamDTO[];
  matches: MatchDTO[];
  initialUser: UserDTO | null;
}

export function MatchesClient({
  tournament,
  teams,
  matches,
  initialUser,
}: MatchesClientProps) {
  const session = useSession(initialUser);
  const [stageFilter, setStageFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [inspectMatchId, setInspectMatchId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    return matches.filter((m) => {
      if (stageFilter !== "ALL") {
        if (stageFilter === "Playoffs") {
          if (!m.stage.startsWith("Playoffs") && m.stage !== "Grand Final") {
            return false;
          }
        } else if (m.stage !== stageFilter) {
          return false;
        }
      }
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      return true;
    });
  }, [matches, stageFilter, statusFilter]);

  const grouped = useMemo(() => {
    const order = [
      "Group A",
      "Group B",
      "Playoffs UB",
      "Playoffs LB",
      "Grand Final",
    ];
    return order
      .map((st) => ({
        stage: st,
        list: filtered.filter((m) => m.stage === st),
      }))
      .filter((g) => g.list.length > 0);
  }, [filtered]);

  const renderGroupMini = (name: string) => {
    const list = teams.filter((t) => t.groupName === name);
    return (
      <div className="hltv-box overflow-hidden">
        <div className="hltv-box-header">{name}</div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#161a1f] bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
            <tr>
              <th className="w-7 px-2 py-1.5 text-center">#</th>
              <th className="px-2 py-1.5">Equipa</th>
              <th className="px-2 py-1.5 text-center">V-D</th>
              <th className="px-2 py-1.5 text-right">RD</th>
              <th className="px-2.5 py-1.5 text-right">Pts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#161a1f]">
            {list.map((t, i) => (
              <tr key={t.id} className="bg-[#242e38]">
                <td
                  className={`border-l-2 px-2 py-1.5 text-center tabular-nums font-bold ${
                    i < 3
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
                      size="xs"
                    />
                    <span className="font-bold text-white">{t.name}</span>
                  </div>
                </td>
                <td className="px-2 py-1.5 text-center tabular-nums">
                  {t.wins}-{t.losses}
                </td>
                <td
                  className={`px-2 py-1.5 text-right tabular-nums ${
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
            ))}
          </tbody>
        </table>
      </div>
    );
  };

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
      <div className="hltv-box mb-3 flex flex-wrap items-center justify-between gap-3 bg-[#202933] px-4 py-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4b8bc7]">
            <Swords className="h-3.5 w-3.5" /> Calendário &amp; Resultados
          </div>
          <h1 className="text-lg font-extrabold text-white">
            {tournament.name} — Jogos (#{tournament.hltvId})
          </h1>
          <p className="text-xs text-[#929a9e]">
            Clique em qualquer jogo para ver o scoreboard completo, Rating 2.1 e pontos Fantasy atribuídos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="hltv-input"
          >
            <option value="ALL">Todas as Fases</option>
            <option value="Group A">Grupo A</option>
            <option value="Group B">Grupo B</option>
            <option value="Playoffs">Playoffs</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="hltv-input"
          >
            <option value="ALL">Todos os Estados</option>
            <option value="finished">Terminados</option>
            <option value="live">Ao Vivo</option>
            <option value="scheduled">Agendados</option>
          </select>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          {grouped.map((g) => (
            <div key={g.stage} className="hltv-box overflow-hidden">
              <div className="hltv-box-header flex items-center justify-between">
                <span>{g.stage}</span>
                <span className="text-[10px] font-normal normal-case text-[#929a9e]">
                  {g.list.length} jogos
                </span>
              </div>
              <div className="divide-y divide-[#161a1f]">
                {g.list.map((m) => {
                  const aWon = m.status === "finished" && m.scoreA > m.scoreB;
                  const bWon = m.status === "finished" && m.scoreB > m.scoreA;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setInspectMatchId(m.id)}
                      className="grid w-full grid-cols-12 items-center gap-2 bg-[#242e38] px-3 py-2.5 text-left text-xs transition-colors hover:bg-[#313e4c]"
                    >
                      <div className="col-span-3 hidden text-[11px] text-[#929a9e] sm:block">
                        <div className="flex items-center gap-1 tabular-nums">
                          <Calendar className="h-3 w-3 text-[#4b8bc7]" />
                          {m.scheduledAt}
                        </div>
                        <div className="text-[10px]">
                          Bo{m.bestOf}
                          {m.mapName ? ` · ${m.mapName}` : ""}
                        </div>
                      </div>

                      <div className="col-span-5 flex items-center justify-end gap-2 sm:col-span-3">
                        <span
                          className={`truncate text-right ${
                            aWon ? "font-extrabold text-white" : "font-semibold text-[#d5d9dc]"
                          }`}
                        >
                          {m.teamA?.name ?? m.teamALabel ?? "TBD"}
                        </span>
                        <TeamCrest
                          code={m.teamA?.code ?? "TBD"}
                          primaryColor={m.teamA?.primaryColor}
                          size="sm"
                        />
                      </div>

                      <div className="col-span-2 text-center tabular-nums">
                        {m.status === "scheduled" ? (
                          <span className="rounded-[2px] bg-[#1a222b] px-2 py-1 text-[10px] font-bold text-[#4b8bc7]">
                            VS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#1a222b] px-2 py-1 text-sm font-extrabold">
                            <span
                              className={aWon ? "text-[#4caf50]" : "text-[#d9534f]"}
                            >
                              {m.scoreA}
                            </span>
                            <span className="text-[#929a9e]">-</span>
                            <span
                              className={bWon ? "text-[#4caf50]" : "text-[#d9534f]"}
                            >
                              {m.scoreB}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="col-span-5 flex items-center gap-2 sm:col-span-3">
                        <TeamCrest
                          code={m.teamB?.code ?? "TBD"}
                          primaryColor={m.teamB?.primaryColor}
                          size="sm"
                        />
                        <span
                          className={`truncate ${
                            bWon ? "font-extrabold text-white" : "font-semibold text-[#d5d9dc]"
                          }`}
                        >
                          {m.teamB?.name ?? m.teamBLabel ?? "TBD"}
                        </span>
                      </div>

                      <div className="hidden text-right sm:col-span-1 sm:block">
                        <span
                          className={`rounded-[2px] px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            m.status === "finished"
                              ? "bg-[#3a4654] text-[#d5d9dc]"
                              : m.status === "live"
                              ? "bg-[#d9534f] text-white"
                              : "bg-[#2d6da3]/25 text-[#4b8bc7]"
                          }`}
                        >
                          {m.status === "finished"
                            ? "FIM"
                            : m.status === "live"
                            ? "LIVE"
                            : `BO${m.bestOf}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {grouped.length === 0 && (
            <div className="hltv-box p-8 text-center text-xs text-[#929a9e]">
              Nenhum jogo encontrado para estes filtros.
            </div>
          )}
        </div>

        <aside className="space-y-3 lg:col-span-4">
          {renderGroupMini("Group A")}
          {renderGroupMini("Group B")}
        </aside>
      </div>

      <MatchModal
        matchId={inspectMatchId}
        onClose={() => setInspectMatchId(null)}
      />
    </AppShell>
  );
}
