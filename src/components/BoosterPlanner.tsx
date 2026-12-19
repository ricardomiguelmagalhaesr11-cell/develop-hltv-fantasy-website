import { Check, Lock } from "lucide-react";
import { FANTASY_BOOSTERS } from "@/lib/constants";
import type { BoosterAssignmentDTO } from "@/lib/types";
import { BoosterGlyph, boosterShortLabel } from "./BoosterIcon";

interface BoosterChoicesProps {
  assignments: BoosterAssignmentDTO[];
  activeId: string | null;
  currentId?: string;
  onSelect: (boosterId: string) => void;
}

export function BoosterChoices({ assignments, activeId, currentId, onSelect }: BoosterChoicesProps) {
  const assignedById = new Map(assignments.map((assignment) => [assignment.boosterId, assignment]));

  return (
    <section aria-label="Escolher booster" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-sm font-bold text-white">Escolhe um booster</h3>
        <span className="text-xs text-[#a6b9c7]">{assignments.length}/{FANTASY_BOOSTERS.length} atribuídos</span>
      </div>
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-6 lg:grid-cols-4 lg:gap-1.5">
        {FANTASY_BOOSTERS.map((booster) => {
          const assigned = assignedById.get(booster.id);
          const current = booster.id === currentId;
          const active = booster.id === activeId;
          const unavailable = Boolean(assigned && !current);
          const title = unavailable
            ? `${booster.label} — ${assigned?.locked ? "já usado" : "já atribuído"} a ${assigned?.playerNickname}`
            : current ? `${booster.label} — atribuído a este jogo` : booster.label;

          return (
            <button
              key={booster.id}
              type="button"
              aria-label={title}
              aria-pressed={active}
              title={title}
              disabled={unavailable}
              onClick={() => onSelect(booster.id)}
              className={`flex min-w-0 flex-col items-center gap-1 rounded-md border px-0.5 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ed5ff] ${
                active ? "border-[#78c7f4] bg-[#29485d] text-white" : unavailable
                  ? "border-transparent text-[#8a9baa] opacity-55" : "border-transparent text-[#b9cbd7] enabled:hover:border-[#507890] enabled:hover:bg-[#20384a]"
              }`}
            >
              <span className="relative">
                <BoosterGlyph boosterId={booster.id} color={booster.badgeColor} muted={unavailable} />
                {(unavailable || current) && (
                  <span className={`absolute -bottom-0.5 -right-1 rounded-full border border-[#172535] p-0.5 ${current ? "bg-[#2d784e] text-white" : "bg-[#303e4a] text-[#e1e8ed]"}`}>
                    {current ? <Check aria-hidden="true" className="h-3 w-3" /> : <Lock aria-hidden="true" className="h-3 w-3" />}
                  </span>
                )}
              </span>
              <span className="max-w-full break-words text-[10px] leading-tight!">{boosterShortLabel(booster.id, booster.label)}</span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[#a6b9c7]">Cada booster pode ser usado uma vez por torneio.</p>
    </section>
  );
}
