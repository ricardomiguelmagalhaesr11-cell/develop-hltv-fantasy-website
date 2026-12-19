"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Swords } from "lucide-react";
import type { MatchScoreboard, ScoreboardMatch } from "@/lib/cito-roman-imperium";
import type { TeamDTO, TournamentDTO, UserDTO } from "@/lib/types";
import { AppShell } from "./AppShell";
import { MatchModal } from "./MatchModal";
import { TeamCrest } from "./TeamCrest";
import { useSession } from "./useSession";

interface MatchesClientProps {
  tournament: Pick<TournamentDTO, "name" | "hltvId">;
  teams: TeamDTO[];
  initialUser: UserDTO | null;
  refreshIntervalMs?: number;
  children: React.ReactNode;
}

export function MatchesClient({
  tournament,
  teams,
  initialUser,
  refreshIntervalMs,
  children,
}: MatchesClientProps) {
  const router = useRouter();
  const session = useSession(initialUser);

  useEffect(() => {
    if (!refreshIntervalMs) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, refreshIntervalMs);
    return () => window.clearInterval(timer);
  }, [refreshIntervalMs, router]);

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
      <div className="hltv-box mb-3 bg-[#202933] px-4 py-3">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4b8bc7]">
          <Swords className="h-3.5 w-3.5" /> Calendário &amp; Resultados
        </div>
        <h1 className="text-lg font-extrabold text-white">
          {tournament.name} — Jogos (#{tournament.hltvId})
        </h1>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">{children}</div>
        <aside className="space-y-3 lg:col-span-4" aria-label="Classificações dos grupos">
          <h2 className="text-xs font-bold text-[#aabcc8]">Classificações dos grupos</h2>
          {renderGroupMini("Group A")}
          {renderGroupMini("Group B")}
        </aside>
      </div>
    </AppShell>
  );
}

const STATUS_LABELS = {
  finished: "Terminado",
  live: "Em direto",
  scheduled: "Agendado",
  postponed: "Adiado",
  cancelled: "Cancelado",
};
const matchDate = new Intl.DateTimeFormat("pt-PT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Lisbon" });
const isPlayoff = (stage: string) => stage.startsWith("Playoffs") || stage === "Grand Final";

export function filterScoreboard(scoreboard: MatchScoreboard, stageFilter: string, statusFilter: string) {
  const groups = scoreboard.groups;
  const usePlayoffs = stageFilter === "playoffs" && scoreboard.source === "database" && groups.some(({ stage }) => isPlayoff(stage));
  const exactStage = groups.find(({ stage }) => `stage:${stage}` === stageFilter)?.stage;
  return groups.flatMap(({ stage, matches }) => {
    if (usePlayoffs ? !isPlayoff(stage) : exactStage !== undefined && exactStage !== stage) return [];
    const list = statusFilter === "" ? matches : matches.filter((match) => match.status === statusFilter);
    return list.length ? [{ stage, matches: list }] : [];
  });
}

function MatchRow({ match, automatic, onInspect }: {
  match: ScoreboardMatch;
  automatic: boolean;
  onInspect: (id: number) => void;
}) {
  const { status, scoreA, scoreB, localMatchId } = match;
  const scored = status === "live" || status === "finished";
  const decided = status === "finished" && scoreA !== null && scoreB !== null;
  const aWon = decided && scoreA > scoreB;
  const bWon = decided && scoreB > scoreA;
  const row = (
    <>
      <span className="col-span-full flex flex-wrap items-center gap-x-2 text-[#aabcc8] sm:col-span-3 sm:block">
        <span className="flex items-center gap-1 tabular-nums">
          <Calendar className="h-3 w-3 text-[#4b8bc7]" aria-hidden="true" />
          {match.startsAt && automatic
            ? <time dateTime={match.startsAt}>{matchDate.format(new Date(match.startsAt))}</time>
            : match.startsAt || "Data por definir"}
        </span>
        <span className="block text-[10px]">
          {match.bestOf !== null && `Bo${match.bestOf}`}
          {match.localMapName && ` · ${match.localMapName}`}
        </span>
      </span>

      <span className="col-span-4 flex items-center justify-end gap-2 sm:col-span-3">
        <span className={`text-right ${aWon ? "font-extrabold text-white" : "font-semibold text-[#d5d9dc]"}`}>{match.teamA.name}</span>
        {match.teamA.code && <TeamCrest code={match.teamA.code} primaryColor={match.teamA.primaryColor} size="sm" />}
      </span>
      <span className="col-span-4 text-center tabular-nums sm:col-span-2">
        {scored ? (
          <>
            <span className="block text-[10px] text-[#aabcc8]">{automatic ? "Mapas ganhos" : "Placar local"}</span>
            <span className="inline-flex gap-1 rounded-[2px] bg-[#1a222b] px-2 py-1 text-sm font-extrabold text-[#d5d9dc]">
              <span className={aWon ? "text-[#8ee0a8]" : undefined}>{scoreA ?? "—"}</span>
              <span className="text-[#929a9e]">:</span>
              <span className={bWon ? "text-[#8ee0a8]" : undefined}>{scoreB ?? "—"}</span>
            </span>
          </>
        ) : <span className="font-bold text-[#aabcc8]">VS</span>}
      </span>
      <span className="col-span-4 flex items-center gap-2 sm:col-span-4">
        {match.teamB.code && <TeamCrest code={match.teamB.code} primaryColor={match.teamB.primaryColor} size="sm" />}
        <span className={bWon ? "font-extrabold text-white" : "font-semibold text-[#d5d9dc]"}>{match.teamB.name}</span>
      </span>
      <span className="col-span-full flex flex-wrap justify-between gap-2 text-[10px]">
        <span className={status === "live" ? "font-bold text-[#8ee0a8]" : "text-[#aabcc8]"}>
          {status === null ? "Estado desconhecido" : STATUS_LABELS[status]}
        </span>
        {localMatchId !== null && <span className="font-semibold text-[#aabcc8] underline">Ver detalhes locais</span>}
      </span>
    </>
  );
  const rowClass = "grid w-full grid-cols-12 items-center gap-2 px-3 py-2.5 text-left text-xs";
  return (
    <li className="bg-[#242e38]">
      {localMatchId !== null ? (
        <button type="button" onClick={() => onInspect(localMatchId)} className={`${rowClass} transition-colors hover:bg-[#313e4c]`}>
          {row}
        </button>
      ) : <div className={rowClass}>{row}</div>}
      {match.maps && match.maps.length > 0 && (
        <ul aria-label="Mapas da série" className="flex flex-wrap gap-1.5 px-3 pb-2.5 text-[10px] tabular-nums text-[#c3cfd8]">
          {match.maps.map((map, index) => (
            <li key={`${map.name}-${index}`} className="rounded-[2px] bg-[#1a222b] px-2 py-1">
              <strong>{map.name}</strong> · {STATUS_LABELS[map.status]}
              {(map.status === "live" || map.status === "finished") && ` · Rondas: ${map.roundsA ?? "—"}–${map.roundsB ?? "—"}`}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function MatchesScoreboard({ scoreboard }: { scoreboard: MatchScoreboard }) {
  const [stageFilter, setStageFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [inspectMatchId, setInspectMatchId] = useState<number | null>(null);
  const automatic = scoreboard.source === "cito";
  const stages = scoreboard.groups.map(({ stage }) => stage);
  const stageOptions = [
    ...(!automatic && stages.some(isPlayoff) ? [{ value: "playoffs", label: "Playoffs" }] : []),
    ...stages.map((stage) => ({ value: `stage:${stage}`, label: stage })),
  ];
  const selectedStage = stageOptions.some(({ value }) => value === stageFilter) ? stageFilter : "";
  const grouped = useMemo(() => filterScoreboard(scoreboard, selectedStage, statusFilter), [scoreboard, selectedStage, statusFilter]);
  const modalMatchId = inspectMatchId !== null && scoreboard.groups.some(({ matches }) => matches.some((match) => match.localMatchId === inspectMatchId))
    ? inspectMatchId
    : null;

  return (
    <>
      <section aria-label="Calendário e resultados" className="space-y-3">
        <div className="hltv-box flex flex-wrap items-center justify-between gap-2 bg-[#202933] px-4 py-3">
          <div>
             <h2 className="text-sm font-bold text-white">{automatic ? "Resultados atualizados" : "Calendário e resultados locais"}</h2>
             <p className="text-xs text-[#aabcc8]">
               {automatic ? "Atualização a cada 5 minutos via Cito. Os pontos Fantasy não são atualizados por este calendário." : "A atualização automática está indisponível. Os resultados locais podem estar desatualizados."}
             </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Fase" value={selectedStage} onChange={(e) => setStageFilter(e.target.value)} className="hltv-input">
              <option value="">Todas as fases</option>
              {stageOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select aria-label="Estado" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="hltv-input">
              <option value="">Todos os estados</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>

        {grouped.map(({ stage, matches }) => (
          <div key={stage} className="hltv-box overflow-hidden">
            <h3 className="hltv-box-header flex items-center justify-between">
              <span>{stage}</span>
               <span className="text-[10px] font-normal normal-case text-[#aabcc8]">{matches.length} {matches.length === 1 ? "jogo" : "jogos"}</span>
            </h3>
            <ul className="divide-y divide-[#161a1f]">
              {matches.map((match) => <MatchRow key={match.id} match={match} automatic={automatic} onInspect={setInspectMatchId} />)}
            </ul>
          </div>
        ))}
        {grouped.length === 0 && <p className="hltv-box p-8 text-center text-xs text-[#aabcc8]">Nenhum jogo encontrado para estes filtros.</p>}
      </section>
      <MatchModal matchId={modalMatchId} onClose={() => setInspectMatchId(null)} />
    </>
  );
}
