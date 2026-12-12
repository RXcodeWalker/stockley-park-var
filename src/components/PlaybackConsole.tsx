import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Flag,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { PlaybackConsoleProps } from '../types/ui';
import { MatchEventType } from '../types/var';

const SPEED_OPTIONS: { value: number; label: string }[] = [
  { value: 0.1, label: '0.1x' },
  { value: 0.25, label: '0.25x' },
  { value: 0.5, label: '0.5x' },
  { value: 1.0, label: '1.0x REAL-TIME' },
];

function getEventStyle(type: MatchEventType): {
  shortCode: string;
  pinClass: string;
  lineClass: string;
  pillClass: string;
} {
  switch (type) {
    case 'kick':
      return {
        shortCode: 'KICK',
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
        shortCode: 'APP1',
        pinClass: 'bg-violet-400 text-slate-950 border-violet-200',
        lineClass: 'bg-violet-400/75',
        pillClass:
          'bg-violet-500/20 text-violet-200 border-violet-400/50 hover:bg-violet-500/30',
      };
    case 'phase_2':
      return {
        shortCode: 'APP2',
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
  onTogglePlay,
  onSeekFrame,
  onStepFrame,
  onSetSpeed,
  onJumpToDefault,
  onJumpToKickFrame,
}) => {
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

  const handleJogPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragActiveRef.current = true;
    lastXRef.current = e.clientX;
    pixelAccumRef.current = 0;
    setIsDraggingJog(true);
  };

  const handleJogPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragActiveRef.current) return;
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

  return (
    <div className="w-full bg-[#0d121c] border border-[#1f2b3e] rounded-sm p-2.5 flex flex-col gap-2 select-none">
      {/* Row 1: High-Precision Timeline Scrubber + Interactive Event Markers */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[10px] font-mono">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 uppercase tracking-wider">
              EVS LSM-VIA TIMELINE
            </span>
            <span className="px-1.5 py-[1px] bg-[#06080d] border border-[#1f2b3e] rounded-[1px] text-cyan-300 font-bold tabular-nums">
              FRM {String(clampedFrame).padStart(4, '0')} /{' '}
              {String(totalFrames).padStart(4, '0')}
            </span>
            <span className="text-slate-400 tabular-nums hidden sm:inline">
              {(clampedFrame / fps).toFixed(2)}s / {incident.durationSec.toFixed(2)}s
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onJumpToDefault}
              title={`Jump to Default Incident Frame (F${incident.defaultFrame})`}
              className="px-2 py-0.5 bg-[#141c2b] hover:bg-amber-500/15 border border-amber-500/40 text-amber-300 rounded-sm font-mono text-[10px] font-bold flex items-center gap-1 transition-colors"
            >
              <Flag className="w-2.5 h-2.5" />
              <span>JUMP TO INCIDENT</span>
            </button>
            <button
              type="button"
              onClick={onJumpToKickFrame}
              disabled={kickFrame === null}
              title={
                kickFrame !== null
                  ? `Jump to Marked Kick Frame (F${kickFrame})`
                  : 'Mark Kick Point first [K]'
              }
              className={`px-2 py-0.5 border rounded-sm font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                kickFrame !== null
                  ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                  : 'bg-[#06080d] border-[#1f2b3e] text-slate-500 cursor-not-allowed'
              }`}
            >
              <Crosshair className="w-2.5 h-2.5" />
              <span>
                {kickFrame !== null ? `GO TO KICK (F${kickFrame})` : 'GO TO KICK'}
              </span>
            </button>
          </div>
        </div>

        {/* Scrubber Track with Event Pin Rail + Tick Ruler + Incident & Kick Markers */}
        <div className="relative h-10 bg-[#06080d] border border-[#1f2b3e] rounded-sm overflow-visible">
          {/* Interactive Event Pin Rail (top 14px, z-30, clickable without blocking slider below) */}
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
                  title={`F${ev.frame}: ${ev.label} (Click to jump)`}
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
            {/* Vertical event hairline ticks extending across track */}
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

            {/* Background frame ruler ticks */}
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

            {/* Progress Fill Bar */}
            <div className="relative w-full h-1.5 bg-[#141c2b] rounded-full overflow-visible pointer-events-none">
              <div
                className="h-full bg-gradient-to-r from-cyan-600 to-[#00e5ff] rounded-full"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Default Incident Marker (Amber) */}
            <div
              className="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none flex flex-col items-center"
              style={{ left: `${defaultPct}%` }}
            >
              <div className="w-px flex-1 bg-[#ffb300]/80" />
              <span className="px-1 bg-[#ffb300] text-slate-950 font-mono text-[7.5px] font-extrabold leading-tight rounded-[1px]">
                INC
              </span>
            </div>

            {/* Kick-Point Marker (Cyan) */}
            {kickPct !== null && (
              <div
                className="absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none flex flex-col items-center z-10"
                style={{ left: `${kickPct}%` }}
              >
                <div className="w-px flex-1 bg-[#00e5ff]" />
                <span className="px-1 bg-[#00e5ff] text-slate-950 font-mono text-[7.5px] font-extrabold leading-tight rounded-[1px] shadow-[0_0_8px_rgba(0,229,255,0.85)]">
                  KICK
                </span>
              </div>
            )}

            {/* Native Accessible Range Input */}
            <input
              type="range"
              min={0}
              max={totalFrames}
              step={1}
              value={clampedFrame}
              onChange={(e) => onSeekFrame(Number(e.target.value))}
              aria-label="EVS Replay Frame Scrubber"
              className="vor-scrubber absolute inset-0 w-full h-full z-20"
            />
          </div>
        </div>

        {/* Quick-Jump Event Legend Row (guarantees overlapping timestamps remain 100% clickable) */}
        {sortedEvents.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span className="font-mono text-[9px] font-bold tracking-wider text-slate-500 uppercase mr-0.5">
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
                  className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold flex items-center gap-1 transition-all ${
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

      {/* Row 2: Transport Buttons + Speed Pills + Interactive EVS Jog-Shuttle Wheel */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onStepFrame(-5)}
            title="Step Back 5 Frames"
            className="h-8 px-2 bg-[#06080d] hover:bg-[#141c2b] border border-[#1f2b3e] hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-0.5 transition-colors"
          >
            <SkipBack className="w-3 h-3" />
            <span>-5f</span>
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            title="Step Back 1 Frame (Left Arrow)"
            className="h-8 px-2 bg-[#06080d] hover:bg-[#141c2b] border border-[#1f2b3e] hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-0.5 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>-1f</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            title="Play / Pause [Space]"
            className={`h-8 px-3.5 rounded-sm border font-mono text-xs font-bold tracking-wider flex items-center gap-1.5 transition-all ${
              isPlaying
                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200 hover:bg-rose-500/30 shadow-[0_0_12px_rgba(255,46,76,0.2)]'
                : 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200 hover:bg-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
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
            className="h-8 px-2 bg-[#06080d] hover:bg-[#141c2b] border border-[#1f2b3e] hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-0.5 transition-colors"
          >
            <span>+1f</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(5)}
            title="Step Forward 5 Frames"
            className="h-8 px-2 bg-[#06080d] hover:bg-[#141c2b] border border-[#1f2b3e] hover:border-cyan-500/50 text-slate-200 rounded-sm font-mono text-[11px] font-bold flex items-center gap-0.5 transition-colors"
          >
            <span>+5f</span>
            <SkipForward className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-1 bg-[#06080d] p-0.5 border border-[#1f2b3e] rounded-sm">
          {SPEED_OPTIONS.map((opt) => {
            const active = Math.abs(speed - opt.value) < 0.01;
            const isRealTime = opt.value === 1.0;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSetSpeed(opt.value)}
                className={`h-7 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-wider transition-all ${
                  active
                    ? isRealTime
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                      : 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#141c2b] border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pl-2 border-l border-[#1f2b3e]">
          <div className="hidden sm:flex flex-col items-end leading-tight">
            <span className="font-mono text-[9px] font-bold tracking-wider text-slate-400">
              JOG WHEEL
            </span>
            <span className="font-mono text-[8px] text-cyan-400/80">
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
                ? 'border-[#00e5ff] shadow-[0_0_14px_rgba(0,229,255,0.45)]'
                : 'border-[#2c3b55] hover:border-cyan-500/70'
            }`}
            style={{
              background:
                'radial-gradient(circle at 35% 30%, #2a374f 0%, #141c2b 58%, #070a10 100%)',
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
              <div className="absolute top-2 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#06080d] border border-[#00e5ff]/70 shadow-inner" />
            </div>

            <div className="w-4 h-4 rounded-full bg-[#0a0f18] border border-slate-600/70 flex items-center justify-center pointer-events-none">
              <div className="w-1.5 h-1.5 rounded-full bg-[#00e5ff]/80" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlaybackConsole;
