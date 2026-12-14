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
    badge: 'STEP 01 // WORKSTATION & CAMERA MATRIX',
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
        keycap: '1 – 7 · D / Q',
        label: '7 Feeds, Dual 2-Up & Quad 4-Up',
        detail:
          'Cut between Main Gantry, Perpendicular Offside Rail, Goal-Line & Spider Cams [1–7], compare Dual [D] / Quad [Q], or toggle 2D Radar [M].',
      },
      {
        keycap: 'ORBIT [O]',
        label: '360° Free-Orbit Camera Inspection',
        detail:
          'Press [O] to unlock 360° Free-Orbit — drag around players, studs, arms, or the goal line from any angle, and scroll for up to 6.0x optical zoom.',
      },
    ],
    tip: 'Never judge offside from an angled broadcast feed alone — parallax lies. Use "Best Angle" or cut to CAM 2 Perpendicular Rail.',
  },
  {
    badge: 'STEP 02 // EVS SCRUBBING & HAWK-EYE TOOLS',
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
    badge: 'STEP 03 // LIVE WATCH, ACADEMY & PROTOCOL',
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
        keycap: 'LIVE [SPACE]',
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
      className="fixed inset-0 z-50 bg-[#06080d]/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Stockley Park VOR Briefing Tour"
    >
      <div className="w-full max-w-2xl bg-[#0d121c] border border-[#1f2b3e] rounded-sm shadow-[0_24px_80px_rgba(0,0,0,0.88)] overflow-hidden flex flex-col">
        {/* Top Broadcast Header */}
        <div className="px-4 py-3 bg-[#06080d] border-b border-[#1f2b3e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-sm bg-cyan-500/15 border border-cyan-500/45 flex items-center justify-center shrink-0">
              {current.icon}
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-bold tracking-widest text-cyan-300 uppercase flex items-center gap-1.5">
                <Radio className="w-3 h-3 text-[#ff2e4c]" />
                <span>STOCKLEY PARK // VOR-01 BRIEFING</span>
              </div>
              <div className="font-mono text-[10px] text-slate-400">
                {current.badge}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Step Progress Dots */}
            <div className="flex items-center gap-1 px-2 py-1 bg-[#0d121c] border border-[#1f2b3e] rounded-sm">
              {TOUR_STEPS.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeStep
                      ? 'w-5 bg-[#00e5ff]'
                      : idx < safeStep
                        ? 'w-2 bg-emerald-400'
                        : 'w-2 bg-slate-600'
                  }`}
                />
              ))}
              <span className="font-mono text-[10px] font-bold text-slate-300 ml-1 tabular-nums">
                {safeStep + 1}/{TOUR_STEPS.length}
              </span>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label="Skip Briefing Tour"
              className="w-8 h-8 bg-[#141c2b] hover:bg-rose-500/20 border border-[#1f2b3e] hover:border-rose-500/50 text-slate-300 hover:text-rose-200 rounded-sm flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-4 sm:p-5 flex flex-col gap-3.5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wider uppercase text-white leading-tight">
              {current.title}
            </h2>
            <p className="font-sans text-xs sm:text-sm text-slate-300 mt-1">
              {current.subtitle}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {current.highlights.map((item) => (
              <div
                key={item.keycap}
                className="bg-[#06080d] border border-[#1f2b3e] rounded-sm p-2.5 flex items-start gap-3"
              >
                <span className="px-2 py-1 bg-[#141c2b] border border-cyan-500/40 rounded-[2px] font-mono text-[10px] font-extrabold text-[#00e5ff] shrink-0 min-w-[88px] text-center">
                  {item.keycap}
                </span>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold tracking-wide uppercase text-slate-100">
                    {item.label}
                  </div>
                  <p className="font-sans text-xs text-slate-300 leading-snug mt-0.5">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* PGMOL Pro Tip Strip */}
          <div className="bg-amber-500/10 border-l-2 border-[#ffb300] rounded-r-sm px-3 py-2 flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-[#ffb300] shrink-0 mt-0.5" />
            <p className="font-sans text-xs text-amber-100 leading-snug">
              <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-[#ffb300] mr-1.5">
                VOR TIP:
              </span>
              {current.tip}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-[#06080d] border-t border-[#1f2b3e] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="h-8 px-3 bg-[#141c2b] hover:bg-[#1c273b] border border-[#1f2b3e] text-slate-300 hover:text-white rounded-sm font-mono text-[11px] font-bold transition-colors"
          >
            SKIP TOUR
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={onPrev}
                className="h-8 px-3 bg-[#141c2b] hover:bg-[#1c273b] border border-[#1f2b3e] text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>BACK</span>
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onFinish}
                className="h-8 px-4 bg-gradient-to-r from-cyan-500 to-[#00e5ff] hover:from-cyan-400 hover:to-cyan-300 border border-cyan-200 text-slate-950 rounded-sm font-display text-sm font-extrabold tracking-wider uppercase flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,229,255,0.3)] transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>ENTER VOR-01</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onNext}
                className="h-8 px-4 bg-gradient-to-r from-cyan-500 to-[#00e5ff] hover:from-cyan-400 hover:to-cyan-300 border border-cyan-200 text-slate-950 rounded-sm font-display text-sm font-extrabold tracking-wider uppercase flex items-center gap-1.5 shadow-[0_0_18px_rgba(0,229,255,0.28)] transition-all"
              >
                <span>NEXT STEP</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FirstRunTour;
