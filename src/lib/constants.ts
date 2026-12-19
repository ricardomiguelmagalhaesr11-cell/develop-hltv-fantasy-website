export interface FantasyRoleDef {
  id: string;
  label: string;
  short: string;
  majorRule: string;
  minorRule: string;
  bestFor: string;
  hltvId: number;
}

export const ROLE_POINTS = { major: 5, minor: 2, penalty: -2 } as const;

const HLTV_ROLE_DEFINITIONS = [
  [0, "Main AWP", "AWP", "AWPer", "> 0,35 kills com AWP/ronda", "≥ 0,20 kills com AWP/ronda"],
  [1, "Support", "SUP", "Support", "> 25% de rondas com assistência, sobrevivência ou trade sofrido", "≥ 17% de rondas com assistência, sobrevivência ou trade sofrido"],
  [2, "Attacker", "ATK", "Rifler", "Rating T > 1,30", "Rating T ≥ 0,90"],
  [5, "Leader", "LDR", "IGL", "Vence sem perder mapas (Bo3/Bo5) ou no tempo regulamentar (Bo1)", "Vence com mapas perdidos (Bo3/Bo5) ou no prolongamento (Bo1)"],
  [6, "Stathunter", "STH", "Rifler", "Rating > 1,30", "Rating ≥ 1,00"],
  [7, "Entry Fragger", "ENT", "Entry", "> 0,15 primeiras kills/ronda", "≥ 0,08 primeiras kills/ronda"],
  [8, "Camper", "CMP", "Lurker", "< 0,55 mortes/ronda", "≤ 0,65 mortes/ronda"],
  [9, "Defender", "DEF", "Support", "Rating CT > 1,35", "Rating CT ≥ 1,00"],
  [10, "HS Machine", "HS", "Rifler", "> 60% de headshots", "≥ 50% de headshots"],
  [11, "Noob", "NB", "", "Rating < 0,85", "Rating ≤ 1,12"],
  [12, "Multi Fragger", "MF", "Rifler", "> 20% de rondas com mais de uma kill", "≥ 14% de rondas com mais de uma kill"],
  [13, "Eco Friendly", "ECO", "Rifler", "> 0,07 kills com SMG ou shotgun/ronda", "≥ 0,02 kills com SMG ou shotgun/ronda"],
] as const;

export const FANTASY_ROLES: FantasyRoleDef[] = HLTV_ROLE_DEFINITIONS.map(
  ([hltvId, id, short, bestFor, majorRule, minorRule]) => ({
    hltvId, id, label: id, short, bestFor, majorRule, minorRule,
  })
);

export function usesLegacyFantasyRoles(eventHltvId: number): boolean {
  return eventHltvId === 9481;
}

export function getFantasyRole(roleId: string): FantasyRoleDef | undefined {
  return FANTASY_ROLES.find((role) => role.id === roleId);
}

export const BOOSTER_POINTS = 5;

export interface BoosterDef {
  id: string;
  hltvId: number;
  label: string;
  description: string;
  badgeColor: string;
  points: number;
}

export const FANTASY_BOOSTERS: BoosterDef[] = [
  {
    id: "BEST_PISTOL_ROUND",
    hltvId: 2,
    label: "Best pistol round",
    description: "É o melhor numa pistol round (round 1 ou 13) por kills, depois assists e depois menos deaths.",
    badgeColor: "#e5a93c",
    points: BOOSTER_POINTS,
  },
  {
    id: "BOTTOM_OF_SCOREBOARD",
    hltvId: 3,
    label: "Bottom of scoreboard",
    description: "Termina no fundo do scoreboard do mapa por kills, depois assists e depois deaths.",
    badgeColor: "#7d8b96",
    points: BOOSTER_POINTS,
  },
  {
    id: "CLUTCH",
    hltvId: 5,
    label: "Clutch",
    description: "Ganha um clutch 1v2, 1v3, 1v4 ou 1v5 num mapa.",
    badgeColor: "#9c6ade",
    points: BOOSTER_POINTS,
  },
  {
    id: "TOP_OF_SCOREBOARD",
    hltvId: 8,
    label: "Top of scoreboard",
    description: "Termina no topo do scoreboard do mapa por kills, depois assists e depois deaths.",
    badgeColor: "#4caf50",
    points: BOOSTER_POINTS,
  },
  {
    id: "AVENGER",
    hltvId: 9,
    label: "Avenger",
    description: "Faz 4 ou mais trade kills num mapa.",
    badgeColor: "#d9534f",
    points: BOOSTER_POINTS,
  },
  {
    id: "BAIT",
    hltvId: 13,
    label: "Bait",
    description: "É trocado 4 ou mais vezes num mapa.",
    badgeColor: "#c98552",
    points: BOOSTER_POINTS,
  },
  {
    id: "RAMBO",
    hltvId: 16,
    label: "Rambo",
    description: "Faz uma kill com faca, Zeus ou shotgun num mapa.",
    badgeColor: "#e07b39",
    points: BOOSTER_POINTS,
  },
  {
    id: "FLASH",
    hltvId: 18,
    label: "Flash",
    description: "Faz 4 ou mais flash assists num mapa.",
    badgeColor: "#f0c94a",
    points: BOOSTER_POINTS,
  },
  {
    id: "MISTER_CONSISTENT",
    hltvId: 19,
    label: "Mister/Miss consistent",
    description: "Termina com KAST de 85% ou mais num mapa.",
    badgeColor: "#38b2ac",
    points: BOOSTER_POINTS,
  },
  {
    id: "KOBE",
    hltvId: 20,
    label: "Kobe",
    description: "Faz 1 ou mais kills com granada num mapa.",
    badgeColor: "#f18a84",
    points: BOOSTER_POINTS,
  },
  {
    id: "SAVER",
    hltvId: 21,
    label: "Saver",
    description: "Sobrevive em 3 ou mais rounds perdidos num mapa.",
    badgeColor: "#4b8bc7",
    points: BOOSTER_POINTS,
  },
  {
    id: "ASSIST",
    hltvId: 22,
    label: "Assist",
    description: "Faz 4 ou mais damage assists num mapa.",
    badgeColor: "#5ba8d6",
    points: BOOSTER_POINTS,
  },
  {
    id: "AIM_BOT",
    hltvId: 23,
    label: "Aim bot",
    description: "Tem a maior percentagem de headshots num mapa.",
    badgeColor: "#ef6f6c",
    points: BOOSTER_POINTS,
  },
  {
    id: "QUAD",
    hltvId: 26,
    label: "Quad",
    description: "Faz uma quad kill (4 ou mais kills numa round) num mapa.",
    badgeColor: "#d98b3f",
    points: BOOSTER_POINTS,
  },
  {
    id: "CARRY",
    hltvId: 27,
    label: "Carry",
    description: "Faz 20 ou mais kills num mapa.",
    badgeColor: "#58a6dd",
    points: BOOSTER_POINTS,
  },
  {
    id: "CANNON_FODDER",
    hltvId: 28,
    label: "Cannon fodder",
    description: "Sobrevive a 5 rounds ou menos num mapa.",
    badgeColor: "#b07a57",
    points: BOOSTER_POINTS,
  },
  {
    id: "FARMER",
    hltvId: 29,
    label: "Farmer",
    description: "Faz 3 ou mais kills com SMG num mapa.",
    badgeColor: "#7fb069",
    points: BOOSTER_POINTS,
  },
  {
    id: "HELLCASE",
    hltvId: 33,
    label: "Hellcase",
    description: "Ganha 5 pontos fáceis com o booster Hellcase.",
    badgeColor: "#a45ee5",
    points: BOOSTER_POINTS,
  },
];

export const PRIZE_DISTRIBUTION = [
  { place: "1º", amount: "$7,623", pct: "54.9%", color: "#e5a93c" },
  { place: "2º", amount: "$3,811", pct: "27.4%", color: "#c0c8d0" },
  { place: "3º", amount: "$1,633", pct: "11.8%", color: "#c98552" },
  { place: "4º", amount: "$817", pct: "5.9%", color: "#929a9e" },
];

export const COUNTRY_META: Record<string, { flag: string; name: string }> = {
  PT: { flag: "🇵🇹", name: "Portugal" },
  DE: { flag: "🇩🇪", name: "Alemanha" },
  US: { flag: "🇺🇸", name: "Estados Unidos" },
  GB: { flag: "🇬🇧", name: "Reino Unido" },
  UA: { flag: "🇺🇦", name: "Ucrânia" },
  ME: { flag: "🇲🇪", name: "Montenegro" },
  TM: { flag: "🇹🇲", name: "Turquemenistão" },
  SK: { flag: "🇸🇰", name: "Eslováquia" },
  IL: { flag: "🇮🇱", name: "Israel" },
  BR: { flag: "🇧🇷", name: "Brasil" },
  RU: { flag: "🇷🇺", name: "Rússia" },
  XK: { flag: "🇽🇰", name: "Kosovo" },
  DK: { flag: "🇩🇰", name: "Dinamarca" },
  PL: { flag: "🇵🇱", name: "Polónia" },
  SE: { flag: "🇸🇪", name: "Suécia" },
  AU: { flag: "🇦🇺", name: "Austrália" },
  RO: { flag: "🇷🇴", name: "Roménia" },
  EU: { flag: "🇪🇺", name: "Europa" },
  NA: { flag: "🌎", name: "América do Norte" },
  WORLD: { flag: "🌐", name: "Internacional" },
};

export function getFlag(code?: string | null): string {
  if (!code) return "🌐";
  return COUNTRY_META[code.toUpperCase()]?.flag ?? "🌐";
}

export function getCountryName(code?: string | null): string {
  if (!code) return "Internacional";
  return COUNTRY_META[code.toUpperCase()]?.name ?? code;
}

export function formatPrice(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(Math.round(amount));
  return `${sign}$${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

export function formatPriceShort(amount: number): string {
  return `$${Math.round(amount / 1000)}k`;
}

export function formatRating(rating: number): string {
  return Number(rating).toFixed(2);
}

export function getRatingClass(rating: number): string {
  if (rating >= 1.15) return "text-[#4caf50] font-bold";
  if (rating >= 1.05) return "text-[#a9d6a9] font-semibold";
  if (rating < 0.95) return "text-[#d9534f] font-bold";
  if (rating < 1.0) return "text-[#e09390]";
  return "text-[#d5d9dc]";
}

export function getPointsClass(pts: number): string {
  if (pts > 0) return "text-[#4caf50]";
  if (pts < 0) return "text-[#d9534f]";
  return "text-[#929a9e]";
}

export function suggestDefaultRole(primaryRole: string, taken: Set<string>): string {
  const match = FANTASY_ROLES.find(
    (r) => r.bestFor.toLowerCase() === primaryRole.toLowerCase() && !taken.has(r.id)
  );
  return match?.id ?? FANTASY_ROLES.find((r) => !taken.has(r.id))?.id ?? FANTASY_ROLES[0].id;
}

export type PlayerTier = "gold" | "silver" | "bronze";

export function getPlayerTier(price: number): PlayerTier {
  if (price >= 215000) return "gold";
  if (price >= 190000) return "silver";
  return "bronze";
}

export const TIER_META: Record<PlayerTier, { label: string; short: string; ring: string; badge: string; text: string; glow: string }> = {
  gold: {
    label: "Ouro",
    short: "GOLD",
    ring: "border-[#d7b45a]",
    badge: "bg-gradient-to-r from-[#b8891f] to-[#e7cb72] text-[#2a1d00] border-[#f3df8a]",
    text: "text-[#f0d77a]",
    glow: "shadow-[0_0_0_1px_rgba(215,180,90,0.35)]",
  },
  silver: {
    label: "Prata",
    short: "SILVER",
    ring: "border-[#9fb2c2]",
    badge: "bg-gradient-to-r from-[#7f95a8] to-[#c8d6df] text-[#17222b] border-[#d8e4ec]",
    text: "text-[#d4dde4]",
    glow: "shadow-[0_0_0_1px_rgba(159,178,194,0.28)]",
  },
  bronze: {
    label: "Bronze",
    short: "BRONZE",
    ring: "border-[#b07a57]",
    badge: "bg-gradient-to-r from-[#8a5a3a] to-[#d19a72] text-[#24140d] border-[#e2b996]",
    text: "text-[#e3b38f]",
    glow: "shadow-[0_0_0_1px_rgba(176,122,87,0.25)]",
  },
};

export const CS2_MAPS = [
  "Anubis",
  "Ancient",
  "Mirage",
  "Inferno",
  "Nuke",
  "Dust2",
  "Train",
  "Overpass",
];

export const MAIN_TOURNAMENT_HLTV_ID = 9481;
