import React, { useEffect } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Crosshair,
  GraduationCap,
  LogOut,
  Medal,
  Play,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { AcademyModalProps } from '../types/ui';
import { AcademyDrillId, AcademyDrillResult } from '../types/var';
import { formatCategoryBadge } from './varUiHelpers';

function getDrillIcon(drillId: AcademyDrillId): React.ReactNode {
  switch (drillId) {
    case 'parallax_trap':
      return <Crosshair className="w-5 h-5 text-[#00e5ff]" />;
    case 'force_audit':
      return <ShieldAlert className="w-5 h-5 text-rose-400" />;
    case 'box_boundary':
      return <ScanLine className="w-5 h-5 text-[#ffb300]" />;
    case 'handball_silhouette':
      return <Target className="w-5 h-5 text-orange-400" />;
  }
}

function getMedalBadge(medal?: AcademyDrillResult['medal']): {
  label: string;
  classes: string;
} {
  switch (medal) {
    case 'GOLD':
      return {
        label: 'GOLD',
        classes:
          'bg-gradient-to-r from-amber-500/25 to-yellow-400/20 text-yellow-200 border-yellow-300/75 shadow-[0_0_12px_rgba(250,204,21,0.25)]',
      };
    case 'SILVER':
      return {
        label: 'SILVER',
        classes: 'bg-slate-300/15 text-slate-100 border-slate-300/65',
      };
    case 'BRONZE':
      return {
        label: 'BRONZE',
        classes: 'bg-orange-600/20 text-orange-200 border-orange-400/65',
      };
    case 'NONE':
      return {
        label: 'NO MEDAL',
        classes: 'bg-slate-800/80 text-slate-400 border-slate-600/60',
      };
    default:
      return {
        label: 'UNATTEMPTED',
        classes: 'bg-[#141c2b] text-slate-400 border-[#1f2b3e]',
      };
  }
}

export const AcademyModal: React.FC<AcademyModalProps> = ({
  drills,
  career,
  activeSession,
  onStartDrill,
  onExitDrill,
  onClose,
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const savedResultsMap = career.academyResults ?? {};
  const allSaved = Object.values(savedResultsMap);
  const goldCount = allSaved.filter((r) => r.medal === 'GOLD').length;
  const silverCount = allSaved.filter((r) => r.medal === 'SILVER').length;
  const bronzeCount = allSaved.filter((r) => r.medal === 'BRONZE').length;

  const finished = activeSession?.finishedResult ?? null;
  const isDrillRunning = Boolean(activeSession?.active && !finished);
  const hasActiveSession = Boolean(activeSession?.active || finished);

  const sessionAvgScore =
    activeSession && activeSession.roundScores.length > 0
      ? Math.round(
          activeSession.roundScores.reduce((sum, s) => sum + s, 0) /
            activeSession.roundScores.length
        )
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#06080d]/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="VAR Academy Timed Calibration Drills"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0d121c] border border-[#1f2b3e] rounded-sm shadow-[0_24px_80px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-[#06080d] border-b border-[#1f2b3e] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-sm bg-amber-500/15 border border-amber-400/50 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-[#ffb300]" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-bold tracking-widest text-amber-300 uppercase">
                STOCKLEY PARK // VAR ACADEMY
              </div>
              <h2 className="font-display text-2xl font-extrabold tracking-wider uppercase text-white leading-none mt-0.5">
                60-SECOND CALIBRATION &amp; LAW DRILLS
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Medal Count Pills */}
            <div className="px-2.5 py-1 bg-[#0d121c] border border-[#1f2b3e] rounded-sm flex items-center gap-2.5 font-mono text-[10px] font-bold">
              <span className="text-yellow-300 flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" />
                GOLD {goldCount}/{drills.length}
              </span>
              <span className="text-slate-300">SILVER {silverCount}</span>
              <span className="text-orange-300">BRONZE {bronzeCount}</span>
            </div>

            {hasActiveSession && (
              <button
                type="button"
                onClick={onExitDrill}
                className="h-9 px-3 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/60 text-rose-100 rounded-sm font-mono text-[11px] font-bold flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>EXIT DRILL</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close VAR Academy"
              className="w-9 h-9 bg-[#141c2b] hover:bg-rose-500/20 border border-[#1f2b3e] hover:border-rose-500/50 text-slate-300 hover:text-rose-200 rounded-sm flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 flex flex-col gap-3.5">
          {/* Drill Mastery Result Banner (when a session finished) */}
          {activeSession && finished && (
            <div className="bg-gradient-to-r from-amber-950/60 via-[#06080d] to-cyan-950/40 border border-amber-400/60 rounded-sm p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_0_24px_rgba(255,179,0,0.14)]">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-12 h-12 rounded-sm bg-amber-500/20 border border-amber-300/60 flex items-center justify-center shrink-0">
                  <Award className="w-6 h-6 text-yellow-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-bold tracking-widest text-amber-300 uppercase">
                      DRILL MASTERY RESULT
                    </span>
                    <span
                      className={`px-2 py-0.5 border rounded-[2px] font-mono text-[10px] font-extrabold flex items-center gap-1 ${
                        getMedalBadge(finished.medal).classes
                      }`}
                    >
                      <Medal className="w-3 h-3" />
                      {finished.medal === 'NONE'
                        ? 'NO MEDAL'
                        : `${finished.medal} MEDAL EARNED`}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-extrabold tracking-wide uppercase text-white mt-0.5">
                    {activeSession.drill.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-300 mt-1 tabular-nums">
                    <span className="flex items-center gap-1 text-emerald-300 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      ROUNDS PASSED: {finished.roundsPassed}/
                      {finished.totalRounds}
                    </span>
                    {sessionAvgScore !== null && (
                      <span>
                        RUN SCORE:{' '}
                        <strong className="text-white">
                          {sessionAvgScore}/100
                        </strong>
                      </span>
                    )}
                    <span>
                      BEST SCORE:{' '}
                      <strong className="text-cyan-300">
                        {finished.bestScore}/100
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onStartDrill(activeSession.drill.id)}
                  className="h-9 px-3.5 bg-gradient-to-r from-amber-500 to-[#ffb300] hover:from-amber-400 hover:to-amber-300 border border-amber-200 text-slate-950 rounded-sm font-display text-sm font-extrabold tracking-wider uppercase flex items-center gap-1.5 transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>RETRY DRILL</span>
                </button>
                <button
                  type="button"
                  onClick={onExitDrill}
                  className="h-9 px-3 bg-[#141c2b] hover:bg-rose-500/20 border border-[#1f2b3e] hover:border-rose-400/60 text-slate-200 hover:text-rose-100 rounded-sm font-mono text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>EXIT DRILL</span>
                </button>
              </div>
            </div>
          )}

          {/* Active In-Progress Drill Banner */}
          {activeSession && isDrillRunning && (
            <div className="bg-cyan-950/35 border border-cyan-400/55 rounded-sm px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-[#00e5ff] animate-pulse shrink-0" />
                <div>
                  <div className="font-mono text-[10px] font-bold tracking-wider text-cyan-300 uppercase">
                    DRILL IN PROGRESS // ROUND {activeSession.roundIndex + 1} OF{' '}
                    {activeSession.totalRounds}
                  </div>
                  <div className="font-display text-base font-bold uppercase text-white">
                    {activeSession.drill.title} &middot;{' '}
                    <span className="text-amber-300 tabular-nums">
                      {Math.max(0, Math.ceil(activeSession.remainingSec))}s LEFT
                    </span>{' '}
                    &middot; {activeSession.roundsPassed} PASSED
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onExitDrill}
                className="px-3 py-1 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/60 text-rose-100 rounded-sm font-mono text-[10px] font-bold flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>EXIT DRILL</span>
              </button>
            </div>
          )}

          {/* 4 VAR Academy Drills Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {drills.map((drill) => {
              const catBadge = formatCategoryBadge(drill.category);
              const saved = savedResultsMap[drill.id];
              const medalInfo = getMedalBadge(saved?.medal);
              const isThisActive =
                isDrillRunning && activeSession?.drill.id === drill.id;

              return (
                <article
                  key={drill.id}
                  className={`p-3.5 rounded-sm border flex flex-col justify-between gap-3 transition-colors ${
                    isThisActive
                      ? 'bg-cyan-500/10 border-[#00e5ff]'
                      : 'bg-[#06080d] border-[#1f2b3e] hover:border-amber-400/50'
                  }`}
                >
                  <div className="flex flex-col gap-2">
                    {/* Top Row: Icon, Category, Medal Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-sm bg-[#0d121c] border border-[#1f2b3e] flex items-center justify-center shrink-0">
                          {getDrillIcon(drill.id)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold tracking-wider ${catBadge.classes}`}
                            >
                              {catBadge.label}
                            </span>
                            <span className="font-mono text-[9px] font-bold text-slate-400">
                              {drill.durationSec}s · {drill.roundCount} ROUNDS
                            </span>
                          </div>
                          <h3 className="font-display text-lg font-extrabold tracking-wide uppercase text-white leading-tight mt-0.5 truncate">
                            {drill.title}
                          </h3>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 border rounded-[2px] font-mono text-[9px] font-extrabold flex items-center gap-1 shrink-0 ${medalInfo.classes}`}
                      >
                        {saved && saved.medal !== 'NONE' && (
                          <Medal className="w-3 h-3" />
                        )}
                        <span>{medalInfo.label}</span>
                      </span>
                    </div>

                    {/* Subtitle & Description */}
                    <div>
                      <div className="font-mono text-[11px] font-semibold text-cyan-300">
                        {drill.subtitle}
                      </div>
                      <p className="font-sans text-xs text-slate-300 leading-relaxed mt-1">
                        {drill.description}
                      </p>
                    </div>

                    {/* Key Skill Hint */}
                    <div className="bg-[#0d121c] border-l-2 border-[#ffb300] rounded-r-sm px-2.5 py-1.5 flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#ffb300] shrink-0 mt-0.5" />
                      <div className="font-sans text-[11px] text-amber-100 leading-snug">
                        <span className="font-mono text-[9px] font-bold tracking-wider uppercase text-[#ffb300] mr-1">
                          KEY SKILL:
                        </span>
                        {drill.keySkillHint}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Stats + Start 60s Drill CTA */}
                  <div className="pt-2 border-t border-[#1f2b3e] flex items-center justify-between gap-2">
                    <div className="font-mono text-[10px] text-slate-400 leading-tight">
                      <div>
                        BEST SCORE:{' '}
                        <span className="text-white font-bold tabular-nums">
                          {saved ? `${saved.bestScore}/100` : '--/100'}
                        </span>
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">
                        {saved
                          ? `PASS RATE: ${saved.roundsPassed}/${saved.totalRounds} ROUNDS`
                          : drill.recommendedRuleFocus}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartDrill(drill.id)}
                      className="h-9 px-3.5 bg-gradient-to-r from-amber-500 to-[#ffb300] hover:from-amber-400 hover:to-amber-300 border border-amber-200 text-slate-950 rounded-sm font-display text-sm font-extrabold tracking-wider uppercase flex items-center gap-1.5 shadow-[0_0_16px_rgba(255,179,0,0.22)] transition-all shrink-0"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {isThisActive
                          ? `RESTART ${drill.durationSec}s DRILL`
                          : `START ${drill.durationSec}s DRILL`}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#06080d] border-t border-[#1f2b3e] flex items-center justify-between gap-2 shrink-0">
          <span className="font-mono text-[10px] text-slate-400">
            GOLD &ge; 85 AVG &middot; SILVER &ge; 70 AVG &middot; BRONZE &ge; 50 AVG
          </span>

          <div className="flex items-center gap-2">
            {hasActiveSession && (
              <button
                type="button"
                onClick={onExitDrill}
                className="h-8 px-3 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/60 text-rose-100 rounded-sm font-mono text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>EXIT DRILL</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-4 bg-[#141c2b] hover:bg-[#1c273b] border border-[#1f2b3e] text-slate-200 rounded-sm font-mono text-xs font-bold transition-colors"
            >
              CLOSE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AcademyModal;
