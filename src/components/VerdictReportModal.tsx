import React from 'react';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Box,
  Calendar,
  CheckCircle2,
  Eye,
  FolderOpen,
  Heart,
  HeartHandshake,
  MessageSquareQuote,
  Radio,
  Repeat2,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  Tv,
  XCircle,
  Zap,
} from 'lucide-react';
import { VerdictReportModalProps } from '../types/ui';
import {
  EvaluatedVerdict,
  LiveWatchEvaluation,
  SocialPostTemplate,
} from '../types/var';

function getGradeStyles(grade: EvaluatedVerdict['kmiGrade']): {
  bg: string;
  text: string;
  border: string;
} {
  switch (grade) {
    case 'A+':
    case 'A':
      return {
        bg: 'bg-emerald-500/20',
        text: 'text-emerald-300',
        border: 'border-emerald-400/60',
      };
    case 'B':
      return {
        bg: 'bg-cyan-500/20',
        text: 'text-cyan-300',
        border: 'border-cyan-400/60',
      };
    case 'C':
      return {
        bg: 'bg-amber-500/20',
        text: 'text-amber-300',
        border: 'border-amber-400/60',
      };
    case 'F':
      return {
        bg: 'bg-rose-500/20',
        text: 'text-rose-300',
        border: 'border-rose-500/60',
      };
  }
}

function getTimingGradeClasses(
  grade: LiveWatchEvaluation['timingGrade']
): string {
  switch (grade) {
    case 'INSTANT':
    case 'CLEAN_HOLD':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60';
    case 'GOOD':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60';
    case 'EARLY':
    case 'LATE':
      return 'bg-amber-500/20 text-amber-300 border-amber-400/60';
    case 'MISSED':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/60';
  }
}

function getSocialBadge(
  badge: SocialPostTemplate['badge'],
  homeCode: string,
  awayCode: string
): { label: string; classes: string } {
  switch (badge) {
    case 'home':
      return {
        label: homeCode,
        classes: 'bg-blue-500/20 text-blue-300 border-blue-400/40',
      };
    case 'away':
      return {
        label: awayCode,
        classes: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
      };
    case 'pundit':
      return {
        label: 'PUNDIT',
        classes: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
      };
    case 'pgmol':
      return {
        label: 'OFFICIAL / TRACKING',
        classes: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40',
      };
    case 'neutral':
      return {
        label: 'NEUTRAL',
        classes: 'bg-slate-700/50 text-slate-300 border-slate-500/40',
      };
  }
}

export const VerdictReportModal: React.FC<VerdictReportModalProps> = ({
  incident,
  verdict,
  calibration,
  career,
  liveWatchTiming,
  onNextIncident,
  onNextBlitz,
  onNextLiveWatch,
  onReplayIncident,
  onReplayStadiumReaction,
  onShowProofIn3D,
  onOpenCaseSelector,
  onOpenMatchdaySummary,
}) => {
  const { groundTruth } = incident;
  const correctOption = incident.rulingOptions.find(
    (r) => r.id === groundTruth.correctRulingId
  );
  const gradeStyle = getGradeStyles(verdict.kmiGrade);

  const userDeltaCm =
    calibration.defenderLineX !== null && calibration.attackerLineX !== null
      ? Math.round((calibration.defenderLineX - calibration.attackerLineX) * 1000) /
        10
      : null;

  const fanTrustScore =
    verdict.fanTrustScore ??
    Math.round(
      (verdict.fanOutcome.homeSentiment +
        verdict.fanOutcome.awaySentiment +
        verdict.fanOutcome.neutralSentiment) /
        3
    );

  const mdEntries = career.matchday?.entries ?? [];
  const mdTarget = career.matchday?.targetMatches ?? 5;
  const mdNumber = career.matchday?.matchdayNumber ?? 1;
  const mdCount = mdEntries.length;
  const mdReady = mdCount >= mdTarget;

  const gltTruth = groundTruth.gltTruth;
  const showSpatialTruth =
    !groundTruth.offsideTruth && Boolean(groundTruth.spatialTruth);
  const hasGltAndSpatial = Boolean(gltTruth) && showSpatialTruth;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#06080d]/90 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Official PGMOL KMI Verdict Report"
    >
      <div className="w-full max-w-5xl max-h-[94vh] bg-[#0d121c] border border-[#1f2b3e] rounded-sm shadow-[0_24px_80px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden">
        {/* 1. OFFICIAL STADIUM ANNOUNCEMENT BANNER */}
        <div
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            verdict.isDecisionCorrect
              ? 'bg-gradient-to-r from-emerald-950/90 via-[#0d121c] to-[#0d121c] border-emerald-500/45'
              : 'bg-gradient-to-r from-rose-950/90 via-[#0d121c] to-[#0d121c] border-rose-500/50'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-sm border flex items-center justify-center shrink-0 ${
                verdict.isDecisionCorrect
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                  : 'bg-rose-500/20 border-rose-500/60 text-rose-300'
              }`}
            >
              {verdict.isDecisionCorrect ? (
                <ShieldCheck className="w-6 h-6" />
              ) : (
                <ShieldAlert className="w-6 h-6" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold tracking-widest text-slate-400 uppercase flex items-center gap-1">
                  <Radio className="w-3 h-3 text-[#00e5ff]" />
                  OFFICIAL STADIUM VAR ANNOUNCEMENT //{' '}
                  {liveWatchTiming || incident.liveWatch
                    ? `LIVE WATCH`
                    : incident.isProcedural
                      ? `BLITZ #${incident.blitzSeed ?? incident.index}`
                      : `#${String(incident.index).padStart(2, '0')}`}
                </span>
                <span
                  className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold ${
                    verdict.isProtocolOptimal
                      ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-300'
                      : verdict.isDecisionCorrect
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                        : 'bg-rose-500/15 border-rose-500/50 text-rose-300'
                  }`}
                >
                  {verdict.isProtocolOptimal
                    ? 'IFAB PROTOCOL OPTIMAL'
                    : verdict.isDecisionCorrect
                      ? 'SUB-OPTIMAL PROTOCOL'
                      : 'KMI PANEL OVERTURN'}
                </span>
              </div>

              <h2
                className={`font-display text-2xl sm:text-3xl font-extrabold tracking-wider uppercase leading-none mt-1 ${
                  verdict.isDecisionCorrect ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {verdict.isDecisionCorrect
                  ? 'CORRECT VAR CALL'
                  : 'CRITICAL VAR ERROR'}
              </h2>
            </div>
          </div>

          {/* KMI Grade & Score Block */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="text-right">
              <div className="font-mono text-[10px] text-slate-400 uppercase tracking-wider">
                OVERALL KMI SCORE
              </div>
              <div className="font-mono text-xl font-extrabold text-white tabular-nums leading-tight">
                {verdict.totalScore}
                <span className="text-xs text-slate-400">/100</span>
              </div>
              <div className="font-mono text-[10px] text-cyan-300">
                {verdict.speedBonusNote}
              </div>
            </div>

            <div
              className={`w-14 h-14 rounded-sm border-2 flex flex-col items-center justify-center ${gradeStyle.bg} ${gradeStyle.border}`}
            >
              <span className="font-mono text-[8px] font-bold tracking-widest text-slate-300 uppercase">
                KMI
              </span>
              <span
                className={`font-display text-3xl font-extrabold leading-none ${gradeStyle.text}`}
              >
                {verdict.kmiGrade}
              </span>
            </div>
          </div>
        </div>

        {/* 2. FAN TRUST & MATCHDAY WEEKEND PROGRESS STRIP */}
        <div className="px-4 py-2 bg-[#06080d] border-b border-[#1f2b3e] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 font-mono text-[11px]">
              <HeartHandshake className="w-4 h-4 text-[#00e5ff]" />
              <span className="text-slate-400 uppercase">FAN TRUST INDEX:</span>
              <span
                className={`font-extrabold tabular-nums ${
                  fanTrustScore >= 70
                    ? 'text-emerald-300'
                    : fanTrustScore >= 45
                      ? 'text-amber-300'
                      : 'text-rose-300'
                }`}
              >
                {fanTrustScore}%
              </span>
            </div>

            <span className="text-slate-700 font-mono text-xs">|</span>

            <div className="flex items-center gap-2 font-mono text-[11px]">
              <Calendar className="w-3.5 h-3.5 text-[#ffb300]" />
              <span className="text-slate-300 font-bold">
                MATCHDAY #{mdNumber}: MATCH {mdCount}/{mdTarget}
              </span>
              <div className="flex items-center gap-1">
                {Array.from({ length: mdTarget }).map((_, idx) => {
                  const entry = mdEntries[idx];
                  return (
                    <span
                      key={idx}
                      className={`w-4 h-2 rounded-[1px] border ${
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
          </div>

          {onOpenMatchdaySummary && (
            <button
              type="button"
              onClick={onOpenMatchdaySummary}
              className={`px-2.5 py-1 rounded-sm border font-mono text-[10px] font-bold tracking-wider flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                mdReady
                  ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400 text-emerald-200 animate-pulse'
                  : 'bg-[#141c2b] hover:bg-cyan-500/15 border-[#1f2b3e] hover:border-cyan-400/50 text-cyan-300'
              }`}
            >
              <Calendar className="w-3 h-3" />
              <span>
                {mdReady
                  ? 'MATCHDAY REVIEW READY →'
                  : `MATCHDAY REVIEW (${mdCount}/${mdTarget})`}
              </span>
            </button>
          )}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* LEFT COLUMN (7 cols): Live Watch Timing + Technical KMI Review + Calibration/GLT + Process Audit */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            {/* Live Match Intervention Timing Card (when Live Watch evaluation is provided) */}
            {liveWatchTiming && (
              <div className="bg-gradient-to-r from-rose-950/45 via-[#06080d] to-[#06080d] border border-rose-500/45 rounded-sm p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2b3e] pb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Timer className="w-4 h-4 text-rose-400" />
                    <h3 className="font-display text-base font-bold tracking-wider uppercase text-white">
                      LIVE MATCH INTERVENTION TIMING
                    </h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 border rounded-[2px] font-mono text-[10px] font-extrabold tracking-wider ${getTimingGradeClasses(
                      liveWatchTiming.timingGrade
                    )}`}
                  >
                    {liveWatchTiming.timingGrade}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div className="bg-[#0d121c] border border-[#1f2b3e] rounded-sm px-2.5 py-1.5">
                    <div className="text-[9px] text-slate-400 uppercase">
                      TIMING SCORE
                    </div>
                    <div className="text-base font-extrabold text-white tabular-nums mt-0.5">
                      {liveWatchTiming.timingScore}
                      <span className="text-[11px] text-slate-400">/100</span>
                    </div>
                  </div>

                  <div className="bg-[#0d121c] border border-[#1f2b3e] rounded-sm px-2.5 py-1.5">
                    <div className="text-[9px] text-slate-400 uppercase">
                      STOP PLAY AT
                    </div>
                    <div className="text-base font-extrabold text-cyan-300 tabular-nums mt-0.5">
                      {liveWatchTiming.stopTimeSec !== null
                        ? `${liveWatchTiming.stopTimeSec.toFixed(2)}s`
                        : 'NO STOP'}
                    </div>
                  </div>

                  <div className="bg-[#0d121c] border border-cyan-500/35 rounded-sm px-2.5 py-1.5">
                    <div className="text-[9px] text-cyan-300 uppercase">
                      COMBINED SCORE
                    </div>
                    <div className="text-base font-extrabold text-emerald-300 tabular-nums mt-0.5">
                      {liveWatchTiming.combinedScore}
                      <span className="text-[11px] text-slate-400">/100</span>
                    </div>
                  </div>
                </div>

                <p className="font-sans text-xs text-slate-200 leading-snug">
                  {liveWatchTiming.timingNote}
                </p>
              </div>
            )}

            {/* Transmitted vs Ground Truth Ruling Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm p-2.5">
                <div className="font-mono text-[9px] font-bold tracking-widest text-slate-400 uppercase">
                  YOUR TRANSMITTED RULING
                </div>
                <div
                  className={`font-display text-base font-bold uppercase mt-0.5 ${
                    verdict.isDecisionCorrect
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {verdict.selectedRuling.label}
                </div>
                <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                  {verdict.selectedRuling.actionType.replace(/_/g, ' ')}
                </div>
              </div>

              <div className="bg-[#06080d] border border-cyan-500/35 rounded-sm p-2.5">
                <div className="font-mono text-[9px] font-bold tracking-widest text-cyan-300 uppercase">
                  PGMOL KMI BENCHMARK
                </div>
                <div className="font-display text-base font-bold uppercase text-white mt-0.5">
                  {correctOption ? correctOption.label : groundTruth.summaryTitle}
                </div>
                <div className="font-mono text-[10px] text-cyan-300/80 mt-0.5">
                  {groundTruth.lawArticle}
                </div>
              </div>
            </div>

            {/* Ground Truth & Technical Review */}
            <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 border-b border-[#1f2b3e] pb-1.5">
                <div className="flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#00e5ff]" />
                  <h3 className="font-display text-base font-bold tracking-wider uppercase text-white">
                    PGMOL KMI TECHNICAL REVIEW
                  </h3>
                </div>
                <span className="px-2 py-0.5 bg-[#141c2b] border border-[#1f2b3e] rounded-[2px] font-mono text-[10px] font-bold text-amber-300">
                  {groundTruth.lawArticle}
                </span>
              </div>

              <div className="font-display text-base font-bold text-cyan-300 uppercase">
                {groundTruth.summaryTitle}
              </div>
              <p className="font-sans text-xs text-slate-200 leading-relaxed">
                {groundTruth.technicalExplanation}
              </p>

              {/* Offside Ground Truth vs Your Calibration Comparison */}
              {groundTruth.offsideTruth && (
                <div className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#1f2b3e]">
                  <div className="bg-[#0d121c] border border-cyan-500/30 rounded-sm p-2">
                    <div className="font-mono text-[9px] font-bold tracking-wider text-cyan-300 uppercase mb-1">
                      HAWK-EYE / SAOT TRUTH
                    </div>
                    <div className="space-y-0.5 font-mono text-[11px] tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          DEF LINE ({groundTruth.offsideTruth.defenderBodyPart}):
                        </span>
                        <span className="text-blue-300 font-bold">
                          {groundTruth.offsideTruth.defenderLineX.toFixed(2)}m
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">
                          ATT LINE ({groundTruth.offsideTruth.attackerBodyPart}):
                        </span>
                        <span className="text-rose-300 font-bold">
                          {groundTruth.offsideTruth.attackerLineX.toFixed(2)}m
                        </span>
                      </div>
                      <div className="flex justify-between pt-0.5 border-t border-white/10">
                        <span className="text-slate-400">
                          TRUE MARGIN (KICK F{groundTruth.kickFrame ?? '--'}):
                        </span>
                        <span
                          className={`font-bold ${
                            groundTruth.offsideTruth.isOffside
                              ? 'text-rose-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {groundTruth.offsideTruth.marginCm > 0 ? '+' : ''}
                          {groundTruth.offsideTruth.marginCm.toFixed(1)} cm (
                          {groundTruth.offsideTruth.isOffside
                            ? 'OFFSIDE'
                            : 'ONSIDE'}
                          )
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#0d121c] border border-[#1f2b3e] rounded-sm p-2">
                    <div className="font-mono text-[9px] font-bold tracking-wider text-slate-300 uppercase mb-1">
                      YOUR VOR CALIBRATION
                    </div>
                    <div className="space-y-0.5 font-mono text-[11px] tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-400">BLUE DEF LINE:</span>
                        <span className="text-blue-300 font-bold">
                          {calibration.defenderLineX !== null
                            ? `${calibration.defenderLineX.toFixed(2)}m`
                            : 'NOT PLACED'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">RED ATT LINE:</span>
                        <span className="text-rose-300 font-bold">
                          {calibration.attackerLineX !== null
                            ? `${calibration.attackerLineX.toFixed(2)}m`
                            : 'NOT PLACED'}
                        </span>
                      </div>
                      <div className="flex justify-between pt-0.5 border-t border-white/10">
                        <span className="text-slate-400">
                          YOUR DELTA (KICK F{calibration.kickFrame ?? '--'}):
                        </span>
                        <span className="text-slate-100 font-bold">
                          {userDeltaCm !== null
                            ? `${userDeltaCm > 0 ? '+' : ''}${userDeltaCm.toFixed(1)} cm`
                            : calibration.saotEnabled
                              ? 'SAOT 3D USED'
                              : 'UNMEASURED'}
                        </span>
                      </div>
                      {verdict.calibrationAccuracyCm !== null && (
                        <div className="flex justify-between text-[10px] text-cyan-300">
                          <span>LINE ACCURACY ERROR:</span>
                          <span className="font-bold">
                            ±{verdict.calibrationAccuracyCm} cm
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Hawk-Eye GLT Millimeter Truth & Spatial Ground Truth */}
              {(gltTruth || showSpatialTruth) && (
                <div
                  className={`mt-1 pt-2 border-t border-[#1f2b3e] grid gap-2 ${
                    hasGltAndSpatial
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {gltTruth && (
                    <div
                      className={`bg-[#0d121c] border rounded-sm p-2.5 flex flex-col gap-1.5 ${
                        gltTruth.isGoal
                          ? 'border-emerald-400/50'
                          : 'border-rose-400/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold tracking-wider text-emerald-300 uppercase flex items-center gap-1">
                          <ScanLine className="w-3.5 h-3.5" />
                          HAWK-EYE GLT MILLIMETER TRUTH
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[10px] font-extrabold ${
                            gltTruth.isGoal
                              ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
                              : 'bg-rose-500/20 border border-rose-400/60 text-rose-200'
                          }`}
                        >
                          {gltTruth.headline}
                        </span>
                      </div>

                      <div className="space-y-0.5 font-mono text-[11px] tabular-nums">
                        <div className="flex justify-between">
                          <span className="text-slate-400">GLT CALL:</span>
                          <span
                            className={`font-bold ${
                              gltTruth.isGoal
                                ? 'text-emerald-300'
                                : 'text-rose-300'
                            }`}
                          >
                            {gltTruth.isGoal ? 'GOAL AWARDED' : 'NO GOAL'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">MARGIN TO LINE:</span>
                          <span className="text-white font-bold">
                            {gltTruth.marginMm > 0 ? '+' : ''}
                            {gltTruth.marginMm.toFixed(1)} mm
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">
                            LINE X / KEY FRAME:
                          </span>
                          <span className="text-cyan-300 font-bold">
                            {gltTruth.goalLineX.toFixed(2)}m · F{gltTruth.keyFrame}
                          </span>
                        </div>
                        <div className="flex justify-between text-[10px] pt-1 border-t border-white/10">
                          <span className="text-slate-400">
                            GLT 3D REPLAY USED:
                          </span>
                          <span
                            className={
                              calibration.gltReplayActive
                                ? 'text-emerald-300 font-bold'
                                : 'text-slate-400 font-bold'
                            }
                          >
                            {calibration.gltReplayActive
                              ? 'INSPECTED'
                              : 'NOT OPENED'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {showSpatialTruth && groundTruth.spatialTruth && (
                    <div className="bg-[#0d121c] border border-cyan-500/30 rounded-sm p-2.5 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold tracking-wider text-cyan-300 uppercase">
                          SPATIAL TRUTH // {groundTruth.spatialTruth.label}
                        </span>
                        <span className="px-1.5 py-0.5 bg-cyan-500/15 border border-cyan-400/40 rounded-[2px] font-mono text-[10px] font-bold text-white shrink-0">
                          {groundTruth.spatialTruth.measuredValue}
                        </span>
                      </div>
                      <p className="font-sans text-[11px] text-slate-300 leading-snug">
                        {groundTruth.spatialTruth.detail}
                      </p>
                      <div className="font-mono text-[10px] text-slate-400 flex flex-wrap gap-3 pt-1 border-t border-white/10 mt-auto">
                        <span>
                          3D LASER:{' '}
                          {calibration.lineLaserEnabled ? 'ENGAGED' : 'NOT USED'}
                        </span>
                        <span>
                          CONTACT PINS: {calibration.pinnedContacts.length}
                        </span>
                        {groundTruth.contactFrame !== undefined && (
                          <span>KEY FRAME: F{groundTruth.contactFrame}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Process Audit Checklist */}
            <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between border-b border-[#1f2b3e] pb-1.5">
                <span className="font-display text-sm font-bold tracking-wider uppercase text-slate-100">
                  STOCKLEY PARK PROCESS AUDIT
                </span>
                <span className="font-mono text-[11px] font-bold text-cyan-300 tabular-nums">
                  PROCESS: {verdict.processScore}/100
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {verdict.processChecklist.map((item) => (
                  <div
                    key={item.label}
                    className={`p-2 rounded-sm border flex flex-col gap-1 ${
                      item.passed
                        ? 'bg-emerald-500/10 border-emerald-500/35'
                        : 'bg-rose-500/10 border-rose-500/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-slate-100 truncate">
                        {item.label}
                      </span>
                      <span
                        className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-bold flex items-center gap-0.5 shrink-0 ${
                          item.passed
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'bg-rose-500/25 text-rose-300'
                        }`}
                      >
                        {item.passed ? (
                          <>
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            PASS
                          </>
                        ) : (
                          <>
                            <XCircle className="w-2.5 h-2.5" />
                            FAIL
                          </>
                        )}
                      </span>
                    </div>
                    <p className="font-sans text-[11px] text-slate-300 leading-snug">
                      {item.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (5 cols): What The Fans Think ("MATCHDAY PULSE") */}
          <div className="lg:col-span-5 bg-[#06080d] border border-[#1f2b3e] rounded-sm p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between border-b border-[#1f2b3e] pb-1.5">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#ffb300]" />
                <h3 className="font-display text-base font-bold tracking-wider uppercase text-white">
                  WHAT THE FANS THINK // MATCHDAY PULSE
                </h3>
              </div>
              <span className="px-1.5 py-0.5 bg-rose-500/15 border border-rose-500/40 rounded-[2px] font-mono text-[9px] font-bold text-rose-300">
                LIVE REACTION
              </span>
            </div>

            <div className="font-display text-base font-bold text-amber-300 uppercase leading-tight">
              {verdict.fanOutcome.headline}
            </div>

            {/* 3-Column Fan Sentiment Meter */}
            <div className="grid grid-cols-3 gap-2 bg-[#0d121c] border border-[#1f2b3e] rounded-sm p-2">
              {[
                {
                  label: `${incident.homeTeam.code} FANS`,
                  pct: verdict.fanOutcome.homeSentiment,
                  color: incident.homeTeam.kit.primary,
                },
                {
                  label: `${incident.awayTeam.code} FANS`,
                  pct: verdict.fanOutcome.awaySentiment,
                  color: incident.awayTeam.kit.primary,
                },
                {
                  label: 'NEUTRALS',
                  pct: verdict.fanOutcome.neutralSentiment,
                  color: '#00e5ff',
                },
              ].map((col) => {
                const clamped = Math.max(0, Math.min(100, col.pct));
                return (
                  <div key={col.label} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-slate-400 font-bold truncate">
                        {col.label}
                      </span>
                      <span className="text-white font-extrabold tabular-nums">
                        {clamped}%
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#06080d] border border-[#1f2b3e] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700 ease-out"
                        style={{
                          width: `${clamped}%`,
                          backgroundColor: col.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pundit Studio Verdict Quote Box */}
            <div className="bg-[#141c2b]/80 border-l-2 border-[#ffb300] rounded-r-sm p-2.5 flex gap-2">
              <MessageSquareQuote className="w-4 h-4 text-[#ffb300] shrink-0 mt-0.5" />
              <div>
                <div className="font-mono text-[9px] font-bold tracking-widest text-amber-300 uppercase">
                  STUDIO PUNDIT VERDICT
                </div>
                <p className="font-sans text-xs italic text-slate-200 leading-snug mt-0.5">
                  &ldquo;{verdict.fanOutcome.punditVerdict}&rdquo;
                </p>
              </div>
            </div>

            {/* Live Social Media Feed */}
            <div className="flex flex-col gap-2 max-h-[290px] overflow-y-auto pr-0.5">
              {verdict.fanOutcome.posts.map((post, idx) => {
                const badgeInfo = getSocialBadge(
                  post.badge,
                  incident.homeTeam.code,
                  incident.awayTeam.code
                );
                return (
                  <article
                    key={`${post.handle}-${idx}`}
                    className="bg-[#0d121c] border border-[#1f2b3e] rounded-sm p-2 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-sans text-xs font-bold text-white truncate">
                          {post.displayName}
                        </span>
                        {post.verified && (
                          <BadgeCheck className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                        )}
                        <span className="font-mono text-[10px] text-slate-400 truncate">
                          {post.handle}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-1 py-[1px] border rounded-[2px] font-mono text-[8px] font-bold ${badgeInfo.classes}`}
                        >
                          {badgeInfo.label}
                        </span>
                        <span className="font-mono text-[9px] text-slate-500">
                          {post.timeAgo}
                        </span>
                      </div>
                    </div>

                    <p className="font-sans text-[11px] text-slate-200 leading-snug">
                      {post.text}
                    </p>

                    <div className="flex items-center gap-4 font-mono text-[10px] text-slate-400 pt-0.5">
                      <span className="flex items-center gap-1">
                        <Heart className="w-3 h-3 text-rose-400" />
                        {post.likes}
                      </span>
                      <span className="flex items-center gap-1">
                        <Repeat2 className="w-3 h-3 text-emerald-400" />
                        {post.reposts}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>

        {/* 5. ACTION FOOTER */}
        <div className="px-4 py-2.5 bg-[#06080d] border-t border-[#1f2b3e] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReplayIncident}
              className="h-9 px-3 bg-[#141c2b] hover:bg-[#1b263b] border border-[#1f2b3e] hover:border-slate-400 text-slate-200 rounded-sm font-mono text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>REPLAY INCIDENT</span>
            </button>

            {onShowProofIn3D && (
              <button
                type="button"
                onClick={onShowProofIn3D}
                className="h-9 px-3.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/75 text-emerald-200 rounded-sm font-mono text-xs font-extrabold tracking-wide flex items-center gap-1.5 shadow-[0_0_16px_rgba(16,185,129,0.22)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                <Box className="w-3.5 h-3.5 text-emerald-300" />
                <span>SHOW PROOF IN 3D</span>
              </button>
            )}

            {onReplayStadiumReaction && (
              <button
                type="button"
                onClick={onReplayStadiumReaction}
                className="h-9 px-3 bg-[#141c2b] hover:bg-amber-500/15 border border-amber-500/45 text-amber-200 rounded-sm font-mono text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <Tv className="w-3.5 h-3.5 text-[#ffb300]" />
                <span>WATCH STADIUM</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCaseSelector}
              className="h-9 px-3 bg-[#141c2b] hover:bg-[#1b263b] border border-[#1f2b3e] hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#00e5ff]" />
              <span>ALL CASES</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenMatchdaySummary && (
              <button
                type="button"
                onClick={onOpenMatchdaySummary}
                className={`h-9 px-3.5 rounded-sm border font-mono text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                  mdReady
                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400 text-emerald-200'
                    : 'bg-[#141c2b] hover:bg-[#1b263b] border-[#1f2b3e] text-slate-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>MATCHDAY REVIEW</span>
              </button>
            )}

            {onNextLiveWatch && (
              <button
                type="button"
                onClick={onNextLiveWatch}
                className="h-9 px-4 bg-rose-500/25 hover:bg-rose-500/35 border border-rose-300/70 text-rose-100 rounded-sm font-display text-base font-extrabold tracking-wider uppercase flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
              >
                <Eye className="w-4 h-4 text-rose-300" />
                <span>NEXT LIVE WATCH</span>
              </button>
            )}

            {incident.isProcedural && onNextBlitz && (
              <button
                type="button"
                onClick={onNextBlitz}
                className="h-9 px-4 bg-violet-500/25 hover:bg-violet-500/35 border border-violet-300/70 text-violet-100 rounded-sm font-display text-base font-extrabold tracking-wider uppercase flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
              >
                <Zap className="w-4 h-4 text-[#ffb300]" />
                <span>NEXT BLITZ CASE</span>
              </button>
            )}

            <button
              type="button"
              onClick={onNextIncident}
              className="h-9 px-5 bg-gradient-to-r from-cyan-500 to-[#00e5ff] hover:from-cyan-400 hover:to-cyan-300 border border-cyan-200 text-slate-950 rounded-sm font-display text-base font-extrabold tracking-wider uppercase flex items-center gap-1.5 shadow-[0_0_20px_rgba(0,229,255,0.3)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
            >
              <span>NEXT INCIDENT</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VerdictReportModal;
