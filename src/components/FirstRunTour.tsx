import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Crosshair,
  Radio,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';

export interface FirstRunTourProps {
  isOpen: boolean;
  step: number; // 0..2
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onFinish: () => void;
}

interface TourStepContent {
  badge: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  highlights: { keycap: string; label: string; detail: string }[];
  tip: string;
}

const TOUR_STEPS: TourStepContent[] = [
  {
    badge: 'Step 1 of 3 · Workstation & cameras',
    title: 'Standard vs Pro VOR & 360° Free-Orbit',
    subtitle:
      'Choose your console tier in the header, then inspect every incident across 7 broadcast angles or free-orbit 3D.',
    icon: <Camera className="w-5 h-5 text-[#00e5ff]" />,
    highlights: [
      {
        keycap: 'STD / PRO',
        label: 'Standard (Guided) vs Pro VOR Mode',
        detail:
          'Standard (Guided) gives you a 4-step workflow rail & plain-English tools. Switch to Pro VOR anytime for full SMPTE timecode, EVS jog wheel, Quad View & 1cm micro-nudge.',
      },
      {
        keycap: '1–7 · D / Q',
        label: '7 Feeds, Dual 2-Up & Quad 4-Up',
        detail:
          'Cut between Main Gantry, Perpendicular Offside Rail, Goal-Line & Spider Cams [1–7], compare Dual [D] / Quad [Q], or toggle 2D Radar [M].',
      },
      {
        keycap: 'O',
        label: '360° Free-Orbit Camera Inspection',
        detail:
          'Press [O] to unlock 360° Free-Orbit — drag around players, studs, arms, or the goal line from any angle, and scroll for up to 6.0x optical zoom.',
      },
    ],
    tip: 'Never judge offside from an angled broadcast feed alone — parallax lies. Use "Best Angle" or cut to CAM 2 Perpendicular Rail.',
  },
  {
    badge: 'Step 2 of 3 · EVS scrubbing & tools',
    title: 'Frame-Accurate Scrubbing, SAOT & GLT 3D',
    subtitle:
      'Isolate the decisive frame with interactive event pins, crosshairs, 3D skeletons, and Hawk-Eye goal-line replays.',
    icon: <Crosshair className="w-5 h-5 text-[#ffb300]" />,
    highlights: [
      {
        keycap: '0.1x / 1.0x',
        label: 'Real-Time Force vs Slow-Mo Precision',
        detail:
          'Judge red card & penalty intensity at 1.0x real-time first, then step frame-by-frame [← / →] or click PASS / IMP / TCK pins to isolate contact.',
      },
      {
        keycap: 'K / 2 / 3 / 4',
        label: 'Pass Frame, Offside Lines & Contact Pin',
        detail:
          'Lock the Pass Frame [K], mark Blue Defender [2] & Red Attacker [3] lines with the 4x Pixel Loupe, or pin exact foul contact [4].',
      },
      {
        keycap: 'SAOT / GLT',
        label: '3D Offside Skeleton & Hawk-Eye GLT 3D',
        detail:
          'Engage Semi-Automated Offside skeletons, 18-Yard Box Lasers, and Hawk-Eye GLT Virtual Replay for millimeter goal-line clearances.',
      },
    ],
    tip: 'In Standard (Guided) mode, hit "Jump to Key Frame" and "Best Angle" to lock onto the pivotal moment in one click.',
  },
  {
    badge: 'Step 3 of 3 · Protocol & modes',
    title: 'IFAB Protocol, Live Match Watch & VAR Academy',
    subtitle:
      'Deliver accurate rulings across 16 curated cases, real-time Live Match Watch, 60s VAR Academy drills, and Matchday Weekends.',
    icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />,
    highlights: [
      {
        keycap: 'PROTOCOL',
        label: 'Confirm · Factual Overturn · OFR & APP',
        detail:
          'Use Factual Overturn for objective offside/box/goal-line geometry, Recommend OFR for subjective fouls/handballs/DOGSO, and inspect 2-stage APP buildups.',
      },
      {
        keycap: 'SPACE',
        label: 'Live Match Watch Mode',
        detail:
          'Monitor continuous match sequences in real time — spot infringements as they unfold and press [Space] to stop play at the exact offence window before reviewing.',
      },
      {
        keycap: 'ACADEMY',
        label: 'VAR Academy 60s Drills & Matchday Career',
        detail:
          'Earn Gold medals in 60-second VAR Academy drills (Parallax, Force, Box Boundary, Handball), complete 5-match Matchday Weekends, or run endless VAR Blitz.',
      },
    ],
    tip: 'Clean, decisive checks under 60 seconds protect stadium Fan Trust and earn PGMOL Grade A+ on the Observer audit.',
  },
];

export const FirstRunTour: React.FC<FirstRunTourProps> = ({
  isOpen,
  step,
  onNext,
  onPrev,
  onSkip,
  onFinish,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onSkip]);

  if (!isOpen) return null;

  const safeStep = Math.max(0, Math.min(TOUR_STEPS.length - 1, step));
  const current = TOUR_STEPS[safeStep];
  const isFirst = safeStep === 0;
  const isLast = safeStep === TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#06080d]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Stockley Park VOR Briefing Tour"
    >
      <div className="w-full max-w-2xl max-h-[88vh] bg-[#0d121c] border border-white/[0.08] rounded-2xl shadow-[0_32px_96px_rgba(0,0,0,0.78)] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 bg-[#090d16]/85 border-b border-white/[0.07] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/12 border border-cyan-400/25 flex items-center justify-center shrink-0">
              {current.icon}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-cyan-300/90 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-[#ff2e4c] shrink-0" />
                <span>Stockley Park VOR Briefing</span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5 truncate">
                {current.badge}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Step Progress Dots */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white/[0.03] border border-white/[0.07] rounded-full">
              {TOUR_STEPS.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === safeStep
                      ? 'w-5 bg-[#00e5ff]'
                      : idx < safeStep
                        ? 'w-1.5 bg-emerald-400'
                        : 'w-1.5 bg-white/20'
                  }`}
                />
              ))}
              <span className="font-mono text-[11px] font-medium text-slate-300 ml-1 tabular-nums">
                {safeStep + 1}/{TOUR_STEPS.length}
              </span>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label="Skip Briefing Tour"
              className="w-9 h-9 bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-400/35 text-slate-300 hover:text-rose-200 rounded-xl flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 flex flex-col gap-5">
          <div>
            <h2 className="font-sans text-xl sm:text-2xl font-semibold tracking-tight text-white leading-snug">
              {current.title}
            </h2>
            <p className="font-sans text-sm text-slate-300 leading-relaxed mt-1.5">
              {current.subtitle}
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {current.highlights.map((item) => (
              <div
                key={item.keycap}
                className="bg-white/[0.025] border border-white/[0.07] rounded-xl p-3.5 flex items-start gap-3.5"
              >
                <span className="px-2.5 py-1 bg-black/30 border border-cyan-400/25 rounded-lg font-mono text-[11px] font-semibold text-cyan-300 shrink-0 min-w-[92px] text-center whitespace-nowrap">
                  {item.keycap}
                </span>
                <div className="min-w-0">
                  <div className="font-sans text-sm font-medium text-slate-100">
                    {item.label}
                  </div>
                  <p className="font-sans text-xs sm:text-[13px] text-slate-400 leading-relaxed mt-1">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Tip Strip */}
          <div className="bg-amber-500/[0.07] border-l-2 border-[#ffb300]/80 rounded-r-xl px-4 py-3 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#ffb300] shrink-0 mt-0.5" />
            <p className="font-sans text-xs sm:text-[13px] text-amber-100/90 leading-relaxed">
              <span className="font-semibold text-amber-300 mr-1.5">
                VOR tip:
              </span>
              {current.tip}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 sm:px-6 bg-[#090d16]/85 border-t border-white/[0.07] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onSkip}
            className="h-9 px-3.5 bg-transparent hover:bg-white/[0.05] border border-transparent hover:border-white/[0.08] text-slate-400 hover:text-slate-100 rounded-xl font-sans text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
          >
            Skip tour
          </button>

          <div className="flex items-center gap-2.5">
            {!isFirst && (
              <button
                type="button"
                onClick={onPrev}
                className="h-9 px-3.5 bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.09] text-slate-200 rounded-xl font-sans text-xs font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onFinish}
                className="h-9 px-4 bg-[#00e5ff] hover:bg-cyan-300 text-slate-950 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Enter VOR-01</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onNext}
                className="h-9 px-4 bg-[#00e5ff] hover:bg-cyan-300 text-slate-950 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
              >
                <span>Next step</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FirstRunTour;
