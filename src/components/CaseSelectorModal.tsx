import React, { useEffect } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Play,
  Radio,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { CaseSelectorModalProps } from '../types/ui';
import { EvaluatedVerdict, VarCategory, VarIncident } from '../types/var';

function formatCategoryChip(category: VarCategory): {
  label: string;
  classes: string;
} {
  switch (category) {
    case 'offside':
      return {
        label: 'OFFSIDE',
        classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
      };
    case 'penalty':
      return {
        label: 'PENALTY',
        classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      };
    case 'handball':
      return {
        label: 'HANDBALL',
        classes: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
      };
    case 'red_card':
      return {
        label: 'RED CARD',
        classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      };
    case 'goal_line':
      return {
        label: 'BYLINE',
        classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      };
  }
}

function getDifficultyBadge(difficulty: VarIncident['difficulty']): string {
  switch (difficulty) {
    case 'STANDARD':
      return 'bg-slate-700/50 text-slate-300 border-slate-500/40';
    case 'TIGHT':
      return 'bg-amber-500/15 text-amber-300 border-amber-400/45';
    case 'CONTROVERSIAL':
      return 'bg-rose-500/15 text-rose-300 border-rose-400/45';
  }
}

function getGradeBadgeClasses(grade: EvaluatedVerdict['kmiGrade']): string {
  switch (grade) {
    case 'A+':
    case 'A':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50';
    case 'B':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50';
    case 'C':
      return 'bg-amber-500/20 text-amber-300 border-amber-400/50';
    case 'F':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/50';
  }
}

function getCareerRank(
  completedCount: number,
  accuracyPct: number | null
): { label: string; classes: string } {
  if (completedCount === 0 || accuracyPct === null) {
    return {
      label: 'TRAINEE',
      classes: 'bg-slate-800 text-slate-300 border-slate-600/60',
    };
  }
  if (completedCount >= 4 && accuracyPct >= 90) {
    return {
      label: 'WORLD CUP CHIEF VAR',
      classes: 'bg-amber-500/20 text-amber-300 border-amber-400/60',
    };
  }
  if (completedCount >= 2 && accuracyPct >= 75) {
    return {
      label: 'ELITE UEFA VAR',
      classes: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60',
    };
  }
  if (accuracyPct >= 50) {
    return {
      label: 'PREMIER LEAGUE VAR',
      classes: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60',
    };
  }
  return {
    label: 'TRAINEE',
    classes: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
  };
}

function extractCheckSeconds(verdict: EvaluatedVerdict): number | null {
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
  currentIncidentId,
  career,
  onSelectIncident,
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
  const completedCount = results.length;
  const correctCount = results.filter((r) => r.isDecisionCorrect).length;
  const accuracyPct =
    completedCount > 0 ? Math.round((correctCount / completedCount) * 100) : null;

  const checkTimes = results
    .map(extractCheckSeconds)
    .filter((v): v is number => v !== null);
  const avgCheckSec =
    checkTimes.length > 0
      ? Math.round(checkTimes.reduce((a, b) => a + b, 0) / checkTimes.length)
      : null;

  const rank = getCareerRank(completedCount, accuracyPct);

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
                    ({completedCount}/{incidents.length})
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

        {/* 10 Matchday Incidents Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {incidents.map((inc) => {
            const isCurrent = inc.id === currentIncidentId;
            const prevResult = career.resultsById[inc.id];
            const catChip = formatCategoryChip(inc.category);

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
                {/* Card Top: Case Number, Category, Difficulty, Active/Completion */}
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
  );
};

export default CaseSelectorModal;
