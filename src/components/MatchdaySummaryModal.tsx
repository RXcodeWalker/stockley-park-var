import React, { useEffect } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Newspaper,
  Radio,
  RotateCcw,
  ShieldCheck,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { BlitzCategoryFilter } from '../types/ui';
import { CareerStats, EvaluatedVerdict, VarCategory } from '../types/var';

export interface MatchdaySummaryModalProps {
  career: CareerStats;
  onStartNewMatchday: () => void;
  onStartBlitz: (category?: BlitzCategoryFilter) => void;
  onClose: () => void;
}

function getCategoryChip(category: VarCategory): { label: string; classes: string } {
  switch (category) {
    case 'offside':
      return { label: 'OFFSIDE', classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40' };
    case 'penalty':
      return { label: 'PENALTY', classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40' };
    case 'handball':
      return { label: 'HANDBALL', classes: 'bg-orange-500/15 text-orange-300 border-orange-500/40' };
    case 'red_card':
      return { label: 'RED CARD', classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40' };
    case 'goal_line':
      return { label: 'BYLINE', classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' };
  }
}

function computeGradeFromAvg(
  avgScore: number | null,
  accuracyPct: number | null
): EvaluatedVerdict['kmiGrade'] | '--' {
  if (avgScore === null || accuracyPct === null) return '--';
  if (avgScore >= 90 && accuracyPct >= 80) return 'A+';
  if (avgScore >= 80 && accuracyPct >= 80) return 'A';
  if (avgScore >= 68 && accuracyPct >= 60) return 'B';
  if (avgScore >= 50) return 'C';
  return 'F';
}

function getGradeColor(grade: EvaluatedVerdict['kmiGrade'] | '--'): string {
  switch (grade) {
    case 'A+':
    case 'A':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60';
    case 'B':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60';
    case 'C':
      return 'bg-amber-500/20 text-amber-300 border-amber-400/60';
    case 'F':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/60';
    case '--':
      return 'bg-slate-800 text-slate-400 border-slate-600/50';
  }
}

export const MatchdaySummaryModal: React.FC<MatchdaySummaryModalProps> = ({
  career,
  onStartNewMatchday,
  onStartBlitz,
  onClose,
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const matchday = career.matchday;
  const matchdayNumber = matchday?.matchdayNumber ?? 1;
  const targetMatches = matchday?.targetMatches ?? 5;
  const entries = matchday?.entries ?? [];
  const count = entries.length;
  const isComplete = count >= targetMatches;

  const correctCount = entries.filter((e) => e.verdict.isDecisionCorrect).length;
  const accuracyPct = count > 0 ? Math.round((correctCount / count) * 100) : null;
  const observerRating =
    count > 0
      ? Math.round(entries.reduce((acc, e) => acc + e.verdict.totalScore, 0) / count)
      : null;
  const avgTrust =
    count > 0
      ? Math.round(entries.reduce((acc, e) => acc + e.fanTrustScore, 0) / count)
      : null;
  const avgDelaySec =
    count > 0
      ? Math.round((entries.reduce((acc, e) => acc + e.checkSec, 0) / count) * 10) / 10
      : null;

  const overallGrade = computeGradeFromAvg(observerRating, accuracyPct);

  let pressHeadline = 'AWAITING OPENING MATCHDAY DECISIONS';
  let pressSummary =
    'Complete 5 live VOR checks (curated incidents or VAR Blitz) to unlock your full PGMOL Weekend Observer Assessment and Fan Trust Index.';

  if (count > 0 && !isComplete) {
    pressHeadline = `MATCHDAY #${matchdayNumber} IN PROGRESS (${count}/${targetMatches} CHECKS LOGGED)`;
    pressSummary = `Current accuracy ${accuracyPct}% across ${count} fixture(s) with ${avgDelaySec}s average review delay. Complete ${targetMatches - count} more check(s) to seal this weekend's KMI Observer Report.`;
  } else if (isComplete && observerRating !== null && accuracyPct !== null && avgDelaySec !== null && avgTrust !== null) {
    if (accuracyPct === 100 && avgDelaySec <= 45) {
      pressHeadline = 'PGMOL COMMENDATION: STOCKLEY PARK GOLD STANDARD';
      pressSummary = `Flawless 5/5 matchday weekend with ${avgDelaySec}s average turnaround and ${avgTrust}% stadium Fan Trust. Broadcasters and managers praised the transparent, swift protocol execution.`;
    } else if (accuracyPct >= 80) {
      pressHeadline = 'STRONG WEEKEND RETURN: RELIABLE VOR MANAGEMENT';
      pressSummary = `Delivered ${correctCount}/${targetMatches} correct KMI calls (Observer Rating ${observerRating}/100). Minor tempo or calibration refinements will push you into elite World Cup Chief VAR territory.`;
    } else if (accuracyPct >= 60) {
      pressHeadline = 'MIXED REVIEWS: PUNDITS QUESTION CONSISTENCY';
      pressSummary = `Finished ${correctCount}/${targetMatches} (${accuracyPct}% accuracy) with ${avgTrust}% Fan Trust. Post-match press pressed PGMOL over inconsistent threshold calls and ${avgDelaySec}s delays.`;
    } else {
      pressHeadline = 'PGMOL EMERGENCY REVIEW: HIGH-PROFILE KMI ERRORS';
      pressSummary = `Only ${correctCount}/${targetMatches} calls upheld on Monday KMI review (${avgTrust}% Fan Trust). Mandatory Stockley Park retraining on perpendicular angles and IFAB clear-and-obvious standards recommended.`;
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#06080d]/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Matchday Weekend PGMOL Review"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#0d121c] border border-[#1f2b3e] rounded-sm shadow-[0_24px_80px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-[#06080d] border-b border-[#1f2b3e] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-sm bg-cyan-500/15 border border-cyan-500/45 flex items-center justify-center">
              <Award className="w-5 h-5 text-[#00e5ff]" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-bold tracking-widest text-cyan-300 uppercase flex items-center gap-1.5">
                <Radio className="w-3 h-3 text-[#ff2e4c]" />
                <span>PGMOL OBSERVER DESK // MATCHDAY WEEKEND #{matchdayNumber}</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold tracking-wider uppercase text-white leading-none mt-0.5">
                MATCHDAY REVIEW ({count} / {targetMatches} FIXTURES)
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Matchday Summary"
            className="w-9 h-9 bg-[#141c2b] hover:bg-rose-500/20 border border-[#1f2b3e] hover:border-rose-500/50 text-slate-300 hover:text-rose-200 rounded-sm flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 flex flex-col gap-3.5">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 font-mono text-[9px] font-bold uppercase">
                <span>PGMOL OBSERVER</span>
                <ShieldCheck className="w-3.5 h-3.5 text-[#00e5ff]" />
              </div>
              <div className="font-mono text-2xl font-extrabold text-white tabular-nums mt-1">
                {observerRating !== null ? observerRating : '--'}
                <span className="text-xs text-slate-400">/100</span>
              </div>
              <div className="font-mono text-[10px] text-cyan-300 mt-0.5">
                {accuracyPct !== null ? `${accuracyPct}% KMI ACCURACY` : 'NO DATA'}
              </div>
            </div>

            <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 font-mono text-[9px] font-bold uppercase">
                <span>FAN TRUST INDEX</span>
                <HeartHandshake className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="font-mono text-2xl font-extrabold text-emerald-300 tabular-nums mt-1">
                {avgTrust !== null ? `${avgTrust}%` : '--%'}
              </div>
              <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                STADIUM SENTIMENT
              </div>
            </div>

            <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 font-mono text-[9px] font-bold uppercase">
                <span>AVG CHECK DELAY</span>
                <Clock className="w-3.5 h-3.5 text-[#ffb300]" />
              </div>
              <div className="font-mono text-2xl font-extrabold text-amber-300 tabular-nums mt-1">
                {avgDelaySec !== null ? `${avgDelaySec}s` : '--'}
              </div>
              <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                TARGET &le; 60.0s
              </div>
            </div>

            <div
              className={`border rounded-sm p-3 flex flex-col justify-between ${getGradeColor(
                overallGrade
              )}`}
            >
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider opacity-85">
                WEEKEND KMI GRADE
              </div>
              <div className="font-display text-4xl font-extrabold leading-none mt-1">
                {overallGrade}
              </div>
              <div className="font-mono text-[10px] uppercase opacity-90 mt-0.5">
                {isComplete ? 'PANEL CERTIFIED' : `${count}/${targetMatches} LOGGED`}
              </div>
            </div>
          </div>

          {/* Press & PGMOL Review Verdict Summary */}
          <div
            className={`p-3 rounded-sm border flex items-start gap-2.5 ${
              isComplete && accuracyPct !== null && accuracyPct >= 80
                ? 'bg-emerald-500/10 border-emerald-500/40'
                : isComplete && accuracyPct !== null && accuracyPct < 60
                  ? 'bg-rose-500/10 border-rose-500/40'
                  : 'bg-[#06080d] border-cyan-500/35'
            }`}
          >
            <Newspaper className="w-5 h-5 text-[#ffb300] shrink-0 mt-0.5" />
            <div>
              <div className="font-mono text-[10px] font-bold tracking-widest text-amber-300 uppercase">
                PRESS &amp; PGMOL REVIEW VERDICT
              </div>
              <h3 className="font-display text-lg font-bold tracking-wide uppercase text-white mt-0.5">
                {pressHeadline}
              </h3>
              <p className="font-sans text-xs text-slate-200 leading-relaxed mt-0.5">
                {pressSummary}
              </p>
            </div>
          </div>

          {/* Match-by-Match Cards */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-[10px] font-bold tracking-wider uppercase text-slate-400">
              <span>MATCHDAY FIXTURE LOG</span>
              <span>{count} OF {targetMatches} SLOTS FILLED</span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {Array.from({ length: targetMatches }).map((_, idx) => {
                const entry = entries[idx];
                if (!entry) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="px-3 py-2.5 bg-[#06080d]/60 border border-dashed border-[#1f2b3e] rounded-sm flex items-center justify-between text-slate-500 font-mono text-[11px]"
                    >
                      <span>MATCH #{idx + 1} // AWAITING VAR CHECK</span>
                      <span className="text-[10px] uppercase">PENDING</span>
                    </div>
                  );
                }

                const cat = getCategoryChip(entry.category);
                return (
                  <div
                    key={`${entry.incidentId}-${idx}`}
                    className="px-3 py-2.5 bg-[#06080d] border border-[#1f2b3e] rounded-sm flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="font-mono text-[11px] font-bold text-slate-400 shrink-0">
                        M{idx + 1}
                      </span>
                      <span
                        className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold shrink-0 ${cat.classes}`}
                      >
                        {cat.label}
                      </span>
                      {entry.isProcedural && (
                        <span className="px-1.5 py-[1px] bg-violet-500/15 border border-violet-400/40 text-violet-300 rounded-[2px] font-mono text-[9px] font-bold shrink-0">
                          BLITZ
                        </span>
                      )}
                      <span className="font-display text-base font-bold uppercase text-white truncate">
                        {entry.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                      <span className="text-slate-400 tabular-nums">
                        {Math.round(entry.checkSec)}s
                      </span>
                      <span className="text-emerald-300 tabular-nums">
                        TRUST {entry.fanTrustScore}%
                      </span>
                      <span className="text-white font-bold tabular-nums">
                        {entry.verdict.totalScore}/100
                      </span>
                      <span
                        className={`px-2 py-0.5 border rounded-[2px] text-[10px] font-extrabold flex items-center gap-1 ${getGradeColor(
                          entry.verdict.kmiGrade
                        )}`}
                      >
                        {entry.verdict.isDecisionCorrect ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {entry.verdict.kmiGrade}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer CTAs */}
        <div className="px-4 py-3 bg-[#06080d] border-t border-[#1f2b3e] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 bg-[#141c2b] hover:bg-[#1c273b] border border-[#1f2b3e] text-slate-200 rounded-sm font-mono text-xs font-bold transition-colors"
          >
            CLOSE
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onStartBlitz('mixed')}
              className="h-9 px-3.5 bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/60 text-violet-200 rounded-sm font-mono text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>PLAY VAR BLITZ</span>
            </button>

            <button
              type="button"
              onClick={onStartNewMatchday}
              className="h-9 px-4 bg-gradient-to-r from-cyan-500 to-[#00e5ff] hover:from-cyan-400 hover:to-cyan-300 border border-cyan-200 text-slate-950 rounded-sm font-display text-sm font-extrabold tracking-wider uppercase flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,229,255,0.28)] transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>START NEW MATCHDAY WEEKEND</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MatchdaySummaryModal;
