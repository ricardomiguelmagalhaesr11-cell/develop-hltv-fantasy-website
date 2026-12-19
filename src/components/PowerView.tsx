"use client";
import { useEffect, useRef, useState, useMemo } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowLeftRight,
  Star,
  Trophy,
  Crosshair,
  ShieldCheck,
  Target,
  Search,
  ChevronDown,
  ChevronRight,
  Users,
  UserRound,
  ChartNoAxesColumn,
  Swords,
  Rocket,
  X,
  Info,
  Zap,
  RotateCcw,
} from "lucide-react";
import type { PlayerDTO, UserDTO } from "@/lib/types";
import { getPlayerPhoto, TEAM_LOGOS } from "@/lib/player-images";
import {
  countKnives,
  analysisRoles,
  buildRoleResults,
  buildRoleRates,
  buildBoosterRates,
  type PlayerMatchHistory,
} from "@/lib/match-stats";
import {
  FANTASY_BOOSTERS,
  formatPriceShort,
  getCountryName,
} from "@/lib/constants";
import { TopNav } from "./TopNav";
import { AuthModal } from "./AuthModal";
import { useSession } from "./useSession";

type Player = PlayerDTO & { history: PlayerMatchHistory[] };
type Metric = {
  label: string;
  value: (p: Player) => number | null;
  digits?: number;
  desc?: string;
  suffix?: string;
  low?: boolean;
};
const general: Metric[] = [
  {
    label: "Rating",
    value: (p) => p.rating,
    digits: 2,
    desc: "Rating de referência do perfil",
  },
  {
    label: "K/D",
    value: (p) => (p.dpr ? p.kpr / p.dpr : null),
    digits: 2,
    desc: "Rácio entre kills e mortes por ronda",
  },
  {
    label: "ADR",
    value: (p) => p.adr,
    digits: 1,
    desc: "Dano médio por ronda",
  },
  {
    label: "KAST",
    value: (p) => p.kast,
    digits: 1,
    suffix: "%",
    desc: "Rondas com kill, assistência, sobrevivência ou trade",
  },
  { label: "KPR", value: (p) => p.kpr, digits: 2, desc: "Kills por ronda" },
  {
    label: "DPR",
    value: (p) => p.dpr,
    digits: 2,
    desc: "Mortes por ronda",
    low: true,
  },
  {
    label: "Impact",
    value: (p) => p.impact,
    digits: 2,
    desc: "Impacto do jogador",
  },
  { label: "Preço", value: (p) => p.price },
];
const fantasy: Metric[] = [
  general[7],
  { label: "Escolhas", value: (p) => p.pickCount },
  { label: "Pick %", value: (p) => p.pickPct, suffix: "%", digits: 1 },
  { label: "Projeção", value: (p) => p.expectedPoints, digits: 1 },
  {
    label: "Pontos",
    value: (p) => (p.history.length ? p.fantasyPointsTotal : null),
  },
];
const sum =
  (
    field:
      | "kills"
      | "deaths"
      | "assists"
      | "openingKills"
      | "awpKills"
      | "multiKills"
      | "clutches"
      | "flashAssists",
  ) =>
  (p: Player) =>
    p.history.length &&
    !p.history.some((h) =>
      h.stat.roleMetrics?.unavailable?.includes(
        field === "clutches"
          ? "clutchesWon"
          : field === "openingKills"
            ? "firstKills"
            : field,
      ),
    )
      ? p.history.reduce((n, h) => n + h.stat[field], 0)
      : null;
const combat: Metric[] = [
  { label: "Jogos", value: (p) => p.history.length },
  { label: "Kills", value: sum("kills") },
  { label: "Mortes", value: sum("deaths"), low: true },
  { label: "Assist.", value: sum("assists") },
  { label: "Flash", value: sum("flashAssists") },
  { label: "Aberturas", value: sum("openingKills") },
  { label: "AWP", value: sum("awpKills") },
  { label: "Faca", value: p=>countKnives(p.history), desc:"Eliminações à faca nos mapas com armas registadas" },
  { label: "Multi", value: sum("multiKills") },
  { label: "Clutches", value: sum("clutches") },
];
function duels(p: Player) {
  return p.history.flatMap((h) =>
    h.stat.roleMetrics?.duels ? [h.stat.roleMetrics.duels] : [],
  );
}
const sumList = (values: number[]) => values.reduce((a, b) => a + b, 0);
const splits: Metric[] = Array.from({ length: 5 }, (_, i) => ({
  label: `1v${i + 1}`,
  desc: `Vitórias contra ${i + 1} adversário(s)`,
  value: (p) =>
    duels(p).length ? sumList(duels(p).map((d) => d.wins[i])) : null,
}));
const clutch: Metric[] = [
  { label: "Ganhos", value: sum("clutches") },
  ...splits,
  {
    label: "Tentativas",
    value: (p) => {
      const d = duels(p);
      return d.length && d.every((x) => x.attempts)
        ? sumList(d.flatMap((x) => x.attempts!))
        : null;
    },
  },
  {
    label: "Sucesso",
    suffix: "%",
    value: (p) => {
      const n = clutch[6].value(p);
      return n ? (100 * sumList(duels(p).flatMap((x) => x.wins))) / n : null;
    },
  },
];
function DuelGrid({ data }: { data: import("@/lib/round-analysis").Duels }) {
  return (
    <div className="duel-grid">
      {data.wins.map((v, i) => (
        <div key={i}>
          1v{i + 1}
          <b className={v ? "positive" : ""}>
            {v}
            {data.attempts ? ` / ${data.attempts[i]}` : ""}
          </b>
        </div>
      ))}
    </div>
  );
}
const tabs = [
  { label: "Visão geral", icon: ChartNoAxesColumn, cols: general },
  { label: "Combate", icon: Swords, cols: combat },
  { label: "Fantasy", icon: Trophy, cols: fantasy },
  { label: "Roles", icon: Crosshair, cols: general },
  { label: "Boosters", icon: Rocket, cols: general },
  { label: "Clutches", icon: Target, cols: clutch },
];
const leaders = [
  { m: general[0], label: "Melhor rating", icon: Trophy },
  { m: general[2], label: "Maior ADR", icon: Crosshair },
  { m: general[3], label: "Melhor KAST", icon: ShieldCheck },
];
function format(m: Metric, p: Player) {
  const n = m.value(p);
  return n === null
    ? "—"
    : m.label === "Preço"
      ? formatPriceShort(n)
      : n.toFixed(m.digits || 0) + (m.suffix || "");
}
function Flag({ p }: { p: Player }) {
  return (
    <span
      title={getCountryName(p.country)}
      className={"fi fi-" + p.country.toLowerCase()}
    />
  );
}
function Portrait({ p }: { p: Player }) {
  const url = getPlayerPhoto(p);
  return url ? (
    <img className="portrait" alt="" src={url} />
  ) : (
    <UserRound className="portrait" />
  );
}
function Team({ p }: { p: Player }) {
  return (
    <span className="pv-team">
      {TEAM_LOGOS[p.teamCode] && (
        <img alt="" src={"/images/teams/" + TEAM_LOGOS[p.teamCode] + ".png"} />
      )}
      {p.teamName}
    </span>
  );
}
function overlayTitle(p: Player) {
  return (
    <div className="pv-bio">
      <Portrait p={p} />
      <div>
        <h2>
          <Flag p={p} /> {p.nickname}
        </h2>
        <p>
          {p.fullName} · {p.primaryRole}
        </p>
        <Team p={p} />
      </div>
    </div>
  );
}
function History({ p }: { p: Player }) {
  return p.history.length ? (
    <>
      {p.history.map(({ match: m, stat: s, maps }) => {
        const a = m.teamAId === p.teamId;
        return (
          <article key={m.id}>
            <p>
              {s.roleMetrics?.source === "demo"
                ? "Demonstração"
                : s.roleMetrics?.source === "cito"
                  ? "Cito API"
                  : "Importação local"}
            </p>
            <strong>
              {m.mapName || "BO" + m.bestOf} · vs{" "}
              {(a ? m.teamB : m.teamA)?.name ?? m.teamBLabel} · {a ? m.scoreA : m.scoreB}–
              {a ? m.scoreB : m.scoreA}
            </strong>
            <p>
              {m.scheduledAt} · {m.stage}
            </p>
            <div className="pv-metrics">
              {Object.entries({
                "K / D / A": `${s.kills} / ${s.deaths} / ${s.assists}`,
                Rating: s.rating.toFixed(2),
                ADR: s.roleMetrics?.unavailable?.includes("adr")?"—":s.adr.toFixed(1),
                KAST: s.roleMetrics?.unavailable?.includes("kast")?"—":s.kast.toFixed(1) + "%",
                AWP: s.roleMetrics?.unavailable?.includes("awpKills")
                  ? "—"
                  : s.awpKills,
                "Flash assists": s.roleMetrics?.unavailable?.includes(
                  "flashAssists",
                )
                  ? "—"
                  : s.flashAssists,
                Aberturas: s.openingKills,
                Clutches: s.roleMetrics?.unavailable?.includes("clutchesWon")
                  ? "—"
                  : s.clutches,
                Multikills: s.roleMetrics?.unavailable?.includes("multiKills")
                  ? "—"
                  : s.multiKills,
                "Pontos base": m.id<0?"—":s.baseFantasyPoints,
                Faca: countKnives([{match:m,stat:s,maps}])??"—",
                Headshots: s.roleMetrics?.headshots ?? "—",
                "Rating T / CT": `${s.roleMetrics?.tRating ?? "—"} / ${s.roleMetrics?.ctRating ?? "—"}`,
              }).map(([k, v]) => (
                <div key={k}>
                  {k}
                  <b>{v}</b>
                </div>
              ))}
            </div>
            {s.roleMetrics?.duels && (
              <>
                <p>
                  Clutches ganhos
                  {s.roleMetrics.duels.attempts ? " / tentativas" : ""}
                </p>
                <DuelGrid data={s.roleMetrics.duels} />
              </>
            )}
            {maps.map((map) => (
              <div key={map.id}>
                <p>
                  {map.mapName} · {map.roundsPlayed} rondas · {map.kills}/
                  {map.deaths}/{map.assists} K/D/A · {s.roleMetrics?.unavailable?.includes("headshots")?"—":map.headshots} HS ·{" "}
                  {s.roleMetrics?.unavailable?.includes("kast")?"—":map.kastRounds} rondas KAST
                </p>
                {maps.length > 1 &&
                  s.roleMetrics?.mapDetails?.[map.mapNumber]?.duels && (
                    <DuelGrid
                      data={s.roleMetrics.mapDetails[map.mapNumber].duels!}
                    />
                  )}
              </div>
            ))}
          </article>
        );
      })}
    </>
  ) : (
    <p>Ainda não há resultados individuais registados para {p.nickname}.</p>
  );
}
function Rates({ p, roles }: { p: Player; roles: boolean }) {
  const history = p.history.slice(0, 5);
  const rr = buildRoleRates(history),
    br = buildBoosterRates(history);
  return (
    <>
      <p>
        Últimos {history.length} jogos com estatísticas (máx. 5).{" "}
        {roles
          ? "Sucesso = bónus maior ou menor."
          : "Ativação em pelo menos um mapa."}{" "}
        — indica dados insuficientes.
      </p>
      {(roles ? analysisRoles : FANTASY_BOOSTERS).map((item) => {
        const role = rr[item.id],
          booster = br[item.id];
        const pct = roles ? role.successPct : booster.pct;
        return (
          <div className="pv-rate" key={item.id}>
            <div>
              <strong>{item.label}</strong>
              {history.length > 0 && (
                <details className="rate-details">
                  <summary>Detalhe por jogo</summary>
                  {history.map((h) => {
                    const res = roles
                      ? buildRoleResults(h.stat, h.match)[item.id]
                      : null;
                    const boost = buildBoosterRates([h])[item.id];
                    const opp =
                      h.match.teamAId === p.teamId
                        ? h.match.teamB
                        : h.match.teamA;
                    return (
                      <p key={h.match.id}>
                        vs {opp?.name ?? h.match.teamBLabel} ·{" "}
                        {h.match.mapName || "BO" + h.match.bestOf} ·{" "}
                        {res
                          ? `${res.reason} · ${res.points} pts`
                          : boost.pct == null
                            ? "Sem dados"
                            : boost.triggered
                              ? "Ativou · +5 pts"
                              : "Não ativou · 0 pts"}
                      </p>
                    );
                  })}
                </details>
              )}
              <p>
                {"description" in item
                  ? item.description
                  : `+5: ${item.majorRule} · +2: ${item.minorRule}`}
              </p>
            </div>
            <b>
              {pct === null ? "—" : `${pct}%`}
              <small>
                {pct !== null &&
                  (roles
                    ? `${role.major + role.minor}/${role.sample}`
                    : `${booster.triggered}/${booster.sample}`)}
              </small>
            </b>
          </div>
        );
      })}
    </>
  );
}
function Modal({
  players,
  first,
  compare,
  close,
  start,
}: {
  players: Player[];
  first: Player;
  compare: boolean;
  close: () => void;
  start: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState(0);
  const [a, setA] = useState(first);
  const [b, setB] = useState(players.find((x) => x.id !== first.id) || first);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      d.close();
    };
  }, []);
  return (
    <dialog
      className="pv-dialog"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <button className="pv-close" aria-label="Fechar" onClick={close}>
          <X size={21} />
        </button>
        {compare ? (
          <>
            <h2>Comparar jogadores</h2>
            <div className="pv-pair">
              {[a, b].map((player, i) => (
                <div key={i}>
                  <Portrait p={player} />
                  <select
                    aria-label={"Jogador " + (i + 1)}
                    value={player.id}
                    onChange={(e) =>
                      (i ? setB : setA)(
                        players.find((x) => x.id === +e.target.value)!,
                      )
                    }
                  >
                    {players.map((x) => (
                      <option
                        key={x.id}
                        disabled={x.id === (i ? a : b).id}
                        value={x.id}
                      >
                        {x.nickname} · {x.teamCode}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            {[
              ...general,
              ...combat,
              ...clutch.slice(1),
              ...fantasy.slice(1),
            ].map((m) => {
              const x = m.value(a),
                y = m.value(b),
                diff =
                  x === null || y === null ? 0 : (x - y) * (m.low ? -1 : 1);
              return (
                <div className="pv-versus" key={m.label}>
                  <b className={diff > 0 ? "positive" : ""}>{format(m, a)}</b>
                  {m.label}
                  <b className={diff < 0 ? "positive" : ""}>{format(m, b)}</b>
                </div>
              );
            })}
          </>
        ) : (
          <>
            {overlayTitle(a)}
            <div className="pv-tabs">
              {["Perfil", "Jogos", "Roles", "Boosters"].map((s, i) => (
                <button
                  key={s}
                  className={tab === i ? "active" : ""}
                  onClick={() => setTab(i)}
                >
                  {s}
                </button>
              ))}
            </div>
            {tab === 0 ? (
              <>
                <div className="pv-metrics">
                  {[...general, ...fantasy.slice(1)].map((m) => (
                    <div key={m.label} title={m.desc}>
                      {m.label}
                      <b>{format(m, a)}</b>
                    </div>
                  ))}
                </div>
                <h3>Combate no torneio</h3>
                <div className="pv-metrics">
                  {[...combat, ...splits].map((m) => (
                    <div key={m.label}>
                      {m.label}
                      <b>{format(m, a)}</b>
                    </div>
                  ))}
                </div>
                <button className="pv-button primary" onClick={start}>
                  <ArrowLeftRight size={16} />
                  Comparar jogadores
                </button>
              </>
            ) : tab === 1 ? (
              <History p={a} />
            ) : (
              <Rates p={a} roles={tab === 2} />
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
export function PowerView({
  players,
  initialUser,
  title,
}: {
  players: Player[];
  initialUser: UserDTO | null;
  title: string;
}) {
  const auth = useSession(initialUser);
  const [query, search] = useState(""),
    [team, setTeam] = useState(""),
    [role, setRole] = useState(""),
    [tab, setTab] = useState(0),
    [order, setOrder] = useState(0),
    [desc, setDesc] = useState(true),
    [fav, onlyFav] = useState(false),
    [stars, save] = useState<number[]>([]),
    [selected, select] = useState<Player | null>(null),
    [compare, setCompare] = useState(false),
    [info, setInfo] = useState(false);
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem("imperium-favs") || "[]");
      if (Array.isArray(list)) save(list);
    } catch {}
  }, []);
  function toggle(id: number) {
    const next = stars.includes(id)
      ? stars.filter((n) => n !== id)
      : [...stars, id];
    save(next);
    try {
      localStorage.setItem("imperium-favs", JSON.stringify(next));
    } catch {}
  }
  function show(p: Player, c = false) {
    select(p);
    setCompare(c);
  }
  const [criterion, choose] = useState("Main AWP");
  const rates = useMemo(
    () =>
      new Map(
        players.map((player) => {
          const history = player.history.slice(0, 5);
          return [
            player.id,
            {
              roles: buildRoleRates(history),
              boosters: buildBoosterRates(history),
            },
          ];
        }),
      ),
    [players],
  );
  const options = tab === 3 ? analysisRoles : FANTASY_BOOSTERS;
  const definition = options.find((item) => item.id === criterion);
  const rr = (p: Player) => rates.get(p.id)!.roles[criterion];
  const br = (p: Player) => rates.get(p.id)!.boosters[criterion];
  const cols: Metric[] =
    tab === 3
      ? [
          { label: "Sucesso", value: (p) => rr(p).successPct, suffix: "%" },
          { label: "Amostra", value: (p) => rr(p).sample || null },
          {
            label: "Maior (+5)",
            value: (p) => (rr(p).sample ? rr(p).major : null),
          },
          {
            label: "Menor (+2)",
            value: (p) => (rr(p).sample ? rr(p).minor : null),
          },
          {
            label: "Penalização",
            value: (p) => (rr(p).sample ? rr(p).penalty : null),
            low: true,
          },
          {
            label: "Pontos",
            value: (p) =>
              rr(p).sample
                ? rr(p).major * 5 + rr(p).minor * 2 - rr(p).penalty * 2
                : null,
          },
          ...(criterion === "classicClutch" ? splits : []),
        ]
      : tab === 4
        ? [
            { label: "Ativação", value: (p) => br(p).pct, suffix: "%" },
            {
              label: "Amostra",
              value: (p) => (br(p).pct === null ? null : br(p).sample),
            },
            {
              label: "Ativações",
              value: (p) => (br(p).pct === null ? null : br(p).triggered),
            },
            {
              label: "Pontos",
              value: (p) => (br(p).pct === null ? null : br(p).triggered * 5),
            },
            ...(criterion === "CLUTCH" ? splits : []),
          ]
        : tabs[tab].cols;
  const sort = cols[order];
  const rows = players
    .filter(
      (p) =>
        (!fav || stars.includes(p.id)) &&
        (!team || team === p.teamName) &&
        (!role || role === p.primaryRole) &&
        `${p.nickname} ${p.fullName} ${p.teamName} ${p.teamCode}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => {
      const x = sort.value(a),
        y = sort.value(b);
      return x === null && y !== null
        ? 1
        : y === null && x !== null
          ? -1
          : ((x ?? 0) - (y ?? 0)) * (desc ? -1 : 1) ||
            b.rating - a.rating ||
            a.nickname.localeCompare(b.nickname);
    });
  function reset() {
    search("");
    setTeam("");
    setRole("");
    onlyFav(false);
  }
  return (
    <div className="pv">
      <TopNav
        user={auth.user}
        onOpenAuth={auth.openAuth}
        onLogout={auth.logout}
      />
      <AuthModal
        open={auth.authOpen}
        initialMode={auth.authMode}
        initialError={auth.authError}
        onClose={auth.closeAuth}
        onSuccess={auth.handleAuthSuccess}
      />
      <main className="pv-wrap">
        <section className="pv-heading">
          <div>
            <h1>
              <Zap size={32} fill="currentColor" />
              Power View
              <button title="Sobre os dados" onClick={() => setInfo(!info)}>
                <Info size={17} />
              </button>
            </h1>
            <p>
              {title} <span>•</span> {players.length} jogadores <span>•</span>{" "}
              {new Set(players.map((p) => p.teamId)).size} equipas
            </p>
          </div>
          <button
            className="pv-button compare"
            onClick={() => show(rows[0] || players[0], true)}
            disabled={!players.length}
          >
            <ArrowLeftRight size={17} />
            Comparar<span> jogadores</span>
          </button>
        </section>
        {info && (
          <aside>
            Dados locais e <a className="underline" href="https://citoapi.com/cs2-dataset/">CS2 Dataset · Cito API</a> (amostra até 28/11/2026, <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), filtrados por jogador e agregados por jogo. Não é um feed oficial da HLTV. A visão geral usa os
            perfis. Combate agrega os últimos 5 jogos terminados com estatísticas
            individuais. Seleciona um jogador para veres o detalhe.
            {general.slice(0, -1).map((m) => (
              <p key={m.label}>
                {m.label} — {m.desc}
              </p>
            ))}
          </aside>
        )}
        <section className="pv-leaders">
          {players.length > 0 &&
            leaders.map(({ m, label, icon: Icon }) => {
              const p = players.reduce((a, b) =>
                m.value(a)! >= m.value(b)! ? a : b,
              );
              return (
                <button className="pv-card" key={label} onClick={() => show(p)}>
                  <img
                    className="crest"
                    src={"/images/teams/" + TEAM_LOGOS[p.teamCode] + ".png"}
                    alt=""
                  />
                  <Portrait p={p} />
                  <div>
                    <strong>
                      <Icon size={17} />
                      {label}
                    </strong>
                    <b>{format(m, p)}</b>
                    <h2>
                      <Flag p={p} />
                      {p.nickname}
                    </h2>
                    <Team p={p} />
                  </div>
                </button>
              );
            })}
        </section>
        <section className="pv-panel">
          <div className="pv-tabs">
            {tabs.map(({ label, icon: Icon }, i) => (
              <button
                key={label}
                className={tab === i ? "active" : ""}
                onClick={() => {
                  setTab(i);
                  choose(
                    i === 4 ? "CARRY" : i === 3 ? "Stathunter" : "Main AWP",
                  );
                  setOrder(i === 1 ? 1 : i === 2 ? 4 : 0);
                  setDesc(true);
                }}
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
            <button
              className={fav ? "active" : ""}
              onClick={() => onlyFav(!fav)}
              aria-pressed={fav}
            >
              <Star size={16} fill={fav ? "currentColor" : "none"} />
              Favoritos {stars.length || ""}
            </button>
          </div>
          {tab === 5 && (
            <div className="pv-rules">
              <div>
                <b>Clutches ganhos por situação</b>
                <p>
                  Conta o número de adversários vivos quando o jogador fica
                  sozinho. A taxa usa apenas jogos com tentativas registadas. —
                  indica falta de dados.
                </p>
              </div>
            </div>
          )}
          {(tab === 3 || tab === 4) && definition && (
            <div className="pv-rules">
              <select
                aria-label="Critério"
                value={criterion}
                onChange={(e) => {
                  choose(e.target.value);
                  setOrder(0);
                  setDesc(true);
                }}
              >
                {options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              <div>
                {"description" in definition
                  ? definition.description
                  : `+5: ${definition.majorRule} · +2: ${definition.minorRule}`}
                <p>
                  Simulação dos últimos 5 jogos. — indica ausência de amostra.{" "}
                  {tab === 3 &&
                    (criterion === "classicClutch"
                      ? "Regra clássica: 0 pontos se falhar."
                      : "Regras de referência: −2 pontos se falhar. O torneio atual usa a pontuação clássica.")}
                </p>
              </div>
            </div>
          )}
          <div className="pv-controls">
            <label>
              <Search size={17} />
              <input
                placeholder="Pesquisar jogador..."
                aria-label="Pesquisar jogador"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {[...(["teamName", "primaryRole"] as const)].map((field, i) => (
              <label key={field}>
                {i ? <UserRound size={16} /> : <Users size={16} />}
                <select
                  aria-label={i ? "Função" : "Equipa"}
                  value={i ? role : team}
                  onChange={(e) => (i ? setRole : setTeam)(e.target.value)}
                >
                  <option value="">
                    {i ? "Todas as funções" : "Todas as equipas"}
                  </option>
                  {Array.from(new Set(players.map((p) => p[field])))
                    .sort()
                    .map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                </select>
                <ChevronDown size={15} />
              </label>
            ))}
            {(query || team || role || fav) && (
              <button title="Limpar filtros" onClick={reset}>
                <RotateCcw size={16} />
              </button>
            )}
            <span>
              {tab !== 0 &&
              players.some((p) =>
                p.history.some((h) => h.stat.roleMetrics?.source === "demo"),
              )
                ? "Inclui exemplos · "
                : ""}
              {rows.length} jogadores
            </span>
          </div>
          {(tab === 3 || tab === 4) &&
            !rows.some((p) => cols[0].value(p) !== null) &&
            rows.length > 0 && (
              <div className="pv-empty">
                Não há dados suficientes para avaliar {definition?.label}.
                Seleciona outro critério.
              </div>
            )}
          <div className="pv-scroll">
            <table>
              <thead>
                <tr>
                  <th></th>
                  <th>#</th>
                  <th>Jogador</th>
                  <th>Equipa</th>
                  {cols.map((m, i) => (
                    <th key={m.label} className={order === i ? "sorted" : ""}>
                      <button
                        title={m.desc || m.label}
                        onClick={() => {
                          setOrder(i);
                          setDesc(i === order ? !desc : !m.low);
                        }}
                      >
                        {m.label}
                        {order === i &&
                          (desc ? (
                            <ArrowDown size={14} />
                          ) : (
                            <ArrowUp size={14} />
                          ))}
                      </button>
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((p, index) => (
                  <tr key={p.id} onClick={() => show(p)}>
                    <td>
                      <button
                        className={stars.includes(p.id) ? "starred" : ""}
                        aria-label={"Favorito " + p.nickname}
                        aria-pressed={stars.includes(p.id)}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggle(p.id);
                        }}
                      >
                        <Star
                          size={16}
                          fill={stars.includes(p.id) ? "currentColor" : "none"}
                        />
                      </button>
                    </td>
                    <td>{index + 1}</td>
                    <td>
                      <button>
                        <span className="pv-avatar">
                          <Portrait p={p} />
                        </span>
                        <Flag p={p} />
                        <b>{p.nickname}</b>
                      </button>
                    </td>
                    <td>
                      <Team p={p} />
                    </td>
                    {cols.map((m) => (
                      <td key={m.label}>
                        {m.label === "Rating" ? (
                          <b
                            className={
                              "rating " +
                              (p.rating >= 1.1
                                ? "high"
                                : p.rating < 1
                                  ? "low"
                                  : "")
                            }
                          >
                            {format(m, p)}
                          </b>
                        ) : (
                          format(m, p)
                        )}
                      </td>
                    ))}
                    <td>
                      <ChevronRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <div className="pv-empty">
              {fav && !stars.length
                ? "Marca a estrela junto ao nome de um jogador para o adicionares aos favoritos."
                : "Nenhum jogador encontrado."}
              <button onClick={reset}>Limpar filtros</button>
            </div>
          )}
        </section>
        <footer>
          ImperiumTV Fantasy · Dados de referência e jogos de exemplo. Sem
          ligação oficial à HLTV.
        </footer>
      </main>
      {selected && (
        <Modal
          players={players}
          first={selected}
          compare={compare}
          start={() => setCompare(true)}
          close={() => select(null)}
        />
      )}
    </div>
  );
}
