import type { CitoParsedMap, CitoParsedMapPlayer } from "./match-stats";

export type Duels = { wins: number[]; attempts?: number[] };
export type Extra = {
  duels?: Duels;
  clutchesWon?: number;
  multiKills?: number;
  awpKills?: number;
  tradeKills?: number;
  tradedDeaths?: number;
  savedLostRounds?: number;
  knifeKills?: number;
  zeusKills?: number;
  shotgunKills?: number;
  smgKills?: number;
  grenadeKills?: number;
  quadRounds?: number;
  flashAssists?: number;
  damageAssists?: number;
  bestPistolRound?: boolean;
  supportRounds?: number;
  tRating?: number;
  ctRating?: number;
};
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const zeros = () => [0, 0, 0, 0, 0];
export function readExtra(row: Obj): Extra {
  const x: Extra = {};
  for (const key of [
    "multiKills",
    "awpKills",
    "tradeKills",
    "tradedDeaths",
    "savedLostRounds",
    "knifeKills",
    "zeusKills",
    "shotgunKills",
    "smgKills",
    "grenadeKills",
    "quadRounds",
    "flashAssists",
    "damageAssists",
    "supportRounds",
    "tRating",
    "ctRating",
  ] as const) {
    const v = row[key];
    if (
      typeof v === "number" &&
      v >= 0 &&
      (key.endsWith("Rating") ? v <= 10 : Number.isInteger(v) && v <= 127)
    )
      x[key] = v;
  }
  if (typeof row.bestPistolRound === "boolean")
    x.bestPistolRound = row.bestPistolRound;
  const wins = zeros().map(
    (_, i) =>
      row[`clutches1v${i + 1}`] ??
      obj(row.clutches)[`1v${i + 1}`] ??
      obj(row.clutches)[`1vs${i + 1}`],
  );
  if (
    wins.every(
      (v): v is number =>
        typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 127,
    )
  )
    x.duels = { wins };
  const total =
    x.duels?.wins.reduce((a, b) => a + b, 0) ?? row.clutchesWon ?? row.clutches;
  if (
    typeof total === "number" &&
    Number.isInteger(total) &&
    total >= 0 &&
    total <= 127
  )
    x.clutchesWon = total;
  return x;
}

// Only publish derived counts from complete timelines, never from locked/partial rounds.
export function analyseRounds(map: CitoParsedMap, input: unknown): boolean {
  const rounds = obj(input).rounds,
    ps = map.players;
  if (
    !Array.isArray(rounds) ||
    rounds.length !== map.roundsPlayed ||
    ps.length !== 10 ||
    new Set(ps.map((p) => p.teamName)).size !== 2 ||
    ps.filter((p) => p.teamName === ps[0].teamName).length !== 5
  )
    return false;
  const find = (raw: unknown) => {
    const a = obj(raw);
    return ps.find(
      (p) =>
        (p.sourceId && p.sourceId === (a.playerId ?? a.id ?? raw)) ||
        p.playerName === (a.playerName ?? a.nickname ?? a.name ?? raw),
    );
  };
  const results = ps.map(() => ({
    wins: zeros(),
    attempts: zeros(),
    clutchesWon: 0,
    tradeKills: 0,
    tradedDeaths: 0,
    awpKills: 0,
    multiKills: 0,
    quadRounds: 0,
    savedLostRounds: 0,
    knifeKills: 0,
    zeusKills: 0,
    smgKills: 0,
    shotgunKills: 0,
    grenadeKills: 0,
    bestPistolRound: false,
    kills: 0,
    deaths: 0,
    supportRounds: 0,
    assists: 0,
    flashAssists: 0,
  }));
  const out = (p: CitoParsedMapPlayer) => results[ps.indexOf(p)];
  let trades = true,
    weapons = true,
    assists = true,
    flashKnown = true;
  const seen = new Set<number>();
  for (const raw of rounds) {
    const r = obj(raw),
      n = Number(r.round);
    const winner = ps.find(
      (p) =>
        (p.sourceTeamId && p.sourceTeamId === r.winnerTeamId) ||
        p.teamName === r.winnerTeamName,
    )?.teamName;
    if (
      !winner ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > rounds.length ||
      seen.has(n) ||
      r.eventsLocked ||
      !Array.isArray(r.events)
    )
      return false;
    seen.add(n);
    const events = r.events
      .map(obj)
      .filter((e) => e.type === "kill")
      .sort((a, b) => Number(a.tick) - Number(b.tick));
    if (
      !events.length ||
      (typeof r.killCount === "number" && r.killCount !== events.length)
    )
      return false;
    const alive = new Set(ps),
      clutch = new Set<string>(),
      victims = new Map<CitoParsedMapPlayer, CitoParsedMapPlayer>();
    const support = new Set<CitoParsedMapPlayer>();
    const round = ps.map(() => ({ k: 0, a: 0, d: 0 }));
    for (const e of events) {
      const killer = find(e.actor),
        dead = find(e.target),
        helper = find(e.assister);
      if (!dead || !alive.delete(dead)) return false;
      out(dead).deaths++;
      round[ps.indexOf(dead)].d++;
      if (killer && killer.teamName !== dead.teamName) {
        const stats = out(killer);
        stats.kills++;
        round[ps.indexOf(killer)].k++;
        if (helper) {
          round[ps.indexOf(helper)].a++;
          out(helper).assists++;
          support.add(helper);
          const flash =
            e.flashAssist ??
            obj(e.details).flashAssist ??
            obj(e.details).assistedFlash;
          if (typeof flash !== "boolean") flashKnown = false;
          else if (flash) out(helper).flashAssists++;
        }
        if (!("assister" in e)) assists = false;
        if (typeof e.tradeKill !== "boolean") trades = false;
        if (e.tradeKill) {
          stats.tradeKills++;
          const previous = victims.get(dead);
          if (previous) {
            out(previous).tradedDeaths++;
            support.add(previous);
          } else trades = false;
        }
        victims.set(killer, dead);
        const weapon = e.weapon ?? obj(e.details).weapon;
        const w = String(typeof weapon === 'string' ? weapon : obj(weapon).name ?? obj(weapon).id ?? '')
          .toLowerCase()
          .replace(/^weapon_/, "")
          .replace(/[^a-z0-9]/g, "");
        if (!w || w === "unknown") weapons = false;
        if (w === "awp") stats.awpKills++;
        if (/^(mp9|mp7|mp5sd|mac10|p90|ump45|bizon|ppbizon)$/.test(w))
          stats.smgKills++;
        if (/^(nova|xm1014|mag7|sawedoff)$/.test(w)) stats.shotgunKills++;
        if (/knife|bayonet|karambit|kukri|stiletto|butterfly|ursus|navaja|shadowdaggers|talon|falchion|bowie|gutknife|huntsman/.test(w)) stats.knifeKills++;
        if (/zeus|taser/.test(w)) stats.zeusKills++;
        if (/^(hegrenade|highexplosivegrenade)$/.test(w)) stats.grenadeKills++;
      }
      const remaining = [...alive].filter((p) => p.teamName === dead.teamName);
      if (
        remaining.length === 1 &&
        alive.size > 1 &&
        !clutch.has(dead.teamName)
      ) {
        clutch.add(dead.teamName);
        const last = out(remaining[0]);
        const index = alive.size - 2;
        last.attempts[index]++;
        if (dead.teamName === winner) {
          last.wins[index]++;
          last.clutchesWon++;
        }
      }
    }
    const ranks = round.map((s) => s.k * 100 + s.a * 2 - s.d);
    ps.forEach((p, i) => {
      const s = out(p);
      if (alive.has(p) || support.has(p)) s.supportRounds++;
      if (round[i].k >= 2) s.multiKills++;
      if (round[i].k >= 4) s.quadRounds++;
      if (alive.has(p) && p.teamName !== winner) s.savedLostRounds++;
      if ((n === 1 || n === 13) && ranks[i] === Math.max(...ranks))
        s.bestPistolRound = true;
    });
  }
  if (
    ps.some(
      (p, i) => results[i].kills !== p.kills || results[i].deaths !== p.deaths,
    )
  )
    return false;
  if (ps.some((p, i) => p.assists !== results[i].assists)) assists = false;
  ps.forEach((p, i) => {
    const {
      wins,
      attempts,
      clutchesWon,
      tradeKills,
      tradedDeaths,
      awpKills,
      multiKills,
      quadRounds,
      savedLostRounds,
      knifeKills,
      zeusKills,
      smgKills,
      shotgunKills,
      grenadeKills,
      bestPistolRound,
    } = results[i];
    if (assists && trades) p.extra.supportRounds ??= results[i].supportRounds;
    if (assists && flashKnown) {
      p.extra.flashAssists ??= results[i].flashAssists;
      p.flashAssists = p.extra.flashAssists;
    }
    if (p.extra.flashAssists !== undefined && p.assists >= p.extra.flashAssists)
      p.extra.damageAssists ??= p.assists - p.extra.flashAssists;
    p.extra = {
      ...p.extra,
      duels: { wins, attempts },
      clutchesWon,
      multiKills,
      quadRounds,
      savedLostRounds,
      ...(assists ? { bestPistolRound } : {}),
      ...(trades ? { tradeKills, tradedDeaths } : {}),
      ...(weapons
        ? {
            awpKills,
            knifeKills,
            zeusKills,
            smgKills,
            shotgunKills,
            grenadeKills,
          }
        : {}),
    };
    p.clutches = clutchesWon;
    p.multiKills = multiKills;
  });
  return true;
}
