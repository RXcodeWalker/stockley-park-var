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
    label: 'Mixed',
    classes:
      'bg-violet-500/15 border-violet-400/35 text-violet-100 hover:bg-violet-500/25 hover:border-violet-400/55',
  },
  {
    filter: 'offside',
    label: 'Offside',
    classes:
      'bg-cyan-500/12 border-cyan-400/30 text-cyan-200 hover:bg-cyan-500/22 hover:border-cyan-400/50',
  },
  {
    filter: 'penalty',
    label: 'Penalty',
    classes:
      'bg-amber-500/12 border-amber-400/30 text-amber-200 hover:bg-amber-500/22 hover:border-amber-400/50',
  },
  {
    filter: 'handball',
    label: 'Handball',
    classes:
      'bg-orange-500/12 border-orange-400/30 text-orange-200 hover:bg-orange-500/22 hover:border-orange-400/50',
  },
  {
    filter: 'red_card',
    label: 'Red Card',
    classes:
      'bg-rose-500/12 border-rose-400/30 text-rose-200 hover:bg-rose-500/22 hover:border-rose-400/50',
  },
  {
    filter: 'goal_line',
    label: 'Byline',
    classes:
      'bg-emerald-500/12 border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/22 hover:border-emerald-400/50',
  },
  {
    filter: 'dogso',
    label: 'DOGSO',
    classes:
      'bg-fuchsia-500/12 border-fuchsia-400/30 text-fuchsia-200 hover:bg-fuchsia-500/22 hover:border-fuchsia-400/50',
  },
  {
    filter: 'penalty_procedure',
    label: 'Pen Proc',
    classes:
      'bg-indigo-500/12 border-indigo-400/30 text-indigo-200 hover:bg-indigo-500/22 hover:border-indigo-400/50',
  },
];

function getDifficultyBadge(difficulty: 'STANDARD' | 'TIGHT' | 'CONTROVERSIAL'): {
  label: string;
  classes: string;
} {
  switch (difficulty) {
    case 'STANDARD':
      return {
        label: 'Standard',
        classes: 'bg-slate-700/40 text-slate-300 border-slate-500/25',
      };
    case 'TIGHT':
      return {
        label: 'Tight',
        classes: 'bg-amber-500/12 text-amber-300 border-amber-400/30',
      };
    case 'CONTROVERSIAL':
      return {
        label: 'Controversial',
        classes: 'bg-rose-500/12 text-rose-300 border-rose-400/30',
      };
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
      className="fixed inset-0 z-50 bg-[#06080d]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Matchday VAR Incident Queue"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] bg-[#0d121c] border border-white/[0.08] rounded-2xl shadow-[0_32px_96px_rgba(0,0,0,0.78)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 bg-[#090d16]/85 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/12 border border-cyan-400/25 flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5 text-[#00e5ff]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-cyan-300/90">
                Stockley Park Archive
              </div>
              <h2 className="font-sans text-xl sm:text-2xl font-semibold tracking-tight text-white leading-tight mt-0.5 flex items-baseline gap-2 flex-wrap">
                <span>Incident Queue</span>
                <span className="font-mono text-sm font-medium text-slate-400 tabular-nums">
                  {incidents.length} cases
                </span>
              </h2>
            </div>
          </div>

          {/* Career Summary Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 bg-white/[0.03] border border-white/[0.07] rounded-xl flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="leading-tight">
                <div className="text-[11px] text-slate-400">Accuracy</div>
                <div className="font-mono text-xs font-semibold text-white tabular-nums">
                  {accuracyPct !== null ? `${accuracyPct}%` : '--%'}{' '}
                  <span className="text-slate-400 font-normal">
                    ({curatedCompleted}/{incidents.length})
                  </span>
                </div>
              </div>
            </div>

            <div className="px-3 py-1.5 bg-white/[0.03] border border-white/[0.07] rounded-xl flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#00e5ff] shrink-0" />
              <div className="leading-tight">
                <div className="text-[11px] text-slate-400">Avg check</div>
                <div className="font-mono text-xs font-semibold text-white tabular-nums">
                  {avgCheckSec !== null ? `${avgCheckSec}s` : '--'}
                </div>
              </div>
            </div>

            <div className="px-3 py-1.5 bg-white/[0.03] border border-white/[0.07] rounded-xl flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#ffb300] shrink-0" />
              <div className="leading-tight">
                <div className="text-[11px] text-slate-400">Streak</div>
                <div className="font-mono text-xs font-semibold text-white tabular-nums">
                  {career.streak}{' '}
                  <span className="text-slate-400 font-normal">
                    (best {career.bestStreak})
                  </span>
                </div>
              </div>
            </div>

            <div className="px-3 py-1.5 bg-white/[0.03] border border-white/[0.07] rounded-xl flex items-center gap-2">
              <Award className="w-4 h-4 text-[#ffb300] shrink-0" />
              <div className="leading-tight">
                <div className="text-[11px] text-slate-400">Rank</div>
                <span
                  className={`inline-block mt-0.5 px-1.5 py-0.5 border rounded-md text-[10px] font-semibold leading-none ${rank.classes}`}
                >
                  {rank.label}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Incident Queue"
              className="w-9 h-9 bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-400/35 text-slate-300 hover:text-rose-200 rounded-xl flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 flex flex-col gap-5">
          {/* Live Match Watch & VAR Academy */}
          {showModesHub && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {onStartLiveWatch && (
                <div className="bg-gradient-to-br from-rose-950/35 via-[#111827]/75 to-[#0f1623] border border-rose-500/20 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-center shrink-0 mt-0.5">
                        <Eye className="w-4 h-4 text-rose-300" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-sans text-base font-semibold text-white leading-tight">
                          Live Match Watch
                        </h3>
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-200/85 whitespace-nowrap">
                          <span>Press</span>
                          <kbd className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-rose-500/15 border border-rose-400/30 text-rose-100 leading-none">
                            Space
                          </kbd>
                          <span>to stop play</span>
                        </div>
                      </div>
                    </div>

                    <div className="font-mono text-[11px] text-slate-300 bg-black/25 border border-white/[0.07] px-2.5 py-1 rounded-lg shrink-0 whitespace-nowrap tabular-nums">
                      Runs{' '}
                      <span className="text-rose-300 font-semibold">
                        {liveWatchCompleted}
                      </span>
                      {liveWatchBest !== null && (
                        <span className="text-slate-400 ml-2">
                          Best{' '}
                          <span className="text-emerald-300 font-semibold">
                            {liveWatchBest}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  {liveWatchSequences && liveWatchSequences.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {liveWatchSequences.map((seq, idx) => {
                        const seqCat = formatCategoryBadge(seq.category);
                        return (
                          <button
                            key={seq.id}
                            type="button"
                            onClick={() => onStartLiveWatch(seq.id)}
                            className="px-3 py-2 bg-white/[0.03] hover:bg-rose-500/12 border border-white/[0.06] hover:border-rose-400/35 rounded-lg text-left flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] font-medium text-rose-300">
                                  #{idx + 1}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 border rounded-md text-[10px] font-medium leading-none ${seqCat.classes}`}
                                >
                                  {seqCat.shortLabel}
                                </span>
                              </div>
                              <div className="font-sans text-xs font-medium text-slate-200 truncate mt-1">
                                {seq.title}
                              </div>
                            </div>
                            <Play className="w-3.5 h-3.5 text-rose-300/80 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onStartLiveWatch()}
                    className="w-full py-2.5 px-4 bg-rose-500/18 hover:bg-rose-500/28 border border-rose-400/35 hover:border-rose-400/55 text-rose-100 rounded-xl font-sans text-sm font-medium flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
                  >
                    <Eye className="w-4 h-4 text-rose-300" />
                    <span>Launch Live Match Watch</span>
                  </button>
                </div>
              )}

              {onOpenAcademy && (
                <div className="bg-gradient-to-br from-amber-950/30 via-[#111827]/75 to-[#0f1623] border border-amber-500/20 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0 mt-0.5">
                        <GraduationCap className="w-4 h-4 text-[#ffb300]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-sans text-base font-semibold text-white leading-tight">
                          VAR Academy Training
                        </h3>
                        <p className="text-xs text-amber-200/80 mt-1">
                          <span className="font-mono">60s</span> timed skill drills
                        </p>
                      </div>
                    </div>

                    <div className="font-mono text-[11px] text-slate-300 bg-black/25 border border-white/[0.07] px-2.5 py-1 rounded-lg shrink-0 whitespace-nowrap tabular-nums">
                      Medals{' '}
                      <span className="text-amber-300 font-semibold">
                        {academyMedals}/4
                      </span>
                      {academyGolds > 0 && (
                        <span className="text-yellow-300 font-semibold ml-1.5">
                          ({academyGolds} gold)
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="font-sans text-sm text-slate-300 leading-relaxed">
                    Sharpen Stockley Park fundamentals under a 60-second clock:
                    perpendicular parallax traps, 1.0x force audits, 18-yard box
                    boundaries, and handball silhouette rulings.
                  </p>

                  <button
                    type="button"
                    onClick={onOpenAcademy}
                    className="w-full py-2.5 px-4 bg-amber-500/16 hover:bg-amber-500/26 border border-amber-400/35 hover:border-amber-400/55 text-amber-100 rounded-xl font-sans text-sm font-medium flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  >
                    <GraduationCap className="w-4 h-4 text-[#ffb300]" />
                    <span>Open VAR Academy Drills &rarr;</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* VAR Blitz Procedural Launcher */}
          <div className="bg-gradient-to-br from-violet-950/35 via-[#111827]/70 to-[#0f1623] border border-violet-500/20 rounded-xl p-4 sm:p-5 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 text-[#ffb300]" />
                </div>
                <div>
                  <h3 className="font-sans text-base font-semibold text-white leading-tight">
                    VAR Blitz
                  </h3>
                  <p className="text-xs text-violet-200/80 mt-0.5">
                    Endless procedural incidents with randomized 3D physics
                  </p>
                </div>
              </div>

              <div className="font-mono text-[11px] text-slate-300 bg-black/25 border border-white/[0.07] px-2.5 py-1 rounded-lg tabular-nums">
                Solved{' '}
                <span className="text-violet-300 font-semibold">
                  {blitzCorrect}/{blitzCompleted}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400 mr-1">Launch:</span>
              {BLITZ_CATEGORIES.map((cat) => (
                <button
                  key={cat.filter}
                  type="button"
                  onClick={() => onStartBlitz(cat.filter)}
                  className={`px-3 py-1.5 border rounded-lg font-sans text-xs font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/50 ${cat.classes}`}
                >
                  <Zap className="w-3 h-3 opacity-80" />
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Matchday Weekend Status Bar */}
          <div className="bg-white/[0.03] border border-white/[0.07] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <Calendar className="w-4 h-4 text-[#00e5ff]" />
                <span>
                  Matchday Weekend{' '}
                  <span className="font-mono text-slate-300">#{mdNumber}</span>
                </span>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {mdEntries.length}/{mdTarget}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {Array.from({ length: mdTarget }).map((_, idx) => {
                  const entry = mdEntries[idx];
                  return (
                    <span
                      key={idx}
                      className={`w-6 h-2 rounded-full transition-colors ${
                        entry
                          ? entry.verdict.isDecisionCorrect
                            ? 'bg-emerald-400'
                            : 'bg-rose-400'
                          : 'bg-white/[0.09]'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenMatchdaySummary}
              className="px-3.5 py-1.5 bg-cyan-500/12 hover:bg-cyan-500/22 border border-cyan-400/30 hover:border-cyan-400/50 text-cyan-200 rounded-lg font-sans text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              Open Matchday Review &rarr;
            </button>
          </div>

          {/* Curated Matchday Incidents Grid */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium text-slate-400">
                Curated Matchday Incidents
              </h3>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {curatedCompleted}/{incidents.length} reviewed
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {incidents.map((inc) => {
                const isCurrent = inc.id === currentIncidentId;
                const prevResult = career.resultsById[inc.id];
                const catChip = formatCategoryBadge(inc.category);
                const diffBadge = getDifficultyBadge(inc.difficulty);
                const hasMultiPhase = Boolean(
                  inc.appPhases && inc.appPhases.length > 0
                );
                const hasGlt = Boolean(inc.groundTruth.gltTruth);

                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => onSelectIncident(inc.id)}
                    className={`text-left p-4 rounded-xl border transition-all flex flex-col gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                      isCurrent
                        ? 'bg-cyan-500/[0.08] border-cyan-400/55 shadow-[0_0_24px_rgba(0,229,255,0.1)]'
                        : 'bg-white/[0.025] border-white/[0.07] hover:bg-white/[0.05] hover:border-white/[0.16]'
                    }`}
                  >
                    {/* Card Meta Row */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                          #{String(inc.index).padStart(2, '0')}
                        </span>
                        <span
                          className={`px-2 py-0.5 border rounded-md text-[10px] font-semibold leading-none ${catChip.classes}`}
                        >
                          {catChip.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 border rounded-md text-[10px] font-medium leading-none ${diffBadge.classes}`}
                        >
                          {diffBadge.label}
                        </span>
                        {hasMultiPhase && (
                          <span className="px-2 py-0.5 border rounded-md text-[10px] font-medium leading-none bg-violet-500/15 text-violet-200 border-violet-400/35 flex items-center gap-1">
                            <Layers className="w-2.5 h-2.5" />
                            Multi-phase APP
                          </span>
                        )}
                        {hasGlt && (
                          <span className="px-2 py-0.5 border rounded-md text-[10px] font-medium leading-none bg-emerald-500/15 text-emerald-200 border-emerald-400/35">
                            GLT 3D
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isCurrent && (
                          <span className="px-2 py-0.5 bg-[#00e5ff] text-slate-950 rounded-md text-[10px] font-semibold flex items-center gap-1 leading-none">
                            <Play className="w-2.5 h-2.5 fill-current" />
                            Active
                          </span>
                        )}
                        {prevResult && (
                          <span
                            className={`px-2 py-0.5 border rounded-md font-mono text-[10px] font-semibold flex items-center gap-1 leading-none tabular-nums ${getGradeBadgeClasses(
                              prevResult.kmiGrade
                            )}`}
                          >
                            {prevResult.isDecisionCorrect ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : (
                              <XCircle className="w-3 h-3" />
                            )}
                            {prevResult.kmiGrade} · {prevResult.totalScore}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Fixture Strip */}
                    <div className="flex items-center justify-between gap-2 bg-black/25 border border-white/[0.05] rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-3.5 rounded-sm shrink-0 border border-white/15"
                          style={{ backgroundColor: inc.homeTeam.kit.primary }}
                        />
                        <span className="font-sans text-sm font-medium text-white truncate">
                          {inc.homeTeam.name}
                        </span>
                        <span className="px-1.5 py-0.5 bg-white/[0.06] rounded-md font-mono text-xs font-semibold text-cyan-300 shrink-0 tabular-nums">
                          {inc.homeTeam.score}–{inc.awayTeam.score}
                        </span>
                        <span className="font-sans text-sm font-medium text-white truncate">
                          {inc.awayTeam.name}
                        </span>
                        <span
                          className="w-2 h-3.5 rounded-sm shrink-0 border border-white/15"
                          style={{ backgroundColor: inc.awayTeam.kit.primary }}
                        />
                      </div>
                      <span className="font-mono text-xs font-medium text-[#ffb300] shrink-0 tabular-nums">
                        {inc.minute}
                      </span>
                    </div>

                    {/* Title & Subtitle */}
                    <div>
                      <h4 className="font-sans text-base font-semibold text-slate-100 group-hover:text-cyan-300 transition-colors leading-snug">
                        {inc.title}
                      </h4>
                      <p className="font-sans text-xs text-slate-400 line-clamp-1 mt-0.5">
                        {inc.subtitle} · {inc.stadium}
                      </p>
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs">
                      <span className="text-slate-400 truncate">
                        On-field:{' '}
                        <span className="text-slate-200 font-medium">
                          {inc.onFieldCall.decision}
                        </span>
                      </span>
                      <span className="text-cyan-300/90 font-medium shrink-0 group-hover:translate-x-0.5 transition-transform">
                        Load feed &rarr;
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CaseSelectorModal;
