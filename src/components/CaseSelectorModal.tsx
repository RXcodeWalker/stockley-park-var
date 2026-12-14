import React, { useEffect } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  GraduationCap,
  Layers,
  Play,
  Radio,
  ShieldCheck,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { BlitzCategoryFilter, CaseSelectorModalProps } from '../types/ui';
import { EvaluatedVerdict } from '../types/var';
import {
  formatCategoryBadge,
  getCareerSummary,
  getGradeBadgeClasses,
} from './varUiHelpers';

const BLITZ_CATEGORIES: {
  filter: BlitzCategoryFilter;
  label: string;
  classes: string;
}[] = [
  {
    filter: 'mixed',
    label: 'MIXED',
    classes:
      'bg-violet-500/20 border-violet-400/60 text-violet-100 hover:bg-violet-500/35',
  },
  {
    filter: 'offside',
    label: 'OFFSIDE',
    classes:
      'bg-cyan-500/15 border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/30',
  },
  {
    filter: 'penalty',
    label: 'PENALTY',
    classes:
      'bg-amber-500/15 border-amber-400/50 text-amber-200 hover:bg-amber-500/30',
  },
  {
    filter: 'handball',
    label: 'HANDBALL',
    classes:
      'bg-orange-500/15 border-orange-400/50 text-orange-200 hover:bg-orange-500/30',
  },
  {
    filter: 'red_card',
    label: 'RED CARD',
    classes:
      'bg-rose-500/15 border-rose-400/50 text-rose-200 hover:bg-rose-500/30',
  },
  {
    filter: 'goal_line',
    label: 'BYLINE',
    classes:
      'bg-emerald-500/15 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30',
  },
  {
    filter: 'dogso',
    label: 'DOGSO',
    classes:
      'bg-fuchsia-500/15 border-fuchsia-400/50 text-fuchsia-200 hover:bg-fuchsia-500/30',
  },
  {
    filter: 'penalty_procedure',
    label: 'PEN PROC',
    classes:
      'bg-indigo-500/15 border-indigo-400/50 text-indigo-200 hover:bg-indigo-500/30',
  },
];

function getDifficultyBadge(difficulty: 'STANDARD' | 'TIGHT' | 'CONTROVERSIAL'): string {
  switch (difficulty) {
    case 'STANDARD':
      return 'bg-slate-700/50 text-slate-300 border-slate-500/40';
    case 'TIGHT':
      return 'bg-amber-500/15 text-amber-300 border-amber-400/45';
    case 'CONTROVERSIAL':
      return 'bg-rose-500/15 text-rose-300 border-rose-400/45';
  }
}

function extractCheckSeconds(verdict: EvaluatedVerdict): number | null {
  if (verdict.checkSec !== undefined) return Math.round(verdict.checkSec);
  const fromSpeed = /\((\d+)s\)/.exec(verdict.speedBonusNote);
  if (fromSpeed) return parseInt(fromSpeed[1], 10);
  const tempoItem = verdict.processChecklist.find((p) =>
    p.label.includes('Tempo')
  );
  if (tempoItem) {
    const fromTempo = /\((\d+)s\)/.exec(tempoItem.label);
    if (fromTempo) return parseInt(fromTempo[1], 10);
  }
  return null;
}

export const CaseSelectorModal: React.FC<CaseSelectorModalProps> = ({
  incidents,
  liveWatchSequences,
  currentIncidentId,
  career,
  onSelectIncident,
  onStartBlitz,
  onStartLiveWatch,
  onOpenAcademy,
  onOpenMatchdaySummary,
  onClose,
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const results = Object.values(career.resultsById);
  const { curatedCompleted, accuracyPct, rank } = getCareerSummary(career);

  const checkTimes = results
    .map(extractCheckSeconds)
    .filter((v): v is number => v !== null);
  const avgCheckSec =
    checkTimes.length > 0
      ? Math.round(checkTimes.reduce((a, b) => a + b, 0) / checkTimes.length)
      : null;

  const mdEntries = career.matchday?.entries ?? [];
  const mdTarget = career.matchday?.targetMatches ?? 5;
  const mdNumber = career.matchday?.matchdayNumber ?? 1;
  const blitzCompleted = career.blitzCompleted ?? 0;
  const blitzCorrect = career.blitzCorrect ?? 0;

  const academyResults = Object.values(career.academyResults ?? {});
  const academyMedals = academyResults.filter((r) => r.medal !== 'NONE').length;
  const academyGolds = academyResults.filter((r) => r.medal === 'GOLD').length;
  const liveWatchCompleted = career.liveWatchCompleted ?? 0;
  const liveWatchBest = career.liveWatchBestScore ?? null;
  const showModesHub = Boolean(onStartLiveWatch || onOpenAcademy);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#06080d]/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Matchday VAR Incident Queue"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0d121c] border border-[#1f2b3e] rounded-sm shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden">
        {/* Top Career Summary Header */}
        <div className="px-4 py-3 bg-[#06080d] border-b border-[#1f2b3e] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-sm bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center">
              <Radio className="w-4 h-4 text-[#00e5ff]" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-bold tracking-widest text-cyan-300 uppercase">
                STOCKLEY PARK // MATCHDAY ARCHIVE
              </div>
              <h2 className="font-display text-2xl font-extrabold tracking-wider uppercase text-white leading-none mt-0.5">
                VAR INCIDENT QUEUE ({incidents.length} CASES)
              </h2>
            </div>
          </div>

          {/* Career Summary Metrics Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="px-2.5 py-1 bg-[#0d121c] border border-[#1f2b3e] rounded-sm flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <div className="leading-none">
                <div className="font-mono text-[8px] text-slate-400 uppercase">
                  ACCURACY
                </div>
                <div className="font-mono text-xs font-bold text-white tabular-nums mt-0.5">
                  {accuracyPct !== null ? `${accuracyPct}%` : '--%'}{' '}
                  <span className="text-[10px] text-slate-400">
                    ({curatedCompleted}/{incidents.length})
                  </span>
                </div>
              </div>
            </div>

            <div className="px-2.5 py-1 bg-[#0d121c] border border-[#1f2b3e] rounded-sm flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#00e5ff]" />
              <div className="leading-none">
                <div className="font-mono text-[8px] text-slate-400 uppercase">
                  AVG CHECK
                </div>
                <div className="font-mono text-xs font-bold text-white tabular-nums mt-0.5">
                  {avgCheckSec !== null ? `${avgCheckSec}s` : '--'}
                </div>
              </div>
            </div>

            <div className="px-2.5 py-1 bg-[#0d121c] border border-[#1f2b3e] rounded-sm flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#ffb300]" />
              <div className="leading-none">
                <div className="font-mono text-[8px] text-slate-400 uppercase">
                  STREAK
                </div>
                <div className="font-mono text-xs font-bold text-white tabular-nums mt-0.5">
                  {career.streak}{' '}
                  <span className="text-[10px] text-slate-400">
                    (BEST {career.bestStreak})
                  </span>
                </div>
              </div>
            </div>

            <div className="px-2.5 py-1 bg-[#0d121c] border border-[#1f2b3e] rounded-sm flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[#ffb300]" />
              <div className="leading-none">
                <div className="font-mono text-[8px] text-slate-400 uppercase">
                  CHIEF VAR RANK
                </div>
                <div
                  className={`mt-0.5 px-1.5 py-[1px] border rounded-[2px] font-mono text-[10px] font-bold ${rank.classes}`}
                >
                  {rank.label}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Incident Queue"
              className="w-9 h-9 bg-[#141c2b] hover:bg-rose-500/20 border border-[#1f2b3e] hover:border-rose-500/50 text-slate-300 hover:text-rose-200 rounded-sm flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body: Live Watch & Academy + Blitz Launcher + Matchday Weekend + Curated Cases */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 flex flex-col gap-3">
          {/* LIVE MATCH WATCH & VAR ACADEMY QUICK-LAUNCH SECTION */}
          {showModesHub && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {onStartLiveWatch && (
                <div className="bg-gradient-to-r from-rose-950/55 via-[#0d121c] to-[#06080d] border border-rose-500/45 rounded-sm p-3 flex flex-col justify-between gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-sm bg-rose-500/20 border border-rose-400/60 flex items-center justify-center shrink-0">
                        <Eye className="w-4 h-4 text-rose-300" />
                      </div>
                      <div>
                        <div className="font-mono text-[9px] font-bold tracking-widest text-rose-300 uppercase">
                          REAL-TIME INTERVENTION // PRESS [SPACE] TO STOP PLAY
                        </div>
                        <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-white leading-none mt-0.5">
                          LIVE MATCH WATCH
                        </h3>
                      </div>
                    </div>

                    <div className="font-mono text-[10px] text-slate-300 bg-[#06080d] border border-[#1f2b3e] px-2 py-1 rounded-sm shrink-0">
                      RUNS:{' '}
                      <span className="text-rose-300 font-bold tabular-nums">
                        {liveWatchCompleted}
                      </span>
                      {liveWatchBest !== null && (
                        <span className="text-slate-400 ml-1.5">
                          BEST{' '}
                          <span className="text-emerald-300 font-bold tabular-nums">
                            {liveWatchBest}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {liveWatchSequences && liveWatchSequences.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {liveWatchSequences.map((seq, idx) => {
                        const seqCat = formatCategoryBadge(seq.category);
                        return (
                          <button
                            key={seq.id}
                            type="button"
                            onClick={() => onStartLiveWatch(seq.id)}
                            className="px-2 py-1.5 bg-[#06080d] hover:bg-rose-500/15 border border-[#1f2b3e] hover:border-rose-400/55 rounded-sm text-left flex items-center justify-between gap-1.5 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span className="font-mono text-[9px] font-bold text-rose-300">
                                  LIVE #{idx + 1}
                                </span>
                                <span
                                  className={`px-1 py-0 border rounded-[2px] font-mono text-[8px] font-bold ${seqCat.classes}`}
                                >
                                  {seqCat.shortLabel}
                                </span>
                              </div>
                              <div className="font-sans text-[11px] font-semibold text-slate-200 truncate mt-0.5">
                                {seq.title}
                              </div>
                            </div>
                            <Play className="w-3 h-3 text-rose-300 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onStartLiveWatch()}
                    className="w-full py-1.5 px-3 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/60 text-rose-100 rounded-sm font-mono text-[10px] font-extrabold tracking-wider uppercase flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-rose-300" />
                    <span>LAUNCH LIVE MATCH WATCH</span>
                  </button>
                </div>
              )}

              {onOpenAcademy && (
                <div className="bg-gradient-to-r from-amber-950/50 via-[#0d121c] to-[#06080d] border border-amber-500/45 rounded-sm p-3 flex flex-col justify-between gap-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-sm bg-amber-500/20 border border-amber-400/60 flex items-center justify-center shrink-0">
                        <GraduationCap className="w-4 h-4 text-[#ffb300]" />
                      </div>
                      <div>
                        <div className="font-mono text-[9px] font-bold tracking-widest text-amber-300 uppercase">
                          PGMOL SKILL DRILLS // 60-SECOND TIMED ROUNDS
                        </div>
                        <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-white leading-none mt-0.5">
                          VAR ACADEMY TRAINING
                        </h3>
                      </div>
                    </div>

                    <div className="font-mono text-[10px] text-slate-300 bg-[#06080d] border border-[#1f2b3e] px-2 py-1 rounded-sm shrink-0">
                      MEDALS:{' '}
                      <span className="text-amber-300 font-bold tabular-nums">
                        {academyMedals}/4
                      </span>
                      {academyGolds > 0 && (
                        <span className="text-yellow-300 font-bold ml-1.5">
                          ({academyGolds} GOLD)
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="font-sans text-xs text-slate-300 leading-snug">
                    Sharpen Stockley Park fundamentals under a 60-second clock:
                    perpendicular Parallax Traps, 1.0x Force Audits, 18-Yard Box
                    Boundaries, and Handball Silhouette rulings.
                  </p>

                  <button
                    type="button"
                    onClick={onOpenAcademy}
                    className="w-full py-1.5 px-3 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-100 rounded-sm font-mono text-[10px] font-extrabold tracking-wider uppercase flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <GraduationCap className="w-3.5 h-3.5 text-[#ffb300]" />
                    <span>OPEN VAR ACADEMY DRILLS &rarr;</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* VAR BLITZ — ENDLESS PROCEDURAL MODE LAUNCHER PANEL */}
          <div className="bg-gradient-to-r from-violet-950/60 via-[#0d121c] to-[#06080d] border border-violet-500/45 rounded-sm p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-sm bg-violet-500/20 border border-violet-400/60 flex items-center justify-center">
                  <Zap className="w-4 h-4 text-[#ffb300]" />
                </div>
                <div>
                  <div className="font-mono text-[9px] font-bold tracking-widest text-violet-300 uppercase">
                    ENDLESS PROCEDURAL GENERATOR // RANDOMIZED 3D PHYSICS
                  </div>
                  <h3 className="font-display text-lg font-extrabold tracking-wider uppercase text-white leading-none mt-0.5">
                    VAR BLITZ &mdash; ENDLESS PROCEDURAL MODE
                  </h3>
                </div>
              </div>

              <div className="font-mono text-[10px] text-slate-300 bg-[#06080d] border border-[#1f2b3e] px-2.5 py-1 rounded-sm">
                BLITZ SOLVED:{' '}
                <span className="text-violet-300 font-bold tabular-nums">
                  {blitzCorrect}/{blitzCompleted}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[9px] font-bold tracking-wider text-slate-400 uppercase mr-1">
                LAUNCH CATEGORY:
              </span>
              {BLITZ_CATEGORIES.map((cat) => (
                <button
                  key={cat.filter}
                  type="button"
                  onClick={() => onStartBlitz(cat.filter)}
                  className={`px-2.5 py-1 border rounded-sm font-mono text-[10px] font-extrabold tracking-wider flex items-center gap-1 transition-all ${cat.classes}`}
                >
                  <Zap className="w-3 h-3" />
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* MATCHDAY WEEKEND (X/5) STATUS BAR */}
          <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-white">
                <Calendar className="w-4 h-4 text-[#00e5ff]" />
                <span>
                  MATCHDAY WEEKEND #{mdNumber} ({mdEntries.length}/{mdTarget})
                </span>
              </div>
              <div className="flex items-center gap-1">
                {Array.from({ length: mdTarget }).map((_, idx) => {
                  const entry = mdEntries[idx];
                  return (
                    <span
                      key={idx}
                      className={`w-5 h-2 rounded-[1px] border ${
                        entry
                          ? entry.verdict.isDecisionCorrect
                            ? 'bg-emerald-400 border-emerald-200'
                            : 'bg-rose-500 border-rose-300'
                          : 'bg-[#141c2b] border-[#1f2b3e]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenMatchdaySummary}
              className="px-3 py-1 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/55 text-cyan-200 rounded-sm font-mono text-[10px] font-bold tracking-wider transition-colors"
            >
              OPEN MATCHDAY REVIEW &rarr;
            </button>
          </div>

          {/* Curated Matchday Incidents Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {incidents.map((inc) => {
              const isCurrent = inc.id === currentIncidentId;
              const prevResult = career.resultsById[inc.id];
              const catChip = formatCategoryBadge(inc.category);
              const hasMultiPhase = Boolean(inc.appPhases && inc.appPhases.length > 0);
              const hasGlt = Boolean(inc.groundTruth.gltTruth);

              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => onSelectIncident(inc.id)}
                  className={`text-left p-3 rounded-sm border transition-all flex flex-col gap-2 group ${
                    isCurrent
                      ? 'bg-cyan-500/15 border-[#00e5ff] shadow-[0_0_16px_rgba(0,229,255,0.18)]'
                      : 'bg-[#06080d] border-[#1f2b3e] hover:bg-[#141c2b] hover:border-cyan-500/50'
                  }`}
                >
                  {/* Card Top: Case Number, Category, Difficulty, Multi-Phase APP, Active/Completion */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-slate-400">
                        #{String(inc.index).padStart(2, '0')}
                      </span>
                      <span
                        className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold tracking-wider ${catChip.classes}`}
                      >
                        {catChip.label}
                      </span>
                      <span
                        className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold ${getDifficultyBadge(
                          inc.difficulty
                        )}`}
                      >
                        {inc.difficulty}
                      </span>
                      {hasMultiPhase && (
                        <span className="px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold bg-violet-500/20 text-violet-200 border-violet-400/50 flex items-center gap-1">
                          <Layers className="w-2.5 h-2.5" />
                          MULTI-PHASE APP
                        </span>
                      )}
                      {hasGlt && (
                        <span className="px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold bg-emerald-500/20 text-emerald-200 border-emerald-400/50">
                          GLT 3D
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isCurrent && (
                        <span className="px-1.5 py-0.5 bg-[#00e5ff] text-slate-950 rounded-[2px] font-mono text-[9px] font-extrabold tracking-wider flex items-center gap-1">
                          <Play className="w-2.5 h-2.5 fill-current" />
                          ACTIVE
                        </span>
                      )}
                      {prevResult && (
                        <span
                          className={`px-1.5 py-0.5 border rounded-[2px] font-mono text-[9px] font-extrabold flex items-center gap-1 ${getGradeBadgeClasses(
                            prevResult.kmiGrade
                          )}`}
                        >
                          {prevResult.isDecisionCorrect ? (
                            <CheckCircle2 className="w-2.5 h-2.5" />
                          ) : (
                            <XCircle className="w-2.5 h-2.5" />
                          )}
                          {prevResult.kmiGrade} · {prevResult.totalScore}/100
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Match Fixture & Kit Colors */}
                  <div className="flex items-center justify-between gap-2 bg-[#0d121c] border border-[#1f2b3e] rounded-sm px-2.5 py-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-4 rounded-[1px] shrink-0 border border-white/15"
                        style={{ backgroundColor: inc.homeTeam.kit.primary }}
                      />
                      <span className="font-display text-sm font-bold text-white truncate">
                        {inc.homeTeam.name}
                      </span>
                      <span className="px-1.5 py-[1px] bg-[#141c2b] rounded-[2px] font-mono text-xs font-extrabold text-cyan-300 shrink-0">
                        {inc.homeTeam.score} - {inc.awayTeam.score}
                      </span>
                      <span className="font-display text-sm font-bold text-white truncate">
                        {inc.awayTeam.name}
                      </span>
                      <span
                        className="w-2 h-4 rounded-[1px] shrink-0 border border-white/15"
                        style={{ backgroundColor: inc.awayTeam.kit.primary }}
                      />
                    </div>
                    <span className="font-mono text-[11px] font-bold text-[#ffb300] shrink-0">
                      {inc.minute}
                    </span>
                  </div>

                  {/* Title & Subtitle */}
                  <div>
                    <h3 className="font-display text-lg font-bold tracking-wide uppercase text-slate-100 group-hover:text-cyan-300 transition-colors leading-tight">
                      {inc.title}
                    </h3>
                    <p className="font-sans text-xs text-slate-400 line-clamp-1 mt-0.5">
                      {inc.subtitle} · {inc.stadium}
                    </p>
                  </div>

                  {/* On-Field Context Footer */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1f2b3e]/70 font-mono text-[10px]">
                    <span className="text-slate-400 truncate">
                      ON-FIELD:{' '}
                      <span className="text-slate-200 font-semibold">
                        {inc.onFieldCall.decision}
                      </span>
                    </span>
                    <span className="text-cyan-400 font-bold shrink-0 group-hover:translate-x-0.5 transition-transform">
                      LOAD FEED &rarr;
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CaseSelectorModal;
