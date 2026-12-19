"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Lock, X } from "lucide-react";
import {
  canAssignBooster,
  formatBoosterMatchDate,
  getBoosterOpponent,
  parseMatchStart,
  planBoosterChange,
} from "@/lib/booster-triggers";
import { FANTASY_BOOSTERS } from "@/lib/constants";
import type { BoosterAssignmentDTO, BoosterAssignmentInput, MatchDTO, PlayerDTO } from "@/lib/types";
import { BoosterGlyph } from "./BoosterIcon";
import { BoosterChoices } from "./BoosterPlanner";
import { PlayerPortrait } from "./PlayerPortrait";

import { RosterPower } from "./RosterPower";

interface BoosterPickerProps {
  roster:PlayerDTO[];
  onPlayer:(id:number)=>void;
  player: PlayerDTO;
  matches: MatchDTO[];
  playerIsSaved: boolean;
  isAuthenticated: boolean;
  assignments: BoosterAssignmentDTO[];
  saving: boolean;
  onSave: (assignments: BoosterAssignmentInput[]) => Promise<string | null>;
  onClose: () => void;
  onLogin: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
}

const BOOSTER_STATUS = {
  pending: "Booster atribuído",
  in_progress: "Jogo em curso",
  triggered: "Booster bem-sucedido",
  failed: "Booster falhou",
};

export function PlayerAssignmentDialog({ title, titleId, closeLabel, nickname, onClose, children }: {
  title: string;
  titleId: string;
  closeLabel: string;
  nickname: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    const previousOverflow = document.body.style.overflow;
    node?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      node?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-6xl overflow-y-auto rounded-lg border border-[#42586a] bg-[#162534] p-0 text-[#d7e4ec] shadow-2xl backdrop:bg-black/75"
    >
      <div>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#344a5c] bg-[#162534] px-4 py-3 sm:px-5">
          <h2 id={titleId} className="text-lg font-extrabold text-white">
            {title}
            <span className="ml-2 text-xs font-semibold text-[#a6b9c7] lg:hidden">{nickname}</span>
          </h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-9 w-9 shrink-0 items-center justify-center rounded hover:bg-[#324658] hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="grid min-[900px]:grid-cols-[1.2fr_1fr_1.08fr]">
          {children}
        </div>
      </div>
    </dialog>
  );
}

export function AssignmentPlayerPanel({ player, detail, disabled = false, onPrevious, onNext }: {
  player: PlayerDTO;
  detail?: string;
  disabled?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
}) {
  return (
    <aside className="mb-5 w-full border-b border-[#405667] pb-4">
      <div>
        <PlayerPortrait player={player} fit="cover" className="mx-auto mb-1 h-16 w-16 rounded-full bg-[#172a3d]" />
        <p className="text-lg font-extrabold text-white">{player.nickname}</p>
        <p className="text-xs text-[#c2d2dd]">{player.teamName}{detail && ` · ${detail}`}</p>
        <nav aria-label="Jogadores da equipa" className="mt-3 flex items-center justify-center gap-2 lg:justify-between">
          <button type="button" disabled={!onPrevious || disabled} onClick={onPrevious} className="flex items-center gap-1 rounded px-1 py-1 text-xs hover:text-white disabled:opacity-40">
            <ChevronLeft aria-hidden="true" className="h-4 w-4 shrink-0" /> Anterior
          </button>
          <button type="button" disabled={!onNext || disabled} onClick={onNext} className="flex items-center gap-1 rounded px-1 py-1 text-xs hover:text-white disabled:opacity-40">
            Seguinte <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
          </button>
        </nav>
      </div>
    </aside>
  );
}

function kickoff(match: MatchDTO) {
  const start = parseMatchStart(match.scheduledAt);
  return Number.isFinite(start) ? start : Infinity;
}

export function BoosterPicker({
  roster,onPlayer,player, matches, playerIsSaved, isAuthenticated, assignments, saving,
  onSave, onClose, onLogin, onPrevious, onNext,
}: BoosterPickerProps) {
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(null);
  const playerAssignments = assignments.filter((assignment) => assignment.playerId === player.id);
  const playerMatches = matches
    .filter((match) => match.teamAId === player.teamId || match.teamBId === player.teamId)
    .sort((a, b) => kickoff(a) - kickoff(b) || a.id - b.id);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  useEffect(()=>{setFeedback(null);setSelectedMatchId(null)},[player.id]);
  const match = playerMatches.find((option) => option.id === selectedMatchId)
    ?? playerMatches.find((option) => canAssignBooster(option))
    ?? playerMatches.at(-1);
  const current = playerAssignments.find((assignment) => assignment.matchId === match?.id);
  const booster = FANTASY_BOOSTERS.find((option) => option.id === (previewId ?? current?.boosterId ?? FANTASY_BOOSTERS.find(b=>b.id==="CARRY"&&!assignments.some(a=>a.boosterId===b.id))?.id));
  const readOnly = !isAuthenticated || !playerIsSaved || !match || !canAssignBooster(match) || Boolean(current?.locked);
  const selectedIsCurrent = Boolean(current && booster?.id === current.boosterId);
  const opponent = match ? getBoosterOpponent(match, player.teamId) : null;


  async function commit(boosterId: string | null) {
    if (readOnly || saving || !match) return;
    const next = planBoosterChange(assignments, match, player.id, boosterId);
    if (!next) {
      setFeedback({ text: "O booster já foi atribuído ou o jogo já começou.", error: true });
      return;
    }
    setFeedback(null);
    setSelectedMatchId(match.id);
    const error = await onSave(next);
    if (error) {
      setFeedback({ text: error, error: true });
      return;
    }
    setPreviewId(null);
    setFeedback({ text: boosterId ? "Booster atribuído." : "Booster removido.", error: false });
  }

  return (
    <PlayerAssignmentDialog
      title={readOnly ? (current ? "Histórico de boosters" : "Estatísticas do jogador") : "Adicionar booster"}
      titleId="booster-picker-title"
      closeLabel="Fechar boosters"
      nickname={player.nickname}
      onClose={onClose}
    >
              <div className="space-y-4 p-4 sm:p-5">
                {match && <label className="block text-xs font-bold text-[#b4c7d3]">
                  Jogo do jogador
                  <select
                    value={match.id}
                    disabled={saving}
                    onChange={(event) => {
                      setSelectedMatchId(Number(event.target.value));
                      setPreviewId(null);
                      setFeedback(null);
                    }}
                    className="hltv-input mt-1 block w-full text-xs"
                  >
                    {playerMatches.map((option) => (
                      <option key={option.id} value={option.id}>
                        {`vs. ${getBoosterOpponent(option, player.teamId)} · ${formatBoosterMatchDate(option.scheduledAt)}${canAssignBooster(option) ? "" : " · bloqueado"}`}
                      </option>
                    ))}
                  </select>
                </label>}
                <BoosterChoices
                  assignments={assignments}
                  activeId={booster?.id ?? null}
                  currentId={current?.boosterId}
                  onSelect={(id) => { setSelectedMatchId(match?.id??null); setPreviewId(id); setFeedback(null); }}
                />
              </div>
              <section aria-label="Detalhes do booster" className="mx-4 mb-4 flex flex-col justify-center rounded-lg border border-[#405667] bg-[#293c4b] p-4 text-center sm:mx-5 lg:mx-0 lg:my-5">
          <AssignmentPlayerPanel player={player} detail={opponent ? `vs. ${opponent}` : undefined} disabled={saving} onPrevious={onPrevious} onNext={onNext} />
                {booster ? (
                  <>
                    <BoosterGlyph boosterId={booster.id} color={booster.badgeColor} size="lg" className="mx-auto mb-3" />
                    <h3 className="text-lg font-extrabold leading-tight text-white">{booster.label}</h3>
                    <span className="mx-auto mt-2 rounded-full bg-[#1a2d3c] px-2.5 py-0.5 text-xs font-bold text-[#a6e6b9]">+{booster.points} pontos se acertar</span>
                    <p className="mt-3 text-sm text-[#c2d2dd]">{booster.description}</p>

                    {selectedIsCurrent && current && (
                      <p className={`mt-3 text-sm font-bold ${current.status === "failed" ? "text-[#f2a6a6]" : current.status === "triggered" ? "text-[#a6e6b9]" : "text-[#a9d8f5]"}`}>
                        {BOOSTER_STATUS[current.status]}
                        {current.status === "triggered" && ` · +${current.points} pts`}
                        {current.status === "failed" && " · 0 pts"}
                        {current.triggerMaps.length > 0 && <span className="mt-1 block text-xs font-normal text-[#c2d2dd]">{current.triggerMaps.join(", ")}</span>}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="py-4 text-sm font-semibold text-[#c2d2dd]">Seleciona um ícone para ver o que o booster faz.</p>
                )}
                {!isAuthenticated ? <button type="button" onClick={onLogin} className="hltv-btn-primary mt-4 px-4 py-2">Entrar para atribuir</button> : !playerIsSaved ? <p className="mt-4 text-xs text-[#e2c78c]">Guarda a equipa para atribuir boosters.</p> : !match ? <p className="mt-4 text-xs">Sem jogos agendados.</p> : readOnly ? (
                  <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-[#e2c78c]"><Lock className="h-4 w-4 shrink-0" /> O jogo já não permite alterações.</p>
                ) : booster ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => { void commit(selectedIsCurrent ? null : booster.id); }}
                    className={selectedIsCurrent ? "hltv-btn-secondary mt-4 w-full px-3 py-2" : "hltv-btn-primary mt-4 w-full px-3 py-2"}
                  >
                    {saving ? "A guardar…" : selectedIsCurrent ? "Remover booster" : current ? "Substituir booster" : "Atribuir booster"}
                  </button>
                ) : null}
                {feedback && (
                  <p role={feedback.error ? "alert" : "status"} className={`mt-3 text-xs font-bold ${feedback.error ? "text-[#ffaaaa]" : "text-[#a6e6b9]"}`}>
                    {feedback.text}
                  </p>
                )}
              </section>
          <RosterPower kind="booster" roster={roster} active={player.id} criterion={booster?.id} onPlayer={onPlayer} disabled={saving}/>
    </PlayerAssignmentDialog>
  );
}
