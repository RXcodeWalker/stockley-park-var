import { CareerStats, EvaluatedVerdict, VarCategory } from '../types/var';

export interface CategoryBadgeInfo {
  label: string;
  shortLabel: string;
  classes: string;
}

export function formatCategoryBadge(category: VarCategory): CategoryBadgeInfo {
  switch (category) {
    case 'offside':
      return {
        label: 'OFFSIDE',
        shortLabel: 'OFFSIDE',
        classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
      };
    case 'penalty':
      return {
        label: 'PENALTY',
        shortLabel: 'PENALTY',
        classes: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
      };
    case 'handball':
      return {
        label: 'HANDBALL',
        shortLabel: 'HANDBALL',
        classes: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
      };
    case 'red_card':
      return {
        label: 'RED CARD',
        shortLabel: 'RED CARD',
        classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      };
    case 'goal_line':
      return {
        label: 'GOAL / BYLINE',
        shortLabel: 'GOAL LINE',
        classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      };
    case 'dogso':
      return {
        label: 'DOGSO',
        shortLabel: 'DOGSO',
        classes: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/45',
      };
    case 'penalty_procedure':
      return {
        label: 'PEN PROCEDURE',
        shortLabel: 'PEN PROC',
        classes: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/45',
      };
  }
}

export type CareerRankLabel =
  | 'TRAINEE'
  | 'CHAMPIONSHIP VAR'
  | 'PREMIER LEAGUE VAR'
  | 'ELITE UEFA VAR'
  | 'WORLD CUP CHIEF VAR'
  | 'PGMOL HALL OF FAME';

export interface CareerRankInfo {
  label: CareerRankLabel;
  classes: string;
}

export function getCareerRank(
  completedCount: number,
  accuracyPct: number | null
): CareerRankInfo {
  if (completedCount === 0 || accuracyPct === null) {
    return {
      label: 'TRAINEE',
      classes: 'bg-slate-800/80 text-slate-300 border-slate-600/60',
    };
  }
  if (completedCount >= 12 && accuracyPct >= 90) {
    return {
      label: 'PGMOL HALL OF FAME',
      classes:
        'bg-gradient-to-r from-amber-500/25 to-yellow-400/20 text-amber-200 border-amber-300/70 shadow-[0_0_10px_rgba(251,191,36,0.25)]',
    };
  }
  if (completedCount >= 8 && accuracyPct >= 85) {
    return {
      label: 'WORLD CUP CHIEF VAR',
      classes: 'bg-amber-500/15 text-amber-300 border-amber-400/50',
    };
  }
  if (completedCount >= 5 && accuracyPct >= 75) {
    return {
      label: 'ELITE UEFA VAR',
      classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/50',
    };
  }
  if (completedCount >= 3 && accuracyPct >= 65) {
    return {
      label: 'PREMIER LEAGUE VAR',
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/50',
    };
  }
  if (completedCount >= 1 && accuracyPct >= 50) {
    return {
      label: 'CHAMPIONSHIP VAR',
      classes: 'bg-sky-500/15 text-sky-300 border-sky-400/45',
    };
  }
  return {
    label: 'TRAINEE',
    classes: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  };
}

export function getCareerSummary(career: CareerStats): {
  curatedCompleted: number;
  curatedCorrect: number;
  totalSolved: number;
  accuracyPct: number | null;
  rank: CareerRankInfo;
} {
  const results = Object.values(career.resultsById);
  const curatedCompleted = results.length;
  const curatedCorrect = results.filter((r) => r.isDecisionCorrect).length;
  const blitzCompleted = career.blitzCompleted ?? 0;
  const blitzCorrect = career.blitzCorrect ?? 0;
  const trackedSolved = curatedCompleted + blitzCompleted;
  const trackedCorrect = curatedCorrect + blitzCorrect;
  const accuracyPct =
    trackedSolved > 0 ? Math.round((trackedCorrect / trackedSolved) * 100) : null;
  const totalSolved = trackedSolved + (career.liveWatchCompleted ?? 0);
  const rank = getCareerRank(totalSolved, accuracyPct);

  return {
    curatedCompleted,
    curatedCorrect,
    totalSolved,
    accuracyPct,
    rank,
  };
}

export function getGradeBadgeClasses(
  grade: EvaluatedVerdict['kmiGrade'] | '--'
): string {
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
