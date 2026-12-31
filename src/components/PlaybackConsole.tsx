import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Flag,
  Pause,
  Play,
  Radio,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { PlaybackConsoleProps } from '../types/ui';
import { MatchEventType } from '../types/var';

function getEventStyle(type: MatchEventType): {
  shortCode: string;
  pinClass: string;
  lineClass: string;
  pillClass: string;
} {
  switch (type) {
    case 'kick':
      return {
        shortCode: 'PASS',
        pinClass: 'bg-[#00e5ff] text-slate-950 border-cyan-200',
        lineClass: 'bg-[#00e5ff]/75',
        pillClass:
          'bg-cyan-500/15 text-cyan-200 border-cyan-500/45 hover:bg-cyan-500/25',
      };
    case 'impact':
      return {
        shortCode: 'IMP',
        pinClass: 'bg-[#ffb300] text-slate-950 border-amber-200',
        lineClass: 'bg-[#ffb300]/75',
        pillClass:
          'bg-amber-500/15 text-amber-200 border-amber-500/45 hover:bg-amber-500/25',
      };
    case 'tackle':
      return {
        shortCode: 'TCK',
        pinClass: 'bg-amber-400 text-slate-950 border-amber-200',
        lineClass: 'bg-amber-400/75',
        pillClass:
          'bg-amber-500/15 text-amber-200 border-amber-500/45 hover:bg-amber-500/25',
      };
    case 'handball':
      return {
        shortCode: 'HAND',
        pinClass: 'bg-amber-400 text-slate-950 border-amber-200',
        lineClass: 'bg-amber-400/75',
        pillClass:
          'bg-amber-500/15 text-amber-200 border-amber-500/45 hover:bg-amber-500/25',
      };
    case 'crossbar':
      return {
        shortCode: 'BAR',
        pinClass: 'bg-[#ff2e4c] text-white border-rose-200',
        lineClass: 'bg-[#ff2e4c]/75',
        pillClass:
          'bg-rose-500/15 text-rose-200 border-rose-500/45 hover:bg-rose-500/25',
      };
    case 'whistle':
      return {
        shortCode: 'WHIS',
        pinClass: 'bg-slate-200 text-slate-950 border-white',
        lineClass: 'bg-slate-300/70',
        pillClass:
          'bg-slate-700/40 text-slate-200 border-slate-500/45 hover:bg-slate-600/50',
      };
    case 'goal':
      return {
        shortCode: 'GOAL',
        pinClass: 'bg-emerald-400 text-slate-950 border-emerald-200',
        lineClass: 'bg-emerald-400/75',
        pillClass:
          'bg-emerald-500/15 text-emerald-200 border-emerald-500/45 hover:bg-emerald-500/25',
      };
    case 'phase_1':
      return {
        shortCode: 'P1',
        pinClass: 'bg-violet-400 text-slate-950 border-violet-200',
        lineClass: 'bg-violet-400/75',
        pillClass:
          'bg-violet-500/20 text-violet-200 border-violet-400/50 hover:bg-violet-500/30',
      };
    case 'phase_2':
      return {
        shortCode: 'P2',
        pinClass: 'bg-cyan-300 text-slate-950 border-cyan-100',
        lineClass: 'bg-cyan-300/75',
        pillClass:
          'bg-cyan-500/20 text-cyan-200 border-cyan-400/50 hover:bg-cyan-500/30',
      };
  }
}

export const PlaybackConsole: React.FC<PlaybackConsoleProps> = ({
  incident,
  currentFrame,
  isPlaying,
  speed,
  kickFrame,
  timelineEvents,
  operatorMode,
  liveWatchWatching = false,
  onTogglePlay,
  onSeekFrame,
  onStepFrame,
  onSetSpeed,
  onJumpToDefault,
  onJumpToKeyFrame,
  onJumpToKickFrame,
  onStopPlayLiveWatch,
}) => {
  const isPro = operatorMode === 'pro';
  const fps = Math.max(1, incident.fps || 50);
  const totalFrames = Math.max(1, Math.round(incident.durationSec * fps));
  const clampedFrame = Math.max(0, Math.min(totalFrames, Math.round(currentFrame)));

  const dragActiveRef = useRef(false);
  const lastXRef = useRef(0);
  const pixelAccumRef = useRef(0);
  const [isDraggingJog, setIsDraggingJog] = useState(false);

  const sortedEvents = useMemo(
    () => [...timelineEvents].sort((a, b) => a.frame - b.frame),
    [timelineEvents]
  );

  const speedOptions: { value: number; label: string }[] = [
    { value: 0.1, label: '0.1x' },
    { value: 0.25, label: '0.25x' },
    { value: 0.5, label: '0.5x' },
    { value: 1.0, label: isPro ? '1.0x REAL-TIME' : '1.0x Real-Time' },
  ];

  const handleJogPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (liveWatchWatching) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragActiveRef.current = true;
    lastXRef.current = e.clientX;
    pixelAccumRef.current = 0;
    setIsDraggingJog(true);
  };

  const handleJogPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragActiveRef.current || liveWatchWatching) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    pixelAccumRef.current += dx;

    const pxPerFrame = 7;
    const steps = Math.trunc(pixelAccumRef.current / pxPerFrame);
    if (steps !== 0) {
      pixelAccumRef.current -= steps * pxPerFrame;
      onStepFrame(steps);
    }
  };

  const handleJogPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragActiveRef.current) return;
    dragActiveRef.current = false;
    setIsDraggingJog(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleJogWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (liveWatchWatching) return;
    e.preventDefault();
    const dir = e.deltaY > 0 || e.deltaX > 0 ? 1 : -1;
    onStepFrame(dir);
  };

  const progressPct = (clampedFrame / totalFrames) * 100;
  const defaultPct = Math.max(
    0,
    Math.min(100, (incident.defaultFrame / totalFrames) * 100)
  );
  const kickPct =
    kickFrame !== null
      ? Math.max(0, Math.min(100, (kickFrame / totalFrames) * 100))
      : null;

  const dialRotationDeg = clampedFrame * 18;
  const notchAngles = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

  // Live Match Watch Watching State: Lock manual scrubbing and surface Stop Play CTA
  if (liveWatchWatching) {
    return (
      <div className="vor-chassis w-full border border-rose-500/60 rounded-sm p-2.5 flex flex-col gap-2 select-none shadow-[0_0_24px_rgba(255,46,76,0.18)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-80" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#ff2e4c]" />
            </span>
            <span className="font-mono text-xs font-extrabold tracking-[0.1em] text-rose-200 uppercase">
              LIVE BROADCAST STREAM &mdash; SCRUBBING LOCKED UNTIL YOU STOP PLAY
            </span>
          </div>
          <span className="font-mono text-[11px] font-bold text-slate-300 tabular-nums">
            {(clampedFrame / fps).toFixed(2)}s / {incident.durationSec.toFixed(2)}s
          </span>
        </div>

        {/* Read-Only Live Stream Progress Track */}
        <div className="vor-well h-2.5 w-full border rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-rose-600 via-[#ff2e4c] to-amber-400 transition-all duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="font-sans text-xs text-slate-300">
            Watch live play closely. Press{' '}
            <kbd className="px-1.5 py-0.5 bg-[#141c2b] border border-white/15 rounded-[2px] font-mono text-[10px] text-amber-300">
              Space
            </kbd>{' '}
            if you spot a clear &amp; obvious offence.
          </span>

          {onStopPlayLiveWatch && (
            <button
              type="button"
              onClick={onStopPlayLiveWatch}
              className="vor-key-sheen px-4 py-2 bg-gradient-to-r from-rose-600 to-[#ff2e4c] hover:from-rose-500 hover:to-rose-400 border border-amber-200 text-white rounded-sm font-display text-base font-extrabold tracking-wider uppercase flex items-center gap-2 shadow-[0_0_20px_rgba(255,46,76,0.4)] transition-all shrink-0"
            >
              <Radio className="w-4 h-4" />
              <span>[SPACE] STOP PLAY — VAR CHECK!</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="vor-chassis w-full border rounded-sm p-2.5 flex flex-col gap-2 select-none">
      {/* Row 1: Timeline Scrubber + Quick Jumps */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[10px] font-mono gap-2">
          <div className="flex items-center gap-2">
            <span className="text-slate-300 font-semibold tracking-[0.1em]">
              {isPro ? 'EVS LSM-VIA TIMELINE' : 'Replay Timeline'}
            </span>
            {isPro ? (
              <span className="vor-well px-1.5 py-[1px] border rounded-[2px] text-cyan-300 font-bold tabular-nums">
                FRM {String(clampedFrame).padStart(4, '0')} /{' '}
                {String(totalFrames).padStart(4, '0')}
              </span>
            ) : (
              <span className="px-1.5 py-[1px] bg-[#06080d] border border-[#1f2b3e] rounded-[1px] text-cyan-300 font-bold tabular-nums">
                Frame {clampedFrame}
              </span>
            )}
            <span className="text-slate-400 tabular-nums hidden sm:inline">
              {(clampedFrame / fps).toFixed(2)}s / {incident.durationSec.toFixed(2)}s
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onJumpToKeyFrame ?? onJumpToDefault}
              title={`Jump to Key Incident Frame (Frame ${incident.defaultFrame})`}
              className="px-2 py-0.5 bg-[#141c2b] hover:bg-amber-500/15 border border-amber-500/40 text-amber-300 rounded-sm font-mono text-[10px] font-bold flex items-center gap-1 transition-colors"
            >
              <Flag className="w-2.5 h-2.5" />
              <span>{isPro ? 'JUMP TO INCIDENT' : 'Jump to Key Frame'}</span>
            </button>
            <button
              type="button"
              onClick={onJumpToKickFrame}
              disabled={kickFrame === null}
              title={
                kickFrame !== null
                  ? `Jump to Marked Pass Frame (Frame ${kickFrame})`
                  : isPro
                    ? 'Mark Kick Point first [K]'
                    : 'Mark the Pass Frame first [K]'
              }
              className={`px-2 py-0.5 border rounded-sm font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                kickFrame !== null
                  ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                  : 'bg-[#06080d] border-[#1f2b3e] text-slate-500 cursor-not-allowed'
              }`}
            >
              <Crosshair className="w-2.5 h-2.5" />
              <span>
                {isPro
                  ? kickFrame !== null
                    ? `GO TO KICK (F${kickFrame})`
                    : 'GO TO KICK'
                  : kickFrame !== null
                    ? `Pass Frame (F${kickFrame})`
                    : 'Go to Pass Frame'}
              </span>
            </button>
          </div>
        </div>

        {/* Scrubber Track with Event Pin Rail + Tick Ruler + Incident & Kick Markers */}
        <div className="vor-well relative h-10 border rounded-sm overflow-visible">
          {/* Interactive Event Pin Rail */}
          <div className="relative h-4 mx-1 pointer-events-none">
            {sortedEvents.map((ev, idx) => {
              const evPct = Math.max(
                2,
                Math.min(98, (ev.frame / totalFrames) * 100)
              );
              const style = getEventStyle(ev.type);
              const isNear = Math.abs(clampedFrame - ev.frame) <= 2;

              return (
                <button
                  key={`${ev.type}-${ev.frame}-${idx}`}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSeekFrame(ev.frame);
                  }}
                  title={`Frame ${ev.frame}: ${ev.label} (Click to jump)`}
                  style={{ left: `${evPct}%` }}
                  className={`pointer-events-auto absolute top-0.5 -translate-x-1/2 z-30 px-1 py-0 border rounded-[1px] font-mono text-[7.5px] font-extrabold leading-[12px] tracking-tight transition-transform hover:scale-110 ${
                    style.pinClass
                  } ${isNear ? 'ring-1 ring-white shadow-[0_0_8px_rgba(255,255,255,0.75)]' : 'opacity-90'}`}
                >
                  {style.shortCode}
                </button>
              );
            })}
          </div>

          {/* Lower 24px Scrubber Track */}
          <div className="relative h-6 flex items-center px-1">
            {sortedEvents.map((ev, idx) => {
              const evPct = Math.max(
                2,
                Math.min(98, (ev.frame / totalFrames) * 100)
              );
              const style = getEventStyle(ev.type);
              return (
                <div
                  key={`line-${ev.type}-${ev.frame}-${idx}`}
                  className={`absolute top-0 bottom-0 w-px -translate-x-1/2 pointer-events-none ${style.lineClass}`}
                  style={{ left: `${evPct}%` }}
                />
              );
            })}

            <div className="absolute inset-x-2 top-0.5 bottom-0.5 flex justify-between items-end pointer-events-none opacity-45">
              {Array.from({ length: 41 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-px ${
                    idx % 10 === 0
                      ? 'h-3 bg-slate-400'
                      : idx % 5 === 0
                        ? 'h-2 bg-slate-500'
                        : 'h-1 bg-slate-600'
                  }`}
                />
              ))}
            </div>

            <div className="relative w-full h-1.5 bg-[#121a29] rounded-full overflow-visible pointer-events-none">
              <div
                className="h-full bg-gradient-to-r from-cyan-600 to-[#00e5ff] rounded-full"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Key Incident Marker (Amber) */}
            <div
              className="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none flex flex-col items-center"
              style={{ left: `${defaultPct}%` }}
            >
              <div className="w-px flex-1 bg-[#ffb300]/80" />
              <span className="px-1 bg-[#ffb300] text-slate-950 font-mono text-[7.5px] font-extrabold leading-tight rounded-[1px]">
                {isPro ? 'INC' : 'KEY'}
              </span>
            </div>

            {/* Pass/Kick Marker (Cyan) */}
            {kickPct !== null && (
              <div
                className="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none flex flex-col items-center z-10"
                style={{ left: `${kickPct}%` }}
              >
                <div className="w-px flex-1 bg-[#00e5ff]" />
                <span className="px-1 bg-[#00e5ff] text-slate-950 font-mono text-[7.5px] font-extrabold leading-tight rounded-[1px] shadow-[0_0_8px_rgba(0,229,255,0.85)]">
                  {isPro ? 'KICK' : 'PASS'}
                </span>
              </div>
            )}

            <input
              type="range"
              min={0}
              max={totalFrames}
              step={1}
              value={clampedFrame}
              onChange={(e) => onSeekFrame(Number(e.target.value))}
              aria-label="Replay Timeline Scrubber"
              className="vor-scrubber absolute inset-0 w-full h-full z-20"
            />
          </div>
        </div>

        {/* Pro-only Quick-Jump Event Legend Row */}
        {isPro && sortedEvents.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span className="font-mono text-[9px] font-bold tracking-[0.12em] text-slate-500 uppercase mr-0.5">
              EVENT PINS:
            </span>
            {sortedEvents.map((ev, idx) => {
              const style = getEventStyle(ev.type);
              const isNear = Math.abs(clampedFrame - ev.frame) <= 2;
              return (
                <button
                  key={`legend-${ev.type}-${ev.frame}-${idx}`}
                  type="button"
                  onClick={() => onSeekFrame(ev.frame)}
                  title={`Seek to Frame ${ev.frame}: ${ev.label}`}
                  className={`vor-key-sheen px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold flex items-center gap-1 transition-all ${
                    style.pillClass
                  } ${isNear ? 'ring-1 ring-white/80' : ''}`}
                >
                  <span className="tabular-nums opacity-85">F{ev.frame}</span>
                  <span className="truncate max-w-[140px]">{ev.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Row 2: Transport Buttons + Speed Pills + (Pro Only: Interactive EVS Jog-Shuttle Wheel) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onStepFrame(-5)}
            title="Step Back 5 Frames"
            className="vor-key-sheen h-8 px-2 bg-[#0b101b] hover:bg-[#151e30] border border-white/12 hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-0.5 transition-colors tabular-nums"
          >
            <SkipBack className="w-3 h-3" />
            <span>-5f</span>
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            title="Step Back 1 Frame (Left Arrow)"
            className="vor-key-sheen h-8 px-2 bg-[#0b101b] hover:bg-[#151e30] border border-white/12 hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-0.5 transition-colors tabular-nums"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>-1f</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            title="Play / Pause [Space]"
            className={`vor-key-sheen h-8 px-3.5 rounded-sm border font-mono text-xs font-bold tracking-[0.1em] flex items-center gap-1.5 transition-all ${
              isPlaying
                ? 'bg-rose-500/20 border-rose-400/70 text-rose-100 hover:bg-rose-500/30 shadow-[0_0_14px_rgba(255,46,76,0.22)]'
                : 'bg-emerald-500/20 border-emerald-400/70 text-emerald-100 hover:bg-emerald-500/30 shadow-[0_0_14px_rgba(16,185,129,0.22)]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>PAUSE</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>PLAY</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(1)}
            title="Step Forward 1 Frame (Right Arrow)"
            className="vor-key-sheen h-8 px-2 bg-[#0b101b] hover:bg-[#151e30] border border-white/12 hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-0.5 transition-colors tabular-nums"
          >
            <span>+1f</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(5)}
            title="Step Forward 5 Frames"
            className="vor-key-sheen h-8 px-2 bg-[#0b101b] hover:bg-[#151e30] border border-white/12 hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-0.5 transition-colors tabular-nums"
          >
            <span>+5f</span>
            <SkipForward className="w-3 h-3" />
          </button>
        </div>

        <div className="vor-well flex items-center gap-1 p-0.5 border rounded-sm">
          {speedOptions.map((opt) => {
            const active = Math.abs(speed - opt.value) < 0.01;
            const isRealTime = opt.value === 1.0;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSetSpeed(opt.value)}
                className={`h-7 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-[0.08em] transition-all tabular-nums ${
                  active
                    ? isRealTime
                      ? 'vor-key-sheen bg-emerald-500/25 text-emerald-100 border border-emerald-400/65'
                      : 'vor-key-sheen bg-cyan-500/25 text-cyan-100 border border-cyan-400/65'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#141c2b] border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {isPro && (
          <div className="flex items-center gap-2 pl-2 border-l border-white/10">
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <span className="font-mono text-[9px] font-bold tracking-[0.12em] text-slate-400">
                JOG WHEEL
              </span>
              <span className="font-mono text-[8px] text-cyan-400/80 tracking-wider">
                DRAG / SCROLL
              </span>
            </div>

            <div
              role="slider"
              tabIndex={0}
              aria-label="EVS Jog Shuttle Wheel"
              aria-valuemin={0}
              aria-valuemax={totalFrames}
              aria-valuenow={clampedFrame}
              onPointerDown={handleJogPointerDown}
              onPointerMove={handleJogPointerMove}
              onPointerUp={handleJogPointerUp}
              onPointerCancel={handleJogPointerUp}
              onWheel={handleJogWheel}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  onStepFrame(-1);
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  onStepFrame(1);
                }
              }}
              title="Drag left/right or scroll wheel to jog frame-by-frame"
              className={`relative w-11 h-11 rounded-full cursor-ew-resize flex items-center justify-center border-2 transition-shadow ${
                isDraggingJog
                  ? 'border-[#00e5ff] shadow-[0_0_16px_rgba(0,229,255,0.45),inset_0_1px_4px_rgba(255,255,255,0.18)]'
                  : 'border-[#334563] hover:border-cyan-500/70 shadow-[inset_0_1px_2px_rgba(255,255,255,0.12),0_4px_12px_rgba(0,0,0,0.65)]'
              }`}
              style={{
                background:
                  'radial-gradient(circle at 32% 28%, #31415c 0%, #141d2d 55%, #06090f 100%)',
              }}
            >
              <div
                className="absolute inset-0 rounded-full transition-transform duration-75"
                style={{ transform: `rotate(${dialRotationDeg}deg)` }}
              >
                {notchAngles.map((deg) => (
                  <span
                    key={deg}
                    className="absolute left-1/2 top-0.5 w-0.5 h-1.5 -ml-[1px] bg-slate-400/60 rounded-full"
                    style={{
                      transformOrigin: '1px 20px',
                      transform: `rotate(${deg}deg)`,
                    }}
                  />
                ))}
                <div className="absolute top-2 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#06080d] border border-[#00e5ff]/75 shadow-inner" />
              </div>

              <div className="w-4 h-4 rounded-full bg-[#0a0f18] border border-slate-500/70 flex items-center justify-center pointer-events-none shadow-inner">
                <div className="w-1.5 h-1.5 rounded-full bg-[#00e5ff]/85" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PlaybackConsole;
