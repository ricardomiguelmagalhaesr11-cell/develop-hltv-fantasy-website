"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  RotateCcw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import { DEFAULT_PRICING_CONFIG, type PricingConfig } from "@/db/schema";
import { formatPrice, formatPriceShort } from "@/lib/constants";
import {
  calculateTournamentPrices,
  getPricingDiagnostics,
} from "@/lib/pricing";
import type { PlayerDTO, TournamentDTO, UserDTO } from "@/lib/types";
import { AppShell } from "./AppShell";
import { TeamCrest } from "./TeamCrest";
import { useSession } from "./useSession";

interface PricingApiClientProps {
  tournament: TournamentDTO;
  players: PlayerDTO[];
  initialUser: UserDTO | null;
}

export function PricingApiClient({
  tournament,
  players,
  initialUser,
}: PricingApiClientProps) {
  const session = useSession(initialUser);
  const [config, setConfig] = useState<PricingConfig>({
    ...DEFAULT_PRICING_CONFIG,
    ...(tournament.pricingConfig ?? {}),
  });
  const [saving, setSaving] = useState(false);

  const inputs = useMemo(
    () =>
      players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        teamId: p.teamId,
        teamCode: p.teamCode,
        teamName: p.teamName,
        groupName: p.groupName,
        hltvRank: p.hltvRank,
        vrsRank: p.vrsRank,
        primaryRole: p.primaryRole,
        rating: p.rating,
        adr: p.adr,
        kast: p.kast,
        priceOverride: p.priceOverride,
        isTba: p.isTba,
      })),
    [players]
  );

  const simulated = useMemo(
    () => calculateTournamentPrices(inputs, config),
    [inputs, config]
  );

  const diagnostics = useMemo(
    () => getPricingDiagnostics(inputs, simulated, tournament.budgetCap),
    [inputs, simulated, tournament.budgetCap]
  );

  const totalWeight =
    config.wRating + config.wTeamRank + config.wAdrKast + config.wRoleStage || 1;
  const maxBucket = Math.max(1, ...diagnostics.buckets.map((b) => b.count));

  async function applyToDatabase() {
    if (!session.user || session.user.role !== "admin") {
      session.showToast(
        "error",
        "Apenas administradores podem guardar novos preços na base de dados."
      );
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const d = await res.json();
      if (!res.ok) {
        session.showToast("error", d.error ?? "Erro ao guardar preços.");
        return;
      }
      session.showToast("success", d.message ?? "Preços atualizados!");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      user={session.user}
      authOpen={session.authOpen}
      authError={session.authError}
      authMode={session.authMode}
      onOpenAuth={session.openAuth}
      onCloseAuth={session.closeAuth}
      onAuthSuccess={session.handleAuthSuccess}
      onLogout={async () => {
        await session.logout();
        window.location.reload();
      }}
      toast={session.toast}
      onDismissToast={session.dismissToast}
    >
      {/* Header */}
      <div className="hltv-box mb-3 bg-[#202933] px-4 py-3.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4b8bc7]">
          <SlidersHorizontal className="h-3.5 w-3.5" /> Transparência Técnica &amp; Economia
        </div>
        <h1 className="text-lg font-extrabold text-white sm:text-xl">
          Motor de Preços Equilibrados &amp; Guia da API HLTV
        </h1>
        <p className="mt-0.5 text-xs text-[#929a9e]">
          Explicação direta sobre como obter dados da{" "}
          <strong className="text-white">Roman Imperium Cup X (#9481)</strong>{" "}
          sem depender da HLTV, e simulador interativo da fórmula de preços para o teto de{" "}
          <strong className="tabular-nums text-white">$1,000,000</strong>.
        </p>
      </div>

      {/* Section 1: HLTV API Answer */}
      <div className="hltv-box mb-3 overflow-hidden">
        <div className="hltv-box-header flex items-center gap-1.5">
          <ShieldAlert className="h-3.5 w-3.5 text-[#e5a93c]" />
          <span>1. Existe alguma API oficial da HLTV para criar uma Fantasy?</span>
        </div>
        <div className="space-y-3 p-4 text-xs">
          <div className="rounded-[2px] border border-[#e5a93c]/50 bg-[#e5a93c]/10 p-3 text-[#f5d08a]">
            <strong>Resposta curta: Não.</strong> A HLTV.org{" "}
            <strong>não disponibiliza nenhuma API pública oficial</strong> (nem para a Fantasy, nem para jogos ou estatísticas) e não permite a terceiros criar Fantasy Games dentro da própria HLTV. Além disso, o site está protegido por Cloudflare e proíbe scraping automatizado nos seus Termos de Serviço — por isso bibliotecas antigas como{" "}
            <code className="rounded bg-black/30 px-1">hltv</code> (npm) quebram frequentemente com erro 403.
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#161a1f] bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
                <tr>
                  <th className="px-3 py-2">Fonte de Dados</th>
                  <th className="px-3 py-2">Oficial / Estável?</th>
                  <th className="px-3 py-2">Cobre Tier 2/3 PT?</th>
                  <th className="px-3 py-2">Custo</th>
                  <th className="px-3 py-2">Estado nesta Plataforma</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#161a1f]">
                <tr className="bg-[#242e38]">
                  <td className="px-3 py-2 font-bold text-white">HLTV.org (API / Scraping)</td>
                  <td className="px-3 py-2 text-[#d9534f]">
                    <span className="inline-flex items-center gap-1 font-bold">
                      <XCircle className="h-3.5 w-3.5" /> Não existe / Bloqueado
                    </span>
                  </td>
                  <td className="px-3 py-2 text-[#929a9e]">Sim (no site)</td>
                  <td className="px-3 py-2 text-[#929a9e]">N/A</td>
                  <td className="px-3 py-2 text-[#929a9e]">
                    Apenas referência visual e nomes reais do evento #9481
                  </td>
                </tr>
                <tr className="bg-[#242e38]">
                  <td className="px-3 py-2 font-bold text-white">
                    Painel Admin + Importação JSON
                  </td>
                  <td className="px-3 py-2 text-[#4caf50]">
                    <span className="inline-flex items-center gap-1 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Dados manuais
                    </span>
                  </td>
                  <td className="px-3 py-2 text-[#4caf50]">Sim (todos os jogos LAN)</td>
                  <td className="px-3 py-2 font-bold text-[#4caf50]">Grátis</td>
                  <td className="px-3 py-2">
                    <Link
                      href="/admin"
                      className="font-bold text-[#4b8bc7] hover:underline"
                    >
                      Ativo agora no /admin →
                    </Link>
                  </td>
                </tr>
                <tr className="bg-[#242e38]">
                  <td className="px-3 py-2 font-bold text-white">
                    PandaScore CS2 API
                  </td>
                  <td className="px-3 py-2 text-[#4caf50]">
                    <span className="inline-flex items-center gap-1 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> API REST Oficial
                    </span>
                  </td>
                  <td className="px-3 py-2 text-[#e5a93c]">
                    Parcial (Tier 1–2; alguns eventos LAN)
                  </td>
                  <td className="px-3 py-2 text-[#929a9e]">Freemium / Pago</td>
                  <td className="px-3 py-2 text-[#929a9e]">
                    Não integrado nesta versão; requer acesso e integração ao fornecedor
                  </td>
                </tr>
                <tr className="bg-[#242e38]">
                  <td className="px-3 py-2 font-bold text-white">
                    GRID / CS2 Server Logs (Get5)
                  </td>
                  <td className="px-3 py-2 text-[#4caf50]">
                    <span className="inline-flex items-center gap-1 font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Depende da integração
                    </span>
                  </td>
                  <td className="px-3 py-2 text-[#4caf50]">
                    Ideal se fores o organizador
                  </td>
                  <td className="px-3 py-2 text-[#929a9e]">Get5 grátis / GRID enterprise</td>
                  <td className="px-3 py-2 text-[#929a9e]">
                    Importação manual no formato próprio; sem integração direta
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[#929a9e]">
            <strong className="text-[#d5d9dc]">Recomendação para torneio próprio:</strong>{" "}
            Depois de cada mapa, podes preencher os resultados manualmente ou adaptar as estatísticas ao modelo JSON disponível no{" "}
            <Link href="/admin" className="text-[#4b8bc7] hover:underline">
              Painel Admin
            </Link>{" "}
            — o sistema recalcula as classificações e os pontos Fantasy com base nos dados introduzidos.
          </p>
        </div>
      </div>

      {/* Section 2: Interactive Pricing Simulator */}
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="hltv-box overflow-hidden lg:col-span-5">
          <div className="hltv-box-header flex items-center justify-between">
            <span>2. Fórmula Interativa de Preços</span>
            <button
              type="button"
              onClick={() => setConfig(DEFAULT_PRICING_CONFIG)}
              className="inline-flex items-center gap-1 text-[10px] text-[#4b8bc7] hover:underline"
            >
              <RotateCcw className="h-3 w-3" /> Repor padrão
            </button>
          </div>
          <div className="space-y-3 p-4 text-xs">
            <p className="text-[11px] text-[#929a9e]">
              Ajusta os pesos abaixo e observa em tempo real como os 65 jogadores se distribuem à volta da média de{" "}
              <strong className="text-white">$200,000</strong> por slot (5 × $200k = $1,000,000).
            </p>

            {[
              {
                key: "wRating" as const,
                label: "Rating 2.1 (últimos 3 meses)",
                pct: Math.round((config.wRating / totalWeight) * 100),
                min: 0,
                max: 80,
                step: 2,
              },
              {
                key: "wTeamRank" as const,
                label: "Força da Equipa (HLTV + VRS log)",
                pct: Math.round((config.wTeamRank / totalWeight) * 100),
                min: 0,
                max: 80,
                step: 2,
              },
              {
                key: "wAdrKast" as const,
                label: "ADR & KAST%",
                pct: Math.round((config.wAdrKast / totalWeight) * 100),
                min: 0,
                max: 50,
                step: 2,
              },
              {
                key: "wRoleStage" as const,
                label: "Função (AWP/IGL) & Fase (Playoffs Seed)",
                pct: Math.round((config.wRoleStage / totalWeight) * 100),
                min: 0,
                max: 40,
                step: 2,
              },
            ].map((s) => (
              <div key={s.key}>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-semibold text-[#d5d9dc]">{s.label}</span>
                  <span className="tabular-nums font-bold text-[#4b8bc7]">
                    {s.pct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={config[s.key]}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      [s.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#2d6da3]"
                />
              </div>
            ))}

            <div className="grid grid-cols-3 gap-2 border-t border-[#3a4654] pt-3">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                  Mínimo
                </label>
                <input
                  type="number"
                  step={1000}
                  min={130000}
                  max={185000}
                  value={config.minPrice}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, minPrice: Number(e.target.value) }))
                  }
                  className="hltv-input w-full tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                  Média Alvo
                </label>
                <input
                  type="number"
                  step={1000}
                  min={180000}
                  max={210000}
                  value={config.targetAvg}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, targetAvg: Number(e.target.value) }))
                  }
                  className="hltv-input w-full tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-[#929a9e]">
                  Máximo
                </label>
                <input
                  type="number"
                  step={1000}
                  min={215000}
                  max={280000}
                  value={config.maxPrice}
                  onChange={(e) =>
                    setConfig((p) => ({ ...p, maxPrice: Number(e.target.value) }))
                  }
                  className="hltv-input w-full tabular-nums"
                />
              </div>
            </div>

            <div className="pt-2">
              {session.user?.role === "admin" ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={applyToDatabase}
                  className="hltv-btn-primary flex w-full items-center justify-center gap-2 py-2"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving
                    ? "A recalcular..."
                    : "Aplicar & Guardar Preços na Base de Dados"}
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-[2px] border border-[#3a4654] bg-[#202933] px-3 py-2 text-[11px] text-[#929a9e]">
                  <Database className="h-3.5 w-3.5 shrink-0 text-[#4b8bc7]" />
                  <span>
                    Modo simulação. Inicia sessão como{" "}
                    <button
                      type="button"
                      onClick={() => session.openAuth("login")}
                      className="font-bold text-[#e5a93c] hover:underline"
                    >
                      ImperiumAdmin
                    </button>{" "}
                    para gravar estes preços para todos os jogadores.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Diagnostics & Histogram */}
        <div className="space-y-3 lg:col-span-7">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Mínimo", val: formatPrice(diagnostics.min) },
              { label: "Média Real", val: formatPrice(diagnostics.avg) },
              { label: "Máximo", val: formatPrice(diagnostics.max) },
              {
                label: "Top 5 Caros",
                val: formatPrice(diagnostics.top5Cost),
                color:
                  diagnostics.top5Cost > tournament.budgetCap
                    ? "text-[#4caf50]"
                    : "text-[#d9534f]",
              },
            ].map((k) => (
              <div
                key={k.label}
                className="hltv-box bg-[#202933] px-3 py-2.5 text-center"
              >
                <div className="text-[10px] font-bold uppercase text-[#929a9e]">
                  {k.label}
                </div>
                <div
                  className={`tabular-nums text-base font-extrabold ${
                    k.color ?? "text-white"
                  }`}
                >
                  {k.val}
                </div>
              </div>
            ))}
          </div>

          {/* Histogram */}
          <div className="hltv-box overflow-hidden">
            <div className="hltv-box-header">
              Distribuição dos 65 Jogadores por Faixa de Preço
            </div>
            <div className="space-y-2 p-4 text-xs">
              {diagnostics.buckets.map((b) => (
                <div key={b.label} className="grid grid-cols-12 items-center gap-2">
                  <div className="col-span-3 tabular-nums text-[11px] font-semibold text-[#d5d9dc]">
                    {b.label}
                  </div>
                  <div className="col-span-7 h-5 overflow-hidden rounded-[2px] border border-[#161a1f] bg-[#1a222b]">
                    <div
                      className="flex h-full items-center bg-[#2d6da3] px-1.5 text-[10px] font-bold text-white transition-all duration-200"
                      style={{
                        width: `${Math.max(4, Math.round((b.count / maxBucket) * 100))}%`,
                      }}
                    >
                      {b.count > 0 ? b.count : ""}
                    </div>
                  </div>
                  <div className="col-span-2 text-right tabular-nums text-[11px] text-[#929a9e]">
                    {b.count} jog.
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Balance Proof Sample Rosters */}
          <div className="hltv-box overflow-hidden">
            <div className="hltv-box-header">
              Teste de Equilíbrio ($1,000,000 Salary Cap)
            </div>
            <div className="grid gap-2.5 p-3 sm:grid-cols-2">
              {diagnostics.sampleRosters.map((sr) => (
                <div
                  key={sr.title}
                  className={`rounded-[2px] border p-3 text-xs ${
                    sr.valid
                      ? "border-[#4caf50]/45 bg-[#202933]"
                      : "border-[#d9534f]/50 bg-[#2a1f22]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-white">{sr.title}</div>
                      <div className="text-[10px] text-[#929a9e]">
                        {sr.subtitle}
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-0.5 rounded-[2px] px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${
                        sr.valid
                          ? "bg-[#4caf50]/20 text-[#4caf50]"
                          : "bg-[#d9534f]/25 text-[#f2a29f]"
                      }`}
                    >
                      {sr.valid ? (
                        <>
                          <CheckCircle2 className="h-2.5 w-2.5" /> Válida
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-2.5 w-2.5" /> Bloqueada
                        </>
                      )}
                    </span>
                  </div>
                  <div className="mt-2 space-y-0.5 text-[11px]">
                    {sr.players.map((pl) => (
                      <div
                        key={pl.nickname}
                        className="flex items-center justify-between"
                      >
                        <span className="text-[#d5d9dc]">
                          {pl.nickname}{" "}
                          <span className="text-[10px] text-[#929a9e]">
                            ({pl.teamCode})
                          </span>
                        </span>
                        <span className="tabular-nums font-semibold text-white">
                          {formatPriceShort(pl.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-[#3a4654] pt-1.5 font-extrabold">
                    <span>Total:</span>
                    <span
                      className={`tabular-nums ${
                        sr.valid ? "text-[#4caf50]" : "text-[#d9534f]"
                      }`}
                    >
                      {formatPrice(sr.totalCost)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Team Average Price Table */}
      <div className="hltv-box mt-3 overflow-hidden">
        <div className="hltv-box-header">
          Custo Médio por Equipa (13 Equipas)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#161a1f] bg-[#1a222b] text-[10px] uppercase text-[#929a9e]">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Equipa</th>
                <th className="px-3 py-2">Fase</th>
                <th className="px-3 py-2 text-right">Rank HLTV</th>
                <th className="px-3 py-2">Jogador Mais Caro</th>
                <th className="px-3 py-2 text-right">Média / Jogador</th>
                <th className="px-3 py-2 text-right">5-Man Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#161a1f]">
              {diagnostics.teamAverages.map((ta, i) => (
                <tr key={ta.teamId} className="bg-[#242e38] hover:bg-[#313e4c]">
                  <td className="px-3 py-2 tabular-nums text-[#929a9e]">
                    {i + 1}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <TeamCrest
                        code={ta.teamCode}
                        primaryColor={
                          players.find((p) => p.teamId === ta.teamId)?.teamColor
                        }
                        secondaryColor={
                          players.find((p) => p.teamId === ta.teamId)
                            ?.teamSecondaryColor
                        }
                        size="xs"
                      />
                      <span className="font-bold text-white">{ta.teamName}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-[#929a9e]">{ta.groupName}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-[#4b8bc7]">
                    {ta.hltvRank ? `#${ta.hltvRank}` : "UR"}
                  </td>
                  <td className="px-3 py-2 text-[#d5d9dc]">
                    <span className="font-semibold text-white">
                      {ta.maxPlayer}
                    </span>{" "}
                    <span className="tabular-nums text-[#929a9e]">
                      ({formatPriceShort(ta.maxPrice)})
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums font-extrabold text-white">
                    {formatPrice(ta.avgPrice)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-[#929a9e]">
                    {formatPrice(ta.totalPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
