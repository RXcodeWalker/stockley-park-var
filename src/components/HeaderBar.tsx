import React from 'react';
import {
  Award,
  Calendar,
  Clock,
  Eye,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  LogOut,
  Maximize2,
  Minimize2,
  Radio,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { HeaderBarProps } from '../types/ui';
import { formatCategoryBadge, getCareerSummary } from './varUiHelpers';

function formatCheckClock(elapsedSec: number): string {
  const safe = Math.max(0, Math.floor(elapsedSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  incident,
  totalCuratedCount,
  career,
  elapsedSec,
  muted,
  cinemaMode,
  operatorMode,
  playMode,
  academySession,
  liveWatchSession,
  onChangeOperatorMode,
  onToggleMute,
  onToggleCinemaMode,
  onOpenCaseSelector,
  onOpenProtocolGuide,
  onStartBlitz,
  onStartLiveWatch,
  onOpenAcademy,
  onOpenMatchdaySummary,
  onExitSpecialMode,
}) => {
  const isPro = operatorMode === 'pro';
  const { accuracyPct, rank } = getCareerSummary(career);
  const categoryBadge = formatCategoryBadge(incident.category);

  const mdEntries = career.matchday?.entries ?? [];
  const mdTarget = career.matchday?.targetMatches ?? 5;
  const mdReady = mdEntries.length >= mdTarget;

  const isLiveWatch = playMode === 'live_watch' || Boolean(liveWatchSession?.active);
  const isAcademy = playMode === 'academy' || Boolean(academySession?.active);
  const isSpecialMode = isLiveWatch || isAcademy;

  const isOver60 = elapsedSec > 60;
  const isOver75 = elapsedSec > 75;
  const clockClasses = isOver75
    ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
    : isOver60
      ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
      : 'border-[#1f2b3e] bg-[#141c2b] text-cyan-300';

  return (
    <header className="vor-chassis w-full min-h-12 px-2.5 py-1 border-b flex flex-wrap items-center justify-between gap-x-2 gap-y-1 shrink-0 select-none relative z-20">
      {/* Left: VOR Identity, Active Mode, Category & Incident Title */}
      <div className="flex items-center gap-1.5 min-w-[min(100%,240px)] flex-1 overflow-hidden">
        <div className="vor-well flex items-center gap-1.5 px-2 py-1 border rounded-sm shrink-0">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#ff2e4c]" />
          </span>
          <Radio className="w-3.5 h-3.5 text-[#00e5ff]" />
          <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-slate-100 whitespace-nowrap tabular-nums">
            {isPro && <span className="hidden 2xl:inline text-slate-400">STOCKLEY PARK // </span>}
            VOR-01
          </span>
        </div>

        {/* Active Match Fixture Badge (Pro / wide screens) */}
        {isPro && (
          <div className="vor-well hidden 2xl:flex items-center gap-1.5 px-2 py-1 border rounded-sm font-mono text-[11px] shrink-0">
            <span
              className="w-1.5 h-3 rounded-[1px]"
              style={{ backgroundColor: incident.homeTeam.kit.primary }}
            />
            <span className="font-bold text-slate-100 tracking-wider">{incident.homeTeam.code}</span>
            <span className="px-1.5 bg-[#121a28] border border-white/10 text-white font-bold rounded-[2px] tabular-nums">
              {incident.homeTeam.score} - {incident.awayTeam.score}
            </span>
            <span className="font-bold text-slate-100 tracking-wider">{incident.awayTeam.code}</span>
            <span
              className="w-1.5 h-3 rounded-[1px]"
              style={{ backgroundColor: incident.awayTeam.kit.primary }}
            />
            <span className="text-[#ffb300] font-semibold ml-1 tabular-nums">{incident.minute}</span>
          </div>
        )}

        {/* Mode / Category Chips & Incident Title */}
        <div className="flex items-center gap-1.5 min-w-0">
          {isLiveWatch && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-[0.1em] border rounded-sm shrink-0 bg-rose-500/20 text-rose-200 border-rose-400/60 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
              <span>LIVE WATCH</span>
            </span>
          )}
          {isAcademy && academySession && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-[0.1em] border rounded-sm shrink-0 bg-amber-500/20 text-amber-200 border-amber-400/60 tabular-nums">
              ACADEMY R{academySession.roundIndex + 1}/{academySession.totalRounds}
            </span>
          )}
          <span
            className={`px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-[0.1em] border rounded-sm shrink-0 ${categoryBadge.classes}`}
          >
            {isPro ? categoryBadge.label : categoryBadge.shortLabel}
          </span>
          {incident.isProcedural && !isSpecialMode && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-[0.1em] border rounded-sm shrink-0 bg-violet-500/20 text-violet-200 border-violet-400/50 tabular-nums">
              BLITZ #{incident.blitzSeed ?? incident.index}
            </span>
          )}
          <span className="font-display text-sm sm:text-base font-bold tracking-[0.04em] uppercase text-slate-100 truncate">
            {isAcademy && academySession
              ? academySession.drill.title
              : incident.isProcedural || isLiveWatch
                ? incident.title
                : `#${String(incident.index).padStart(2, '0')} ${incident.title}`}
          </span>
        </div>
      </div>

      {/* Center + Right Controls: cleanly wrap on narrow tablets without colliding */}
      <div className="flex flex-wrap items-center justify-end gap-1.5 max-w-full">
        {/* Two-Tier Operator Mode Segmented Toggle */}
        <div
          className="vor-well flex items-center border rounded-sm p-0.5 gap-0.5"
          role="group"
          aria-label="Operator Mode"
        >
          <button
            type="button"
            onClick={() => onChangeOperatorMode('standard')}
            aria-pressed={operatorMode === 'standard'}
            title="Standard Mode (Assisted): Guided workflow, plain-English controls, uncluttered viewport"
            className={`h-7 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-[0.08em] transition-colors ${
              operatorMode === 'standard'
                ? 'vor-key-sheen bg-cyan-500/25 border border-[#00e5ff]/85 text-cyan-100 shadow-[0_0_8px_rgba(0,229,255,0.2)]'
                : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141c2b]'
            }`}
          >
            STANDARD
          </button>
          <button
            type="button"
            onClick={() => onChangeOperatorMode('pro')}
            aria-pressed={operatorMode === 'pro'}
            title="Pro VOR Mode: Full broadcast telemetry, EVS jog wheel, multi-view matrix & 1cm micro-nudge"
            className={`h-7 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-[0.08em] transition-colors ${
              operatorMode === 'pro'
                ? 'vor-key-sheen bg-amber-500/25 border border-[#ffb300]/85 text-amber-100 shadow-[0_0_8px_rgba(255,179,0,0.2)]'
                : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141c2b]'
            }`}
          >
            PRO VOR
          </button>
        </div>

        {/* Live Check Clock */}
        <div
          className={`vor-key-sheen flex items-center gap-1 px-2 py-1 border rounded-sm font-mono text-xs font-semibold transition-colors ${clockClasses}`}
          title="Elapsed VAR check duration (Target <= 60s)"
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          {isPro && (
            <span className="hidden 2xl:inline text-[10px] uppercase tracking-[0.1em] opacity-80">
              CHECK:
            </span>
          )}
          <span className="tabular-nums font-bold tracking-wider">{formatCheckClock(elapsedSec)}</span>
        </div>

        {/* Matchday Weekend Progress Pill (Pro VOR only to keep Standard header calm) */}
        {isPro && (
          <button
            type="button"
            onClick={onOpenMatchdaySummary}
            title="Open 5-Match Matchday Weekend Review"
            className={`vor-key-sheen h-8 px-2 border rounded-sm font-mono text-[10px] font-bold flex items-center gap-1.5 transition-colors ${
              mdReady
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30'
                : 'vor-well text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-[#00e5ff]" />
            <span className="tabular-nums">
              MD {mdEntries.length}/{mdTarget}
            </span>
          </button>
        )}

        {/* Career Rank Badge (6-tier progression) */}
        <div
          className="vor-well hidden lg:flex items-center gap-1.5 px-2 py-1 border rounded-sm shrink-0"
          title={
            accuracyPct !== null
              ? `Career Rank: ${rank.label} (${accuracyPct}% accuracy)`
              : `Career Rank: ${rank.label}`
          }
        >
          <Award className="w-3.5 h-3.5 text-[#ffb300] shrink-0" />
          <span
            className={`px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-[0.08em] border rounded-sm whitespace-nowrap ${rank.classes}`}
          >
            {rank.label}
          </span>
          {isPro && (
            <span className="hidden 2xl:inline font-mono text-[11px] font-semibold text-slate-300 tabular-nums ml-0.5">
              {accuracyPct !== null ? `${accuracyPct}% ACC` : '--% ACC'}
            </span>
          )}
        </div>
      </div>

      {/* Right: Exit Special Mode / Live Watch / Academy / Blitz / Cinema / Mute / Help / Incidents */}
      <div className="flex flex-wrap items-center gap-1 shrink-0 max-w-full">
        {isSpecialMode && onExitSpecialMode && (
          <button
            type="button"
            onClick={onExitSpecialMode}
            title={isAcademy ? 'Exit Academy Drill' : 'Exit Live Match Watch'}
            className="vor-key-sheen h-8 px-2 flex items-center gap-1 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/60 text-rose-100 rounded-sm font-mono text-[10px] font-bold tracking-[0.08em] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isAcademy ? 'EXIT DRILL' : 'EXIT LIVE'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onStartLiveWatch()}
          aria-pressed={isLiveWatch}
          title="Live Match Watch: Spot offences in real time and hit [Space] to stop play for VAR"
          className={`vor-key-sheen h-8 px-2 flex items-center gap-1 border rounded-sm font-mono text-[10px] font-bold tracking-[0.08em] transition-colors ${
            isLiveWatch
              ? 'bg-rose-500/25 border-rose-400 text-rose-100 shadow-[0_0_10px_rgba(255,46,76,0.25)]'
              : 'bg-[#121a29] hover:bg-rose-500/15 border-white/12 hover:border-rose-400/55 text-slate-200 hover:text-rose-200'
          }`}
        >
          <Eye className="w-3.5 h-3.5 text-rose-400" />
          <span className="hidden md:inline">LIVE WATCH</span>
        </button>

        <button
          type="button"
          onClick={onOpenAcademy}
          aria-pressed={isAcademy}
          title="VAR Academy: 60-second timed calibration & law drills"
          className={`vor-key-sheen h-8 px-2 flex items-center gap-1 border rounded-sm font-mono text-[10px] font-bold tracking-[0.08em] transition-colors ${
            isAcademy
              ? 'bg-amber-500/25 border-amber-400 text-amber-100 shadow-[0_0_10px_rgba(255,179,0,0.25)]'
              : 'bg-[#121a29] hover:bg-amber-500/15 border-white/12 hover:border-amber-400/55 text-slate-200 hover:text-amber-200'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5 text-[#ffb300]" />
          <span className="hidden md:inline">ACADEMY</span>
        </button>

        <button
          type="button"
          onClick={() => onStartBlitz('mixed')}
          title="Launch Endless Procedural VAR Blitz Case"
          className="vor-key-sheen h-8 px-2 flex items-center gap-1 bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/55 text-violet-200 rounded-sm font-mono text-[10px] font-bold tracking-[0.08em] transition-colors"
        >
          <Zap className="w-3.5 h-3.5 text-[#ffb300]" />
          <span className="hidden xl:inline">{isPro ? 'VAR BLITZ' : 'BLITZ'}</span>
        </button>

        {isPro && (
          <button
            type="button"
            onClick={onToggleCinemaMode}
            aria-pressed={cinemaMode}
            aria-label="Toggle Cinema Mode"
            title="Toggle Cinema Focus Mode [F]"
            className={`vor-key-sheen h-8 px-2 flex items-center gap-1 border rounded-sm font-mono text-[10px] font-bold transition-colors ${
              cinemaMode
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-[#121a29] border-white/12 hover:border-cyan-500/50 text-slate-200 hover:text-cyan-300'
            }`}
          >
            {cinemaMode ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden 2xl:inline">[F]</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute VOR audio' : 'Mute VOR audio'}
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
          className={`vor-key-sheen h-8 px-2 flex items-center gap-1 border rounded-sm font-mono text-[10px] font-semibold transition-colors ${
            muted
              ? 'bg-[#121a29] border-rose-500/40 text-rose-300 hover:bg-rose-500/15'
              : 'bg-[#121a29] border-white/12 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300'
          }`}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onOpenProtocolGuide}
          aria-label="Open IFAB VAR Protocol Guide"
          title="IFAB VAR Protocol Guide (?)"
          className="vor-key-sheen h-8 px-2 flex items-center gap-1 bg-[#121a29] border border-white/12 hover:border-cyan-500/50 text-slate-200 hover:text-cyan-300 rounded-sm font-mono text-[11px] font-bold transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onOpenCaseSelector}
          className="vor-key-sheen h-8 px-2.5 flex items-center gap-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/55 text-cyan-200 rounded-sm font-mono text-[10px] font-bold tracking-[0.08em] transition-colors tabular-nums"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#00e5ff]" />
          <span>
            {isPro ? `INCIDENTS (${totalCuratedCount})` : `CASES (${totalCuratedCount})`}
          </span>
        </button>
      </div>
    </header>
  );
};

export default HeaderBar;
