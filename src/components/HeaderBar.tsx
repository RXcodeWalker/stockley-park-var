import React from 'react';
import {
  Award,
  Calendar,
  Clock,
  FolderOpen,
  HelpCircle,
  Maximize2,
  Minimize2,
  Radio,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { HeaderBarProps } from '../types/ui';
import { VarCategory } from '../types/var';

function formatCategoryBadge(category: VarCategory): {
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
        label: 'BYLINE / GOAL',
        classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      };
  }
}

function getCareerRank(
  completedCount: number,
  accuracyPct: number | null
): { label: string; classes: string } {
  if (completedCount === 0 || accuracyPct === null) {
    return {
      label: 'TRAINEE',
      classes: 'bg-slate-800/80 text-slate-300 border-slate-600/60',
    };
  }
  if (completedCount >= 4 && accuracyPct >= 90) {
    return {
      label: 'WORLD CUP CHIEF VAR',
      classes: 'bg-amber-500/15 text-amber-300 border-amber-400/50',
    };
  }
  if (completedCount >= 2 && accuracyPct >= 75) {
    return {
      label: 'ELITE UEFA VAR',
      classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/50',
    };
  }
  if (accuracyPct >= 50) {
    return {
      label: 'PREMIER LEAGUE VAR',
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/50',
    };
  }
  return {
    label: 'TRAINEE',
    classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  };
}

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
  onToggleMute,
  onToggleCinemaMode,
  onOpenCaseSelector,
  onOpenProtocolGuide,
  onStartBlitz,
  onOpenMatchdaySummary,
}) => {
  const results = Object.values(career.resultsById);
  const completedCount = results.length;
  const correctCount = results.filter((r) => r.isDecisionCorrect).length;
  const accuracyPct =
    completedCount > 0 ? Math.round((correctCount / completedCount) * 100) : null;

  const rank = getCareerRank(completedCount, accuracyPct);
  const categoryBadge = formatCategoryBadge(incident.category);

  const mdEntries = career.matchday?.entries ?? [];
  const mdTarget = career.matchday?.targetMatches ?? 5;
  const mdReady = mdEntries.length >= mdTarget;

  const isOver60 = elapsedSec > 60;
  const isOver75 = elapsedSec > 75;
  const clockClasses = isOver75
    ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
    : isOver60
      ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
      : 'border-[#1f2b3e] bg-[#141c2b] text-cyan-300';

  return (
    <header className="w-full h-12 px-3 bg-[#0d121c] border-b border-[#1f2b3e] flex items-center justify-between gap-2 shrink-0 select-none">
      {/* Left: VOR Identity, Match Fixture, Case Title & Category */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <div className="flex items-center gap-1.5 px-2 py-1 bg-[#141c2b] border border-[#1f2b3e] rounded-sm shrink-0">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#ff2e4c]" />
          </span>
          <Radio className="w-3.5 h-3.5 text-[#00e5ff]" />
          <span className="font-mono text-[11px] font-semibold tracking-wider text-slate-100 whitespace-nowrap">
            STOCKLEY PARK // VOR-01
          </span>
        </div>

        {/* Active Match Fixture Badge */}
        <div className="hidden xl:flex items-center gap-1.5 px-2 py-1 bg-[#06080d] border border-[#1f2b3e] rounded-sm font-mono text-[11px] shrink-0">
          <span
            className="w-1.5 h-3 rounded-[1px]"
            style={{ backgroundColor: incident.homeTeam.kit.primary }}
          />
          <span className="font-bold text-slate-100">{incident.homeTeam.code}</span>
          <span className="px-1 bg-[#141c2b] text-white font-bold rounded-[1px]">
            {incident.homeTeam.score} - {incident.awayTeam.score}
          </span>
          <span className="font-bold text-slate-100">{incident.awayTeam.code}</span>
          <span
            className="w-1.5 h-3 rounded-[1px]"
            style={{ backgroundColor: incident.awayTeam.kit.primary }}
          />
          <span className="text-[#ffb300] font-semibold ml-1">{incident.minute}</span>
        </div>

        {/* Case Title & Category / Blitz Chip */}
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-wider border rounded-sm shrink-0 ${categoryBadge.classes}`}
          >
            {categoryBadge.label}
          </span>
          {incident.isProcedural && (
            <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-wider border rounded-sm shrink-0 bg-violet-500/20 text-violet-200 border-violet-400/50">
              BLITZ #{incident.blitzSeed ?? incident.index}
            </span>
          )}
          <span className="font-display text-base font-bold tracking-wide uppercase text-slate-100 truncate">
            {incident.isProcedural
              ? incident.title
              : `#${String(incident.index).padStart(2, '0')} ${incident.title}`}
          </span>
        </div>
      </div>

      {/* Center: Live Check Clock + Matchday Progress Pill + Career Rank */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div
          className={`flex items-center gap-1.5 px-2 py-1 border rounded-sm font-mono text-xs font-semibold transition-colors ${clockClasses}`}
          title="Elapsed VOR check duration (Target <= 60s)"
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden 2xl:inline text-[10px] uppercase tracking-wider opacity-80">
            CHECK:
          </span>
          <span className="tabular-nums font-bold">{formatCheckClock(elapsedSec)}</span>
        </div>

        {/* Matchday Weekend Progress Pill */}
        <button
          type="button"
          onClick={onOpenMatchdaySummary}
          title="Open 5-Match Matchday Weekend Review"
          className={`h-8 px-2 border rounded-sm font-mono text-[10px] font-bold flex items-center gap-1.5 transition-colors ${
            mdReady
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30'
              : 'bg-[#06080d] border-[#1f2b3e] text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300'
          }`}
        >
          <Calendar className="w-3.5 h-3.5 text-[#00e5ff]" />
          <span className="tabular-nums">
            MD {mdEntries.length}/{mdTarget}
          </span>
        </button>

        <div className="hidden lg:flex items-center gap-1.5 px-2 py-1 bg-[#06080d] border border-[#1f2b3e] rounded-sm shrink-0">
          <Award className="w-3.5 h-3.5 text-[#ffb300] shrink-0" />
          <span
            className={`px-1.5 py-0.5 text-[10px] font-mono font-bold tracking-wider border rounded-sm ${rank.classes}`}
          >
            {rank.label}
          </span>
          <span className="font-mono text-[11px] font-semibold text-slate-300 tabular-nums ml-0.5">
            {accuracyPct !== null ? `${accuracyPct}% ACC` : '--% ACC'}
          </span>
        </div>
      </div>

      {/* Right: VAR Blitz, Cinema Mode, Audio Mute, Protocol Guide, Incidents Selector */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onStartBlitz('mixed')}
          title="Launch Endless Procedural VAR Blitz Case"
          className="h-8 px-2.5 flex items-center gap-1 bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/55 text-violet-200 rounded-sm font-mono text-[11px] font-bold tracking-wider transition-colors"
        >
          <Zap className="w-3.5 h-3.5 text-[#ffb300]" />
          <span className="hidden md:inline">VAR BLITZ</span>
        </button>

        <button
          type="button"
          onClick={onToggleCinemaMode}
          aria-pressed={cinemaMode}
          aria-label="Toggle Cinema Mode"
          title="Toggle Cinema Focus Mode [F]"
          className={`h-8 px-2 flex items-center gap-1 border rounded-sm font-mono text-[11px] font-bold transition-colors ${
            cinemaMode
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
              : 'bg-[#141c2b] border-[#1f2b3e] hover:border-cyan-500/50 text-slate-200 hover:text-cyan-300'
          }`}
        >
          {cinemaMode ? (
            <Minimize2 className="w-3.5 h-3.5" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" />
          )}
          <span className="hidden xl:inline">[F]</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute VOR audio' : 'Mute VOR audio'}
          title={muted ? 'Unmute Audio' : 'Mute Audio'}
          className={`h-8 px-2 flex items-center gap-1 border rounded-sm font-mono text-[11px] font-semibold transition-colors ${
            muted
              ? 'bg-[#141c2b] border-rose-500/40 text-rose-300 hover:bg-rose-500/15'
              : 'bg-[#141c2b] border-[#1f2b3e] text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300'
          }`}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span className="hidden 2xl:inline">{muted ? 'MUTED' : 'AUDIO'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenProtocolGuide}
          aria-label="Open IFAB VAR Protocol Guide"
          title="IFAB VAR Protocol Guide (?)"
          className="h-8 px-2.5 flex items-center gap-1 bg-[#141c2b] border border-[#1f2b3e] hover:border-cyan-500/50 text-slate-200 hover:text-cyan-300 rounded-sm font-mono text-[11px] font-bold transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>?</span>
        </button>

        <button
          type="button"
          onClick={onOpenCaseSelector}
          className="h-8 px-2.5 flex items-center gap-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/50 text-cyan-200 rounded-sm font-mono text-[11px] font-bold tracking-wider transition-colors"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#00e5ff]" />
          <span>INCIDENTS ({totalCuratedCount})</span>
        </button>
      </div>
    </header>
  );
};

export default HeaderBar;
