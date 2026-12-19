// Portraits are mapped by BOTH team and nickname to avoid showing a different
// person when two players use the same nickname. These are reference images;
// organizers can replace them with an authorized URL in the admin panel.
const PORTRAITS: Record<string, string> = {
  "M80:lake": "lake",
  "M80:slaxz-": "slaxz-",
  "M80:swisher": "swisher",
  "M80:jba": "jba",
  "M80:s1n": "s1n",
  "SAW:story": "story",
  "SAW:ewjerkz": "ewjerkz",
  "SAW:krazy": "krazy",
  "SAW:jayy2s": "jayy2s",
  "SAW:mutiris": "mutiris",
  "WBT:kl1o": "kl1o",
  "WBT:fl1per": "fl1per",
  "WBT:marat2k": "marat2k",
  "WBT:tired73": "tired73",
  "WBT:nxstep": "nxstep",
  "LC:magic": "magic",
  "LC:kiy0o": "kiy0o",
  "LC:amster": "amster",
  "LC:nikitea": "nikitea",
  "LC:tripex17": "tripex17",
  "ZTX:byr9": "byr9",
  "AST:gxx-": "gxx-",
  "AST:cej0t": "cej0t",
  "AST:krad": "krad",
  "AST:swiz": "swiz",
  "AST:boye": "boye",
  "RBLS:arrozdoce": "arrozdoce",
  "RBLS:stadodo": "stadodo",
  "RBLS:shr": "shr",
  "RBLS:aragornn": "aragornn",
  "RBLS:icarus": "icarus",
  "FAM:rafaxf": "rafaxf",
  "FAM:opdust": "opdust",
  "FAM:seabraez": "seabraez",
  "FAM:moretz": "moretz",
  "FAM:snapy": "snapy",
  "BIGA:maden": "maden",
  "BIGA:prosus": "prosus",
  "BIGA:doni": "doni-biga",
  "BIGA:aze": "aze-biga",
  "BIGA:hrdina": "hrdina",
  "ABT:blaze": "blaze",
  "ABT:ruy2k": "ruy2k",
  "ABT:beiranzz": "beiranzz",
  "ABT:hk": "hk",
  "ABT:thozor": "thozor",
  "SF:74lor": "74lor",
  "SF:savage": "savage",
  "SF:miwo": "miwo",
  "SF:7kick": "7kick",
  "SF:zune": "zune",
};

export interface PortraitIdentity {
  nickname: string;
  teamCode: string;
  photoUrl?: string | null;
}

export function getPlayerPhoto(player: PortraitIdentity): string | null {
  if (player.photoUrl) return player.photoUrl;
  const slug = PORTRAITS[`${player.teamCode.toUpperCase()}:${player.nickname.toLowerCase()}`];
  return slug ? `/images/players/${slug}.webp` : null;
}

export const TEAM_LOGOS: Record<string, string> = {
  SAW: "saw",
  M80: "m80",
  WBT: "wbt-academy",
  RBLS: "rbls",
  LC: "lazer-cats",
  AST: "astral",
  ZTX: "zotix",
  SF: "semperfi",
  BIGA: "bigacademy",
  FAM: "famalicao",
  ABT: "abt",
  RVX: "revenix",
  NXT: "next",
};
