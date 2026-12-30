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
        label: 'Gold',
        classes:
          'bg-gradient-to-r from-amber-500/20 to-yellow-400/15 text-yellow-200 border-yellow-300/45',
      };
    case 'SILVER':
      return {
        label: 'Silver',
        classes: 'bg-slate-300/12 text-slate-100 border-slate-300/35',
      };
    case 'BRONZE':
      return {
        label: 'Bronze',
        classes: 'bg-orange-600/15 text-orange-200 border-orange-400/35',
      };
    case 'NONE':
      return {
        label: 'No medal',
        classes: 'bg-slate-800/60 text-slate-400 border-white/[0.08]',
      };
    default:
      return {
        label: 'Not tried',
        classes: 'bg-white/[0.03] text-slate-400 border-white/[0.08]',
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
      className="fixed inset-0 z-50 bg-[#06080d]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="VAR Academy Timed Calibration Drills"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] bg-[#0d121c] border border-white/[0.08] rounded-2xl shadow-[0_32px_96px_rgba(0,0,0,0.78)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 bg-[#090d16]/85 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/12 border border-amber-400/25 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-[#ffb300]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-amber-300/90">
                Stockley Park VAR Academy
              </div>
              <h2 className="font-sans text-xl sm:text-2xl font-semibold tracking-tight text-white leading-tight mt-0.5">
                Calibration &amp; Law Drills
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Medal Counts */}
            <div className="px-3 py-1.5 bg-white/[0.03] border border-white/[0.07] rounded-xl flex items-center gap-3 text-xs">
              <span className="text-yellow-300 flex items-center gap-1.5 font-medium">
                <Trophy className="w-3.5 h-3.5" />
                <span>Gold</span>
                <span className="font-mono tabular-nums">
                  {goldCount}/{drills.length}
                </span>
              </span>
              <span className="text-slate-300 font-medium">
                Silver{' '}
                <span className="font-mono tabular-nums">{silverCount}</span>
              </span>
              <span className="text-orange-300 font-medium">
                Bronze{' '}
                <span className="font-mono tabular-nums">{bronzeCount}</span>
              </span>
            </div>

            {hasActiveSession && (
              <button
                type="button"
                onClick={onExitDrill}
                className="h-9 px-3.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-100 rounded-xl font-sans text-xs font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Exit drill</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close VAR Academy"
              className="w-9 h-9 bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-400/35 text-slate-300 hover:text-rose-200 rounded-xl flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 flex flex-col gap-5">
          {/* Drill Mastery Result Banner */}
          {activeSession && finished && (
            <div className="bg-gradient-to-br from-amber-950/40 via-[#111827]/80 to-cyan-950/25 border border-amber-400/30 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-300/35 flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5 text-yellow-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-amber-300">
                      Drill result
                    </span>
                    <span
                      className={`px-2 py-0.5 border rounded-full text-[11px] font-semibold flex items-center gap-1 leading-none ${
                        getMedalBadge(finished.medal).classes
                      }`}
                    >
                      <Medal className="w-3 h-3" />
                      {finished.medal === 'NONE'
                        ? 'No medal'
                        : `${getMedalBadge(finished.medal).label} medal earned`}
                    </span>
                  </div>
                  <h3 className="font-sans text-lg font-semibold text-white mt-1">
                    {activeSession.drill.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 mt-1.5">
                    <span className="flex items-center gap-1.5 text-emerald-300 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Passed</span>
                      <span className="font-mono tabular-nums">
                        {finished.roundsPassed}/{finished.totalRounds}
                      </span>
                    </span>
                    {sessionAvgScore !== null && (
                      <span>
                        Run score{' '}
                        <strong className="font-mono text-white tabular-nums">
                          {sessionAvgScore}/100
                        </strong>
                      </span>
                    )}
                    <span>
                      Best{' '}
                      <strong className="font-mono text-cyan-300 tabular-nums">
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
                  className="h-9 px-4 bg-[#ffb300] hover:bg-amber-400 text-slate-950 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry drill</span>
                </button>
                <button
                  type="button"
                  onClick={onExitDrill}
                  className="h-9 px-3.5 bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.09] hover:border-rose-400/35 text-slate-200 hover:text-rose-100 rounded-xl font-sans text-xs font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Exit drill</span>
                </button>
              </div>
            </div>
          )}

          {/* Active In-Progress Drill Banner */}
          {activeSession && isDrillRunning && (
            <div className="bg-cyan-950/30 border border-cyan-400/30 rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Clock className="w-4 h-4 text-[#00e5ff] animate-pulse shrink-0" />
                <div>
                  <div className="text-xs font-medium text-cyan-300">
                    In progress · Round{' '}
                    <span className="font-mono tabular-nums">
                      {activeSession.roundIndex + 1}/{activeSession.totalRounds}
                    </span>
                  </div>
                  <div className="font-sans text-sm font-semibold text-white mt-0.5">
                    {activeSession.drill.title} ·{' '}
                    <span className="font-mono text-amber-300 tabular-nums">
                      {Math.max(0, Math.ceil(activeSession.remainingSec))}s
                    </span>{' '}
                    left ·{' '}
                    <span className="font-mono tabular-nums">
                      {activeSession.roundsPassed}
                    </span>{' '}
                    passed
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onExitDrill}
                className="px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-100 rounded-lg font-sans text-xs font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Exit drill</span>
              </button>
            </div>
          )}

          {/* Drills Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {drills.map((drill) => {
              const catBadge = formatCategoryBadge(drill.category);
              const saved = savedResultsMap[drill.id];
              const medalInfo = getMedalBadge(saved?.medal);
              const isThisActive =
                isDrillRunning && activeSession?.drill.id === drill.id;

              return (
                <article
                  key={drill.id}
                  className={`p-5 rounded-xl border flex flex-col justify-between gap-4 transition-colors ${
                    isThisActive
                      ? 'bg-cyan-500/[0.08] border-cyan-400/50'
                      : 'bg-white/[0.025] border-white/[0.07] hover:border-amber-400/30'
                  }`}
                >
                  <div className="flex flex-col gap-3">
                    {/* Top Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-black/30 border border-white/[0.07] flex items-center justify-center shrink-0">
                          {getDrillIcon(drill.id)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 border rounded-md text-[10px] font-semibold leading-none ${catBadge.classes}`}
                            >
                              {catBadge.label}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {drill.durationSec}s · {drill.roundCount} rounds
                            </span>
                          </div>
                          <h3 className="font-sans text-base font-semibold text-white leading-snug mt-1 truncate">
                            {drill.title}
                          </h3>
                        </div>
                      </div>

                      <span
                        className={`px-2.5 py-1 border rounded-full text-[11px] font-medium flex items-center gap-1 shrink-0 leading-none ${medalInfo.classes}`}
                      >
                        {saved && saved.medal !== 'NONE' && (
                          <Medal className="w-3 h-3" />
                        )}
                        <span>{medalInfo.label}</span>
                      </span>
                    </div>

                    {/* Subtitle & Description */}
                    <div>
                      <div className="text-xs font-medium text-cyan-300/95">
                        {drill.subtitle}
                      </div>
                      <p className="font-sans text-sm text-slate-300 leading-relaxed mt-1.5">
                        {drill.description}
                      </p>
                    </div>

                    {/* Key Skill Callout */}
                    <div className="bg-amber-500/[0.06] border-l-2 border-[#ffb300]/75 rounded-r-lg px-3 py-2 flex items-start gap-2.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#ffb300] shrink-0 mt-0.5" />
                      <div className="font-sans text-xs text-amber-100/90 leading-relaxed">
                        <span className="font-semibold text-amber-300 mr-1">
                          Key skill:
                        </span>
                        {drill.keySkillHint}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Stats + CTA */}
                  <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-400 leading-snug min-w-0">
                      <div>
                        Best score:{' '}
                        <span className="font-mono text-white font-semibold tabular-nums">
                          {saved ? `${saved.bestScore}/100` : '--/100'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {saved ? (
                          <>
                            Pass rate:{' '}
                            <span className="font-mono tabular-nums">
                              {saved.roundsPassed}/{saved.totalRounds}
                            </span>{' '}
                            rounds
                          </>
                        ) : (
                          drill.recommendedRuleFocus
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartDrill(drill.id)}
                      className="h-9 px-4 bg-[#ffb300] hover:bg-amber-400 text-slate-950 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {isThisActive
                          ? `Restart ${drill.durationSec}s drill`
                          : `Start ${drill.durationSec}s drill`}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 sm:px-6 bg-[#090d16]/85 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-slate-400">
            Medals: <span className="text-yellow-300/90 font-medium">Gold</span>{' '}
            <span className="font-mono">&ge;85</span> ·{' '}
            <span className="text-slate-200 font-medium">Silver</span>{' '}
            <span className="font-mono">&ge;70</span> ·{' '}
            <span className="text-orange-300/90 font-medium">Bronze</span>{' '}
            <span className="font-mono">&ge;50</span> avg
          </span>

          <div className="flex items-center gap-2">
            {hasActiveSession && (
              <button
                type="button"
                onClick={onExitDrill}
                className="h-9 px-3.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-100 rounded-xl font-sans text-xs font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Exit drill</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.09] text-slate-200 rounded-xl font-sans text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AcademyModal;
