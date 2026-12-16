export interface FantasyRoleDef {
  id: string;
  label: string;
  short: string;
  majorRule: string;
  minorRule: string;
  bestFor: string;
}

export const FANTASY_ROLES: FantasyRoleDef[] = [
  {
    id: "Main AWP",
    label: "Main AWP",
    short: "AWP",
    majorRule: "+5 pts se ≥ 8 AWP kills",
    minorRule: "+2 pts se ≥ 4 AWP kills",
    bestFor: "AWPer",
  },
  {
    id: "Entry Fragger",
    label: "Entry Fragger",
    short: "ENT",
    majorRule: "+5 pts se ≥ 4 opening kills",
    minorRule: "+2 pts se ≥ 2 opening kills",
    bestFor: "Entry",
  },
  {
    id: "Fragger",
    label: "Stattrak / Fragger",
    short: "FRG",
    majorRule: "+5 pts se ADR ≥ 90 ou ≥ 5 multi-kills",
    minorRule: "+2 pts se ADR ≥ 78",
    bestFor: "Rifler",
  },
  {
    id: "Support",
    label: "Support",
    short: "SUP",
    majorRule: "+5 pts se ≥ 6 assists ou ≥ 3 flash assists",
    minorRule: "+2 pts se KAST ≥ 75%",
    bestFor: "Support",
  },
  {
    id: "Clutch",
    label: "Clutch Minister",
    short: "CLT",
    majorRule: "+5 pts se ≥ 1 clutch ganho",
    minorRule: "+2 pts se ≤ 14 deaths e Rating ≥ 1.05",
    bestFor: "Lurker",
  },
  {
    id: "IGL",
    label: "IGL / Leader",
    short: "IGL",
    majorRule: "+5 pts se vitória e Rating ≥ 0.95",
    minorRule: "+2 pts se ≥ 5 assists",
    bestFor: "IGL",
  },
  {
    id: "Lurker",
    label: "Lurker",
    short: "LRK",
    majorRule: "+5 pts se KAST ≥ 78% e ≤ 1 opening kill",
    minorRule: "+2 pts se Rating ≥ 1.10",
    bestFor: "Lurker",
  },
  {
    id: "Defender",
    label: "Site Anchor",
    short: "ANC",
    majorRule: "+5 pts se ≥ 18 kills e ≤ 13 deaths",
    minorRule: "+2 pts se K/D ≥ +3",
    bestFor: "Support",
  },
];

export interface BoosterDef {
  id: string;
  label: string;
  description: string;
  badgeColor: string;
}

export const FANTASY_BOOSTERS: BoosterDef[] = [
  {
    id: "DOUBLE_RATING",
    label: "2× Rating",
    description: "Duplica os pontos de Rating 2.1 no primeiro jogo do jogador (+50% extra).",
    badgeColor: "#e5a93c",
  },
  {
    id: "INSURANCE",
    label: "Seguro 0 Pts",
    description: "Se o jogador terminar negativo num jogo, fica protegido a 0 pts.",
    badgeColor: "#4b8bc7",
  },
  {
    id: "PISTOL_KING",
    label: "Vitória +5",
    description: "Concede +5 pts extra sempre que a equipa do jogador vencer um jogo.",
    badgeColor: "#4caf50",
  },
  {
    id: "UNDERDOG",
    label: "Underdog +6",
    description: "Concede +6 pts se a equipa vencer um adversário com melhor ranking HLTV.",
    badgeColor: "#9c6ade",
  },
  {
    id: "KAST_WALL",
    label: "Muralha KAST",
    description: "Concede +4 pts sempre que o jogador terminar com KAST ≥ 76%.",
    badgeColor: "#38b2ac",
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
  if (match) return match.id;
  const fallback = FANTASY_ROLES.find((r) => !taken.has(r.id));
  return fallback?.id ?? "Fragger";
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
