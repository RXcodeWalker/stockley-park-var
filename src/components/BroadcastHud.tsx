import React, { useEffect, useMemo, useRef } from 'react';
import { Crosshair, Mic, Radio, ZoomIn } from 'lucide-react';
import { BroadcastHudProps } from '../types/ui';
import { ActiveVarTool, VarIncident } from '../types/var';

const LOUPE_SIZE = 132;
const LOUPE_MAGNIFICATION = 4;

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatSmpte(frame: number, fps: number): string {
  const safeFps = Math.max(1, fps || 50);
  const clampedFrame = Math.max(0, Math.round(frame));
  const totalSec = Math.floor(clampedFrame / safeFps);
  const ff = clampedFrame % safeFps;
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}:${pad2(ff)} @ ${safeFps}FPS`;
}

function formatSpeedTag(speed: number): { label: string; classes: string } {
  if (speed <= 0.15) {
    return {
      label: '0.1x SUPER SLOW-MO',
      classes: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50',
    };
  }
  if (speed <= 0.3) {
    return {
      label: '0.25x SLOW-MO',
      classes: 'bg-blue-500/20 text-blue-300 border-blue-400/50',
    };
  }
  if (speed <= 0.6) {
    return {
      label: '0.5x HALF-SPEED',
      classes: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
    };
  }
  return {
    label: '1.0x REAL-TIME',
    classes: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
  };
}

function parseCommsTimeSec(
  tLabel: string,
  index: number,
  total: number,
  durationSec: number
): number {
  const trimmed = tLabel.trim();
  // Match MM:SS or MM:SS.s
  const mmSsMatch = /^(\d+):(\d{2})(?:\.(\d+))?$/.exec(trimmed);
  if (mmSsMatch) {
    const mins = parseInt(mmSsMatch[1], 10);
    const secs = parseFloat(
      mmSsMatch[2] + (mmSsMatch[3] ? `.${mmSsMatch[3]}` : '')
    );
    const val = mins * 60 + secs;
    if (val <= durationSec + 0.8) {
      return val;
    }
  }
  // Match HH:MM:SS:FF or MM:SS:FF
  const smpteMatch = /^(\d+):(\d{2}):(\d{2})$/.exec(trimmed);
  if (smpteMatch) {
    const a = parseInt(smpteMatch[1], 10);
    const b = parseInt(smpteMatch[2], 10);
    const c = parseInt(smpteMatch[3], 10);
    const asSec = a * 60 + b + c / 50;
    if (asSec <= durationSec + 0.8) {
      return asSec;
    }
  }
  // Match 1.4s or 1.4
  const secMatch = /^(\d+(?:\.\d+)?)s?$/i.exec(trimmed);
  if (secMatch) {
    const val = parseFloat(secMatch[1]);
    if (val <= durationSec + 0.8) {
      return val;
    }
  }
  // Fallback: stagger evenly across clip duration
  return (index / Math.max(1, total)) * durationSec * 0.72;
}

function getSpeakerBadge(
  speaker: VarIncident['commsTranscript'][number]['speaker']
): string {
  switch (speaker) {
    case 'REF':
      return 'bg-amber-500/20 text-amber-300 border-amber-400/50';
    case 'VAR':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50';
    case 'AVAR':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50';
    case 'RO':
      return 'bg-indigo-500/20 text-indigo-300 border-indigo-400/50';
  }
}

function getToolAccent(tool: ActiveVarTool): {
  stroke: string;
  badgeClass: string;
  label: string;
} {
  switch (tool) {
    case 'offside_defender':
      return {
        stroke: '#3b82f6',
        badgeClass: 'bg-blue-600/90 text-white border-blue-300',
        label: 'BLUE DEF LINE',
      };
    case 'offside_attacker':
      return {
        stroke: '#ff2e4c',
        badgeClass: 'bg-rose-600/90 text-white border-rose-300',
        label: 'RED ATT LINE',
      };
    case 'pin_contact':
      return {
        stroke: '#ffb300',
        badgeClass: 'bg-amber-500/90 text-slate-950 border-amber-200',
        label: 'PIN CONTACT',
      };
    default:
      return {
        stroke: '#00e5ff',
        badgeClass: 'bg-cyan-500/90 text-slate-950 border-cyan-200',
        label: 'INSPECT',
      };
  }
}

export const BroadcastHud: React.FC<BroadcastHudProps> = ({
  incident,
  currentFrame,
  isPlaying,
  speed,
  viewMode,
  activeCameraId,
  activeTool,
  zoomState,
  calibration,
  hoverInfo,
  viewportCanvas,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);

  const fps = incident.fps || 50;
  const currentTimeSec = currentFrame / fps;

  const activeCamera =
    incident.cameras.find((c) => c.id === activeCameraId) ?? incident.cameras[0];

  const speedTag = formatSpeedTag(speed);
  const smpte = formatSmpte(currentFrame, fps);

  // Visible Ref-to-VAR radio comms up to current playback time
  const visibleComms = useMemo(() => {
    const entries = incident.commsTranscript.map((entry, idx) => ({
      ...entry,
      triggerSec: parseCommsTimeSec(
        entry.tLabel,
        idx,
        incident.commsTranscript.length,
        incident.durationSec
      ),
    }));
    const upToNow = entries.filter(
      (item, idx) => idx === 0 || item.triggerSec <= currentTimeSec + 0.05
    );
    return upToNow.slice(-3);
  }, [incident.commsTranscript, incident.durationSec, currentTimeSec]);

  // Offside calibration delta calculation (+X attacks toward right goal)
  const hasBothLines =
    calibration.defenderLineX !== null && calibration.attackerLineX !== null;
  const offsideDeltaCm =
    calibration.defenderLineX !== null && calibration.attackerLineX !== null
      ? Math.round((calibration.defenderLineX - calibration.attackerLineX) * 1000) / 10
      : null;
  const isOffsideDelta = offsideDeltaCm !== null && offsideDeltaCm < 0;

  const showLoupe =
    (activeTool === 'offside_defender' ||
      activeTool === 'offside_attacker' ||
      activeTool === 'pin_contact') &&
    hoverInfo !== null &&
    viewportCanvas !== null;

  const toolAccent = getToolAccent(activeTool);

  // 4x Live Pixel Magnifier Loupe sampling loop
  useEffect(() => {
    if (!showLoupe || !hoverInfo || !viewportCanvas) return;
    let rafId = 0;

    const drawLoupe = () => {
      const loupe = loupeCanvasRef.current;
      if (!loupe || !viewportCanvas) return;
      const ctx = loupe.getContext('2d');
      if (!ctx) return;

      const rect = viewportCanvas.getBoundingClientRect();
      const cssW = Math.max(1, rect.width || viewportCanvas.clientWidth || 1);
      const cssH = Math.max(1, rect.height || viewportCanvas.clientHeight || 1);
      const scaleX = viewportCanvas.width / cssW;
      const scaleY = viewportCanvas.height / cssH;

      const srcW = (LOUPE_SIZE / LOUPE_MAGNIFICATION) * scaleX;
      const srcH = (LOUPE_SIZE / LOUPE_MAGNIFICATION) * scaleY;
      const rawSx = hoverInfo.screenX * scaleX - srcW / 2;
      const rawSy = hoverInfo.screenY * scaleY - srcH / 2;

      ctx.fillStyle = '#06080d';
      ctx.fillRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);

      const sx0 = Math.max(0, rawSx);
      const sy0 = Math.max(0, rawSy);
      const sx1 = Math.min(viewportCanvas.width, rawSx + srcW);
      const sy1 = Math.min(viewportCanvas.height, rawSy + srcH);
      const sw = sx1 - sx0;
      const sh = sy1 - sy0;

      if (sw > 0 && sh > 0) {
        const dx = ((sx0 - rawSx) / srcW) * LOUPE_SIZE;
        const dy = ((sy0 - rawSy) / srcH) * LOUPE_SIZE;
        const dw = (sw / srcW) * LOUPE_SIZE;
        const dh = (sh / srcH) * LOUPE_SIZE;
        try {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(viewportCanvas, sx0, sy0, sw, sh, dx, dy, dw, dh);
        } catch {
          // Ignore transient WebGL frame read issues
        }
      }

      // Precision optical grid & glowing crosshair
      const mid = LOUPE_SIZE / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mid - 24, 0);
      ctx.lineTo(mid - 24, LOUPE_SIZE);
      ctx.moveTo(mid + 24, 0);
      ctx.lineTo(mid + 24, LOUPE_SIZE);
      ctx.stroke();

      ctx.shadowColor = toolAccent.stroke;
      ctx.shadowBlur = 8;
      ctx.strokeStyle = toolAccent.stroke;
      ctx.lineWidth = 1.5;

      // Vertical & horizontal crosshair with center gap
      ctx.beginPath();
      ctx.moveTo(mid, 0);
      ctx.lineTo(mid, mid - 8);
      ctx.moveTo(mid, mid + 8);
      ctx.lineTo(mid, LOUPE_SIZE);
      ctx.moveTo(0, mid);
      ctx.lineTo(mid - 8, mid);
      ctx.moveTo(mid + 8, mid);
      ctx.lineTo(LOUPE_SIZE, mid);
      ctx.stroke();

      // Center precision ring
      ctx.beginPath();
      ctx.arc(mid, mid, 6, 0, Math.PI * 2);
      ctx.stroke();

      // Center single pixel dot
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mid - 1, mid - 1, 2, 2);
      ctx.restore();

      rafId = requestAnimationFrame(drawLoupe);
    };

    drawLoupe();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [showLoupe, hoverInfo, viewportCanvas, toolAccent.stroke, currentFrame, zoomState, activeCameraId]);

  // Clamp loupe position safely inside the viewport container
  const loupeCoords = useMemo(() => {
    if (!hoverInfo) return { left: 16, top: 16 };
    const rect =
      containerRef.current?.getBoundingClientRect() ??
      viewportCanvas?.getBoundingClientRect();
    const maxW = rect?.width ?? 900;
    const maxH = rect?.height ?? 560;
    const boxW = LOUPE_SIZE + 12;
    const boxH = LOUPE_SIZE + 46;

    const preferRight = hoverInfo.screenX + 22 + boxW <= maxW - 8;
    const rawLeft = preferRight
      ? hoverInfo.screenX + 22
      : hoverInfo.screenX - boxW - 18;
    const left = Math.max(8, Math.min(maxW - boxW - 8, rawLeft));

    const preferAbove = hoverInfo.screenY - boxH - 14 >= 8;
    const rawTop = preferAbove
      ? hoverInfo.screenY - boxH - 14
      : hoverInfo.screenY + 20;
    const top = Math.max(8, Math.min(maxH - boxH - 8, rawTop));

    return { left, top };
  }, [hoverInfo, viewportCanvas]);

  const quadFeeds = incident.cameras.slice(0, 4);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none select-none overflow-hidden z-10"
    >
      {/* Subtle broadcast scanline & vignette frame */}
      <div className="vor-scanlines absolute inset-0 opacity-35" />

      {/* QUAD-VIEW 2x2 CROSSHAIR DIVIDERS & QUADRANT LABELS */}
      {viewMode === 'quad' && (
        <div className="absolute inset-0">
          {/* Vertical & Horizontal 1px technical dividers */}
          <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-[#00e5ff]/35 shadow-[0_0_8px_rgba(0,229,255,0.3)]" />
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px bg-[#00e5ff]/35 shadow-[0_0_8px_rgba(0,229,255,0.3)]" />
          {/* Center Quad Intersection Reticle */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 border border-[#00e5ff]/50 bg-[#06080d]/80 rounded-full flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-[#00e5ff]" />
          </div>

          {quadFeeds.map((cam, idx) => {
            const isActiveQuad = cam.id === activeCameraId;
            const posClasses =
              idx === 0
                ? 'left-2.5 top-[calc(50%-30px)]'
                : idx === 1
                  ? 'right-2.5 top-[calc(50%-30px)]'
                  : idx === 2
                    ? 'left-2.5 top-[calc(50%+8px)]'
                    : 'right-2.5 top-[calc(50%+8px)]';

            return (
              <div
                key={cam.id}
                className={`absolute ${posClasses} flex items-center gap-1.5 px-2 py-0.5 rounded-sm border backdrop-blur-sm ${
                  isActiveQuad
                    ? 'bg-cyan-950/85 border-[#00e5ff] text-cyan-200 shadow-[0_0_10px_rgba(0,229,255,0.3)]'
                    : 'bg-[#06080d]/80 border-[#1f2b3e] text-slate-300'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isActiveQuad ? 'bg-[#00e5ff]' : 'bg-slate-500'
                  }`}
                />
                <span className="font-mono text-[10px] font-bold tracking-wider">
                  {cam.code}
                </span>
                <span className="font-mono text-[9px] uppercase opacity-80 hidden sm:inline">
                  {cam.shortLabel}
                </span>
                <span className="font-mono text-[9px] text-cyan-300/80 border-l border-white/15 pl-1.5 ml-0.5">
                  {isActiveQuad ? 'SELECTED' : 'CLICK FEED TO PUNCH UP'}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* TOP-LEFT: BROADCAST SCOREBUG + VAR CHECK / ON-FIELD PILL */}
      <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5 max-w-[48%]">
        <div className="flex items-stretch bg-[#06080d]/90 border border-[#1f2b3e] rounded-sm overflow-hidden shadow-lg backdrop-blur-sm">
          <div className="px-2 py-1 bg-[#141c2b] border-r border-[#1f2b3e] flex items-center">
            <span className="font-mono text-[10px] font-bold tracking-wider text-cyan-300 uppercase">
              {incident.competition.split(' ')[0]}
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 font-display text-sm font-bold tracking-wide">
            <span
              className="w-1.5 h-3.5 rounded-[1px]"
              style={{ backgroundColor: incident.homeTeam.kit.primary }}
            />
            <span className="text-white">{incident.homeTeam.code}</span>
            <span className="px-1.5 py-[1px] bg-[#141c2b] text-white font-mono text-xs rounded-[1px]">
              {incident.homeTeam.score} - {incident.awayTeam.score}
            </span>
            <span className="text-white">{incident.awayTeam.code}</span>
            <span
              className="w-1.5 h-3.5 rounded-[1px]"
              style={{ backgroundColor: incident.awayTeam.kit.primary }}
            />
          </div>
          <div className="px-2 py-1 bg-[#141c2b] border-l border-[#1f2b3e] font-mono text-[11px] font-bold text-[#ffb300] flex items-center">
            {incident.minute}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#06080d]/90 border border-[#ffb300]/60 rounded-sm shadow-md backdrop-blur-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#ffb300]" />
            </span>
            <span className="font-mono text-[10px] font-bold tracking-widest text-[#ffb300]">
              VAR CHECK IN PROGRESS
            </span>
          </div>

          <div className="px-2 py-0.5 bg-[#0d121c]/90 border border-[#1f2b3e] rounded-sm font-mono text-[10px] font-semibold text-slate-200 backdrop-blur-sm">
            ON-FIELD:{' '}
            <span className="text-white font-bold">
              {incident.onFieldCall.decision}
            </span>
          </div>
        </div>
      </div>

      {/* TOP-RIGHT: CAMERA TALLY, ZOOM, SMPTE TIMECODE, SPEED TAG */}
      <div className="absolute top-2.5 right-2.5 flex flex-col items-end gap-1.5 max-w-[48%]">
        <div className="flex items-center gap-2 px-2.5 py-1 bg-[#06080d]/90 border border-[#1f2b3e] rounded-sm shadow-lg backdrop-blur-sm">
          <span className="flex items-center gap-1">
            <span
              className={`w-2 h-2 rounded-full ${
                isPlaying ? 'bg-[#ff2e4c] animate-pulse' : 'bg-[#00e5ff]'
              }`}
            />
            <span className="font-mono text-[10px] font-bold tracking-wider text-slate-400">
              {isPlaying ? 'REC' : 'HOLD'}
            </span>
          </span>
          <span className="font-mono text-[11px] font-bold tracking-wider text-white truncate">
            {activeCamera.code} · {activeCamera.name.toUpperCase()} ·{' '}
            <span className="text-cyan-300">{activeCamera.lensType}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <div
            className={`flex items-center gap-1 px-2 py-0.5 rounded-sm border font-mono text-[10px] font-bold backdrop-blur-sm ${
              zoomState.zoom > 1.05
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-[#06080d]/85 border-[#1f2b3e] text-slate-300'
            }`}
          >
            <ZoomIn className="w-3 h-3" />
            <span>ZOOM {zoomState.zoom.toFixed(1)}x</span>
          </div>

          <div className="px-2 py-0.5 bg-[#06080d]/90 border border-[#1f2b3e] rounded-sm font-mono text-[10px] font-bold tracking-wider text-slate-100 tabular-nums backdrop-blur-sm">
            {smpte}
          </div>

          <div
            className={`px-2 py-0.5 border rounded-sm font-mono text-[10px] font-bold tracking-wider backdrop-blur-sm ${speedTag.classes}`}
          >
            {speedTag.label}
          </div>
        </div>
      </div>

      {/* BOTTOM-LEFT: LIVE REF-TO-VAR RADIO COMMS TICKER */}
      {visibleComms.length > 0 && (
        <div className="absolute bottom-2.5 left-2.5 w-[330px] max-w-[46%] bg-[#06080d]/88 border border-[#1f2b3e] rounded-sm p-2 backdrop-blur-sm shadow-lg">
          <div className="flex items-center justify-between border-b border-[#1f2b3e] pb-1 mb-1.5">
            <div className="flex items-center gap-1.5">
              <Radio className="w-3 h-3 text-[#00e5ff]" />
              <span className="font-mono text-[9px] font-bold tracking-widest text-cyan-300 uppercase">
                LIVE VOR // REF COMMS
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Mic className="w-3 h-3 text-emerald-400" />
              <span className="font-mono text-[9px] text-emerald-400 font-semibold">
                CH-1 OPEN
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            {visibleComms.map((line, i) => {
              const isLatest = i === visibleComms.length - 1;
              return (
                <div
                  key={`${line.tLabel}-${line.speaker}-${i}`}
                  className={`flex items-start gap-1.5 text-[11px] leading-snug ${
                    isLatest ? 'opacity-100' : 'opacity-60'
                  }`}
                >
                  <span
                    className={`px-1 py-[1px] text-[9px] font-mono font-bold border rounded-[2px] shrink-0 mt-0.5 ${getSpeakerBadge(
                      line.speaker
                    )}`}
                  >
                    {line.speaker}
                  </span>
                  <span className="font-sans text-slate-100 line-clamp-2">
                    {line.text}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BOTTOM-RIGHT: LIVE HAWK-EYE OFFSIDE DELTA TELEMETRY PILL */}
      {(hasBothLines ||
        calibration.defenderLineX !== null ||
        calibration.attackerLineX !== null) && (
        <div className="absolute bottom-2.5 right-2.5 px-3 py-1.5 bg-[#06080d]/92 border border-[#1f2b3e] rounded-sm shadow-[0_4px_20px_rgba(0,0,0,0.7)] backdrop-blur-md flex items-center gap-2.5 whitespace-nowrap">
          {calibration.defenderLineX !== null && (
            <span className="font-mono text-[11px] font-bold text-blue-400 tabular-nums">
              BLUE DEF: {calibration.defenderLineX.toFixed(2)}m
            </span>
          )}
          {calibration.defenderLineX !== null &&
            calibration.attackerLineX !== null && (
              <span className="text-slate-600 font-mono text-xs">|</span>
            )}
          {calibration.attackerLineX !== null && (
            <span className="font-mono text-[11px] font-bold text-rose-400 tabular-nums">
              RED ATT: {calibration.attackerLineX.toFixed(2)}m
            </span>
          )}
          {hasBothLines && offsideDeltaCm !== null && (
            <>
              <span className="text-slate-600 font-mono text-xs">|</span>
              <span
                className={`px-2 py-0.5 rounded-sm border font-mono text-[11px] font-extrabold tracking-wide tabular-nums ${
                  isOffsideDelta
                    ? 'bg-rose-500/20 border-rose-500/60 text-rose-300'
                    : 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                }`}
              >
                DELTA: {offsideDeltaCm > 0 ? `+${offsideDeltaCm.toFixed(1)}` : offsideDeltaCm.toFixed(1)} cm (
                {isOffsideDelta ? 'OFFSIDE' : 'ONSIDE'})
              </span>
            </>
          )}
          {!hasBothLines && (
            <span className="font-mono text-[10px] text-slate-400 uppercase">
              {calibration.defenderLineX === null
                ? 'PLACE BLUE DEF LINE'
                : 'PLACE RED ATT LINE'}
            </span>
          )}
        </div>
      )}

      {/* 4x LIVE PIXEL MAGNIFIER LOUPE */}
      {showLoupe && hoverInfo && (
        <div
          className="absolute z-30 flex flex-col bg-[#06080d]/95 border-2 rounded-sm shadow-[0_8px_32px_rgba(0,0,0,0.85)] overflow-hidden"
          style={{
            left: `${loupeCoords.left}px`,
            top: `${loupeCoords.top}px`,
            borderColor: toolAccent.stroke,
          }}
        >
          {/* Loupe Top Header */}
          <div className="flex items-center justify-between px-1.5 py-0.5 bg-[#0d121c] border-b border-[#1f2b3e]">
            <div className="flex items-center gap-1">
              <Crosshair
                className="w-2.5 h-2.5"
                style={{ color: toolAccent.stroke }}
              />
              <span className="font-mono text-[9px] font-bold tracking-wider text-slate-200">
                4.0x OPTIC
              </span>
            </div>
            <span className="font-mono text-[9px] font-bold text-cyan-300 tabular-nums">
              X:{hoverInfo.worldPos[0].toFixed(2)}m
            </span>
          </div>

          {/* 132x132px Magnifier Canvas */}
          <canvas
            ref={loupeCanvasRef}
            width={LOUPE_SIZE}
            height={LOUPE_SIZE}
            className="block w-[132px] h-[132px]"
          />

          {/* Snap Readout Footer */}
          <div
            className={`px-1.5 py-0.5 border-t font-mono text-[9px] font-bold tracking-wider truncate max-w-[136px] ${toolAccent.badgeClass}`}
          >
            {hoverInfo.snappedActorLabel
              ? `SNAP: ${hoverInfo.snappedActorLabel.toUpperCase()}`
              : 'PITCH TURF'}
          </div>
        </div>
      )}
    </div>
  );
};

export default BroadcastHud;
