"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CircleDollarSign,
  Info,
  SlidersHorizontal,
  Trophy,
  Users,
} from "lucide-react";
import { formatPrice, formatPriceShort, getFlag } from "@/lib/constants";
import type { PlayerDTO, TournamentDTO, UserDTO } from "@/lib/types";
import { AppShell } from "./AppShell";
import { PlayerPortrait } from "./PlayerPortrait";
import { TeamCrest } from "./TeamCrest";
import { useSession } from "./useSession";

interface PricingGuideClientProps {
  tournament: Pick<TournamentDTO, "budgetCap" | "maxPerTeam">;
  players: PlayerDTO[];
  initialUser: UserDTO | null;
}

export function PricingGuideClient({
  tournament,
  players,
  initialUser,
}: PricingGuideClientProps) {
  const session = useSession(initialUser);

  const { rankedPlayers, teamAverages, averagePrice } = useMemo(() => {
    const rankedPlayers = players.filter((player) => player.active).sort((a, b) => b.price - a.price);
    const byTeam = new Map<number, PlayerDTO[]>();
    let totalPrice = 0;
    for (const player of rankedPlayers) {
      totalPrice += player.price;
      const team = byTeam.get(player.teamId);
      if (team) team.push(player);
      else byTeam.set(player.teamId, [player]);
    }
    const teamAverages = Array.from(byTeam.values(), ([top, ...rest]) => {
      const totalPrice = rest.reduce((sum, player) => sum + player.price, top.price);
      return {
        top,
        totalPrice,
        avgPrice: Math.round(totalPrice / (1 + rest.length)),
      };
    }).sort((a, b) => b.avgPrice - a.avgPrice);

    return {
      rankedPlayers,
      teamAverages,
      averagePrice: rankedPlayers.length ? Math.round(totalPrice / rankedPlayers.length) : 0,
    };
  }, [players]);

  const summaryCards = [
    {
      label: "Orçamento total",
      value: formatPrice(tournament.budgetCap),
      icon: CircleDollarSign,
    },
    {
      label: "Média por jogador",
      value: rankedPlayers.length ? formatPrice(averagePrice) : "—",
      icon: Users,
    },
    {
      label: "Jogador mais caro",
      value: rankedPlayers.length ? formatPrice(rankedPlayers[0].price) : "—",
      icon: Trophy,
    },
    {
      label: "Jogador mais acessível",
      value: rankedPlayers.length ? formatPrice(rankedPlayers[rankedPlayers.length - 1].price) : "—",
      icon: SlidersHorizontal,
    },
  ];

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
      <section className="hltv-box mb-4 overflow-hidden">
        <div className="flex flex-col gap-4 border-l-2 border-l-[#4b8bc7] bg-[#24303c] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6cb3e8]">
              <SlidersHorizontal className="h-4 w-4" />
              Preços &amp; Orçamento
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Quanto custa montar a tua equipa?
            </h1>
            <p className="mt-1.5 text-sm text-[#c3cfd8]">
              Compara os preços e escolhe cinco jogadores dentro do orçamento de {formatPrice(tournament.budgetCap)}.
            </p>
          </div>
          <Link
            href="/"
            className="hltv-btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-4 py-2.5"
          >
            Montar a minha equipa
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="hltv-box flex items-center gap-3 bg-[#202933] p-4"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-[#3a4654] bg-[#1a222b]">
                <Icon className="h-5 w-5 text-[#6cb3e8]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold uppercase tracking-wider text-[#929a9e]">
                  {card.label}
                </div>
                <div className="tabular-nums text-lg font-extrabold text-white">
                  {card.value}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-12">
        <section className="hltv-box overflow-hidden lg:col-span-5">
          <div className="hltv-box-header flex items-center gap-2">
            <Info className="h-4 w-4 text-[#6cb3e8]" />
            Como gerir o orçamento
          </div>
          <div className="space-y-3 p-4 text-sm text-[#c3cfd8]">
            <p>Não precisas de dividir o orçamento por igual. Se gastares mais num jogador, compensa com escolhas mais acessíveis.</p>
            <p>Podes escolher até {tournament.maxPerTeam} jogadores da mesma equipa.</p>
            <p>Os preços são definidos para o evento e atualizados pela organização.</p>
          </div>
        </section>

        <section className="hltv-box overflow-hidden lg:col-span-7">
          <div className="hltv-box-header flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#e5a93c]" />
            Jogadores mais caros
          </div>
          <div className="divide-y divide-[#161a1f]">
            {rankedPlayers.slice(0, 10).map((player, index) => (
              <div
                key={player.id}
                className="flex items-center justify-between gap-3 bg-[#242e38] px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="w-5 shrink-0 text-center text-xs font-extrabold tabular-nums text-[#929a9e]">
                    {index + 1}
                  </span>
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[2px] border border-[#3a4654] bg-[#334656]">
                    <PlayerPortrait player={player} fit="cover" className="h-full w-full" />
                  </div>
                  <TeamCrest
                    code={player.teamCode}
                    primaryColor={player.teamColor}
                    secondaryColor={player.teamSecondaryColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">
                      {getFlag(player.country)} {player.nickname}
                    </div>
                    <div className="truncate text-xs text-[#9aabb8]">
                      {player.teamName} · {player.primaryRole}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="tabular-nums font-extrabold text-white">
                    {formatPrice(player.price)}
                  </div>
                  <div className="text-xs text-[#929a9e]">
                    Rating {player.rating.toFixed(2)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="hltv-box overflow-hidden">
        <div className="hltv-box-header">
          Custo médio por equipa ({teamAverages.length} equipas)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#161a1f] bg-[#1a222b] text-xs uppercase text-[#929a9e]">
              <tr>
                <th className="hidden px-3 py-2.5 sm:table-cell">#</th>
                <th className="px-2 py-2.5 sm:px-3">Equipa</th>
                <th className="hidden px-3 py-2.5 md:table-cell">Fase</th>
                <th className="hidden px-3 py-2.5 sm:table-cell">Jogador mais caro</th>
                <th className="px-2 py-2.5 text-right sm:px-3">Média / jogador</th>
                <th className="hidden px-3 py-2.5 text-right sm:table-cell">Total da equipa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#161a1f]">
              {teamAverages.map(({ top, avgPrice, totalPrice }, index) => (
                <tr key={top.teamId} className="bg-[#242e38] hover:bg-[#313e4c]">
                  <td className="hidden px-3 py-2.5 tabular-nums text-[#929a9e] sm:table-cell">
                    {index + 1}
                  </td>
                  <td className="px-2 py-2.5 sm:px-3">
                    <div className="flex items-center gap-2">
                      <TeamCrest
                        code={top.teamCode}
                        primaryColor={top.teamColor}
                        secondaryColor={top.teamSecondaryColor}
                        size="sm"
                      />
                      <span className="font-bold text-white">{top.teamName}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#9aabb8] sm:hidden">
                      {top.nickname} · {formatPriceShort(top.price)}
                    </div>
                  </td>
                  <td className="hidden px-3 py-2.5 text-[#b5c1ca] md:table-cell">{top.groupName}</td>
                  <td className="hidden px-3 py-2.5 text-[#d5d9dc] sm:table-cell">
                    <span className="font-semibold text-white">{top.nickname}</span>{" "}
                    <span className="tabular-nums text-[#929a9e]">
                      ({formatPriceShort(top.price)})
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums font-extrabold text-white sm:px-3">
                    {formatPrice(avgPrice)}
                  </td>
                  <td className="hidden px-3 py-2.5 text-right tabular-nums text-[#b5c1ca] sm:table-cell">
                    {formatPrice(totalPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
