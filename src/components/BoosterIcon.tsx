import {
  Axe,
  BadgeCheck,
  Bomb,
  Coins,
  Crosshair,
  Dumbbell,
  Flag,
  Footprints,
  Ghost,
  Gift,
  HandMetal,
  HeartPulse,
  Layers,
  LifeBuoy,
  MousePointerClick,
  Radar,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Target,
  Tent,
  TrendingDown,
  TrendingUp,
  Zap,
  type LucideIcon,
} from "lucide-react";

const ROLE_ICONS: Record<number, LucideIcon> = {
  0: Crosshair,
  1: LifeBuoy,
  2: Swords,
  5: Flag,
  6: TrendingUp,
  7: Target,
  8: Tent,
  9: Shield,
  10: Skull,
  11: TrendingDown,
  12: Layers,
  13: Coins,
};

const ROLE_ICON_SIZE = {
  sm: { badge: "h-6 w-6", icon: "h-3.5 w-3.5" },
  md: { badge: "h-12 w-12", icon: "h-6 w-6" },
  lg: { badge: "h-16 w-16", icon: "h-8 w-8" },
};

export function RoleGlyph({ roleId, size = "md" }: { roleId: number; size?: keyof typeof ROLE_ICON_SIZE }) {
  const Icon = ROLE_ICONS[roleId] ?? Shield;
  const shape = "[clip-path:polygon(50%_0%,100%_37%,81%_97%,19%_97%,0%_37%)]";
  const dimensions = ROLE_ICON_SIZE[size];
  return (
    <span aria-hidden="true" className={`relative inline-grid shrink-0 place-items-center bg-[#78bddd] ${shape} ${dimensions.badge}`}>
      <span className={`absolute inset-[2px] bg-linear-to-br from-[#4d6b81] to-[#142632] ${shape}`} />
      <Icon className={`relative mt-0.5 text-[#e4eff6] ${dimensions.icon}`} strokeWidth={2} />
    </span>
  );
}

const BOOSTER_ICONS: Record<string, LucideIcon> = {
  BEST_PISTOL_ROUND: Crosshair,
  BOTTOM_OF_SCOREBOARD: TrendingDown,
  CLUTCH: HeartPulse,
  TOP_OF_SCOREBOARD: TrendingUp,
  AVENGER: Swords,
  BAIT: Footprints,
  RAMBO: Axe,
  FLASH: Sparkles,
  MISTER_CONSISTENT: BadgeCheck,
  KOBE: Bomb,
  SAVER: Shield,
  ASSIST: HandMetal,
  AIM_BOT: Radar,
  QUAD: Skull,
  CARRY: Dumbbell,
  CANNON_FODDER: Ghost,
  FARMER: MousePointerClick,
  HELLCASE: Gift,
};

const BOOSTER_SHORT_LABELS: Record<string, string> = {
  BEST_PISTOL_ROUND: "Pistol",
  BOTTOM_OF_SCOREBOARD: "Bottom",
  CLUTCH: "Clutch",
  TOP_OF_SCOREBOARD: "Top",
  AVENGER: "Avenger",
  BAIT: "Bait",
  RAMBO: "Rambo",
  FLASH: "Flash",
  MISTER_CONSISTENT: "Consistente",
  KOBE: "Kobe",
  SAVER: "Saver",
  ASSIST: "Assist",
  AIM_BOT: "Aim bot",
  QUAD: "Quad",
  CARRY: "Carry",
  CANNON_FODDER: "Cannon fodder",
  FARMER: "Farmer",
  HELLCASE: "Hellcase",
};

const SIZE_CONFIG = {
  xs: { box: "h-5 w-5", icon: "h-3 w-3" },
  sm: { box: "h-7 w-7", icon: "h-3.5 w-3.5" },
  md: { box: "h-10 w-10", icon: "h-5 w-5" },
  lg: { box: "h-12 w-12", icon: "h-6 w-6" },
} as const;

export function boosterShortLabel(boosterId: string, fallback: string): string {
  return BOOSTER_SHORT_LABELS[boosterId] ?? fallback;
}

interface BoosterGlyphProps {
  boosterId: string;
  color: string;
  size?: keyof typeof SIZE_CONFIG;
  muted?: boolean;
  className?: string;
}

export function BoosterGlyph({
  boosterId,
  color,
  size = "md",
  muted = false,
  className = "",
}: BoosterGlyphProps) {
  const Icon = BOOSTER_ICONS[boosterId] ?? Zap;
  const tone = muted ? "#708290" : color;
  const dimensions = SIZE_CONFIG[size];

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border ${dimensions.box} ${className}`}
      style={{
        color: tone,
        borderColor: `${tone}66`,
        backgroundColor: `${tone}1f`,
        boxShadow: muted ? undefined : `0 0 16px ${color}26`,
      }}
    >
      <Icon className={dimensions.icon} strokeWidth={2.4} />
    </span>
  );
}
