import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Aperture,
  ArrowRight,
  Box,
  Crosshair,
  Expand,
  Focus,
  Layers,
  MessageSquare,
  Mic,
  Minimize2,
  Orbit,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Target,
  Timer,
  X,
  ZoomIn,
} from 'lucide-react';
import { BroadcastHudProps } from '../types/ui';
import { ActiveVarTool, CameraId, CameraPreset, VarIncident } from '../types/var';
import { TacticalRadar } from './TacticalRadar';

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

function formatSpeedTag(
  speed: number,
  isPro: boolean
): { label: string; classes: string } {
  if (speed <= 0.15) {
    return {
      label: isPro ? '0.1x SUPER SLOW-MO' : '0.1x',
      classes: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50',
    };
  }
  if (speed <= 0.3) {
    return {
      label: isPro ? '0.25x SLOW-MO' : '0.25x',
      classes: 'bg-blue-500/20 text-blue-300 border-blue-400/50',
    };
  }
  if (speed <= 0.6) {
    return {
      label: isPro ? '0.5x HALF-SPEED' : '0.5x',
      classes: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
    };
  }
  return {
    label: isPro ? '1.0x REAL-TIME' : '1.0x',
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
  const secMatch = /^(\d+(?:\.\d+)?)s?$/i.exec(trimmed);
  if (secMatch) {
    const val = parseFloat(secMatch[1]);
    if (val <= durationSec + 0.8) {
      return val;
    }
  }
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
  prompt: string | null;
  stepTag: string | null;
} {
  switch (tool) {
    case 'offside_defender':
      return {
        stroke: '#3b82f6',
        badgeClass: 'bg-blue-600/90 text-white border-blue-300',
        prompt:
          "Step 1 of 2: Click the last defender's furthest-back body part (e.g. heel or shoulder)",
        stepTag: 'BLUE DEF LINE',
      };
    case 'offside_attacker':
      return {
        stroke: '#ff2e4c',
        badgeClass: 'bg-rose-600/90 text-white border-rose-300',
        prompt:
          "Step 2 of 2: Click the attacker's furthest-forward body part",
        stepTag: 'RED ATT LINE',
      };
    case 'pin_contact':
      return {
        stroke: '#ffb300',
        badgeClass: 'bg-amber-500/90 text-slate-950 border-amber-200',
        prompt: 'Click the exact contact point on the player or turf',
        stepTag: 'CONTACT PIN',
      };
    default:
      return {
        stroke: '#00e5ff',
        badgeClass: 'bg-cyan-500/90 text-slate-950 border-cyan-200',
        prompt: null,
        stepTag: null,
      };
  }
}

function resolveCamera(
  incident: VarIncident,
  camId: CameraId,
  fallbackIndex: number
): CameraPreset {
  return (
    incident.cameras.find((c) => c.id === camId) ??
    incident.cameras[fallbackIndex] ??
    incident.cameras[0]
  );
}

export const BroadcastHud: React.FC<BroadcastHudProps> = ({
  incident,
  currentFrame,
  isPlaying,
  speed,
  viewMode,
  activeCameraId,
  dualCameraIds,
  quadCameraIds,
  activeTool,
  zoomState,
  calibration,
  hoverInfo,
  viewportCanvas,
  broadcastOverlay,
  stadiumVerdict,
  cinemaMode,
  showRadar,
  operatorMode,
  freeOrbit,
  playbackRef,
  liveWatchSession,
  academySession,
  commsDismissed,
  proofMode = false,
  onSelectCamera,
  onFocusPaneCamera,
  onSelectViewMode,
  onSetDualSlot,
  onSetQuadSlot,
  onToggleRadar,
  onToggleCinemaMode,
  onToggleFreeOrbit,
  onToggleGltReplay,
  onToggleCommsDismissed,
  onStopPlayLiveWatch,
  onSkipVerdictPreview,
  onReopenVerdictReport,
  onNextIncidentFromProof,
  onCloseProofMode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [localCommsDismissed, setLocalCommsDismissed] = useState(false);

  useEffect(() => {
    setLocalCommsDismissed(false);
  }, [incident.id]);

  const isPro = operatorMode === 'pro';
  const isCommsHidden = commsDismissed ?? localCommsDismissed;
  const handleToggleComms = () => {
    if (onToggleCommsDismissed) {
      onToggleCommsDismissed();
    } else {
      setLocalCommsDismissed((prev) => !prev);
    }
  };

  const fps = incident.fps || 50;
  const currentTimeSec = currentFrame / fps;

  const activeCamera =
    incident.cameras.find((c) => c.id === activeCameraId) ?? incident.cameras[0];

  const speedTag = formatSpeedTag(speed, isPro);
  const smpte = formatSmpte(currentFrame, fps);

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
    return isPro ? upToNow.slice(-3) : upToNow.slice(-1);
  }, [incident.commsTranscript, incident.durationSec, currentTimeSec, isPro]);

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

  const showFocusPeaking =
    broadcastOverlay.focusPeaking ||
    (broadcastOverlay.enabled && activeTool !== 'inspect');

  const isLiveWatchWatching =
    Boolean(liveWatchSession?.active) && liveWatchSession?.phase === 'watching';
  const gltTruth = incident.groundTruth.gltTruth;
  const showGltCard = Boolean(calibration.gltReplayActive && gltTruth);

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

      ctx.beginPath();
      ctx.arc(mid, mid, 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mid - 1, mid - 1, 2, 2);
      ctx.restore();

      rafId = requestAnimationFrame(drawLoupe);
    };

    drawLoupe();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    showLoupe,
    hoverInfo,
    viewportCanvas,
    toolAccent.stroke,
    currentFrame,
    zoomState,
    activeCameraId,
  ]);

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

  const dualFeeds = useMemo(
    () => dualCameraIds.map((id, idx) => resolveCamera(incident, id, idx)),
    [incident, dualCameraIds]
  );

  const quadFeeds = useMemo(
    () => quadCameraIds.map((id, idx) => resolveCamera(incident, id, idx)),
    [incident, quadCameraIds]
  );

  const handleExpandPane = (camId: CameraId) => {
    if (onFocusPaneCamera) {
      onFocusPaneCamera(camId);
    } else {
      onSelectCamera(camId);
    }
    onSelectViewMode('single');
  };

  // GLT 2D cross-section geometry values (only computed when gltTruth exists)
  const gltGeometry = useMemo(() => {
    if (!gltTruth) return null;
    const scale = 0.36; // px per mm
    const insideLineEdgeX = 116;
    const lineWidthPx = 120 * scale; // 43.2px
    const lineLeftX = insideLineEdgeX - lineWidthPx;
    const clampedMarginMm = Math.max(-165, Math.min(165, gltTruth.marginMm));
    const ballRadiusPx = 110 * scale; // 39.6px
    const ballBackEdgeX = insideLineEdgeX + clampedMarginMm * scale;
    const ballCenterX = ballBackEdgeX + ballRadiusPx;
    return {
      insideLineEdgeX,
      lineWidthPx,
      lineLeftX,
      ballRadiusPx,
      ballBackEdgeX,
      ballCenterX,
    };
  }, [gltTruth]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none select-none overflow-hidden z-10"
    >
      {/* Subtle always-on broadcast viewport weld vignette + camera safe-frame corner ticks */}
      <div className="vor-viewport-weld absolute inset-0" aria-hidden="true" />
      <div className="absolute inset-2 pointer-events-none z-10" aria-hidden="true">
        <div className="absolute top-0 left-0 w-3 h-3 border-t border-l border-white/20" />
        <div className="absolute top-0 right-0 w-3 h-3 border-t border-r border-white/20" />
        <div className="absolute bottom-0 left-0 w-3 h-3 border-b border-l border-white/20" />
        <div className="absolute bottom-0 right-0 w-3 h-3 border-b border-r border-white/20" />
      </div>

      {/* Subtle broadcast scanlines (Pro VOR or Lens FX) */}
      {(isPro || broadcastOverlay.enabled) && (
        <div className="vor-scanlines absolute inset-0 opacity-25" />
      )}

      {/* BROADCAST OPTICAL LENS AUTHENTICITY OVERLAY */}
      {broadcastOverlay.enabled && (
        <div className="absolute inset-0 pointer-events-none">
          <svg
            className="absolute inset-0 w-full h-full"
            preserveAspectRatio="none"
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="vorLensVignette" cx="50%" cy="50%" r="68%">
                <stop offset="58%" stopColor="rgba(0,0,0,0)" />
                <stop offset="88%" stopColor="rgba(4,8,15,0.28)" />
                <stop offset="100%" stopColor="rgba(2,4,9,0.62)" />
              </radialGradient>
            </defs>
            <rect width="100" height="100" fill="url(#vorLensVignette)" />
            <ellipse
              cx="50"
              cy="50"
              rx="48.5"
              ry="47.5"
              fill="none"
              stroke="rgba(0,229,255,0.12)"
              strokeWidth="0.25"
            />
          </svg>

          <div
            className="absolute inset-0 opacity-[0.045] mix-blend-overlay"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255,255,255,0.85) 0.55px, transparent 0.55px), radial-gradient(rgba(0,229,255,0.75) 0.5px, transparent 0.5px)',
              backgroundSize: '6px 6px',
              backgroundPosition: '0 0, 3px 3px',
            }}
          />

          <div className="absolute inset-[3.5%] pointer-events-none">
            <div className="absolute top-0 left-0 w-5 h-5 border-t border-l border-white/30" />
            <div className="absolute top-0 right-0 w-5 h-5 border-t border-r border-white/30" />
            <div className="absolute bottom-0 left-0 w-5 h-5 border-b border-l border-white/30" />
            <div className="absolute bottom-0 right-0 w-5 h-5 border-b border-r border-white/30" />
          </div>
        </div>
      )}

      {/* FOCUS-PEAKING ASSIST RETICLE */}
      {showFocusPeaking && (
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-20">
            <div className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00e5ff]/75" />
            <div className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#00e5ff]/75" />
            <div className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#00e5ff]/75" />
            <div className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#00e5ff]/75" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-px bg-[#ffb300]/75" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-px bg-[#ffb300]/75" />
          </div>
        </div>
      )}

      {/* DUAL 2-UP VERTICAL DIVIDER & INTERACTIVE PANE BADGES */}
      {viewMode === 'dual' && (
        <div className="absolute inset-0">
          <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-[#00e5ff]/45 shadow-[0_0_8px_rgba(0,229,255,0.35)]" />
          {isPro && (
            <div className="vor-glass absolute left-1/2 top-2.5 -translate-x-1/2 px-2 py-0.5 border border-[#00e5ff]/55 rounded-sm font-mono text-[9px] font-extrabold tracking-[0.14em] text-cyan-300">
              2-UP SYNC
            </div>
          )}

          {dualFeeds.map((cam, idx) => {
            const isActivePane = cam.id === activeCameraId;
            const slotIdx = idx as 0 | 1;
            const posClasses =
              idx === 0
                ? 'left-2.5 top-[calc(50%+14px)]'
                : 'left-[calc(50%+10px)] top-[calc(50%+14px)]';

            return (
              <div
                key={`dual-hud-${idx}`}
                className={`absolute ${posClasses} vor-glass flex items-center gap-1.5 px-2 py-0.5 rounded-sm border max-w-[46%] ${
                  isActivePane
                    ? '!border-[#00e5ff]/85 text-cyan-100 shadow-[0_0_12px_rgba(0,229,255,0.28)]'
                    : 'text-slate-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isActivePane ? 'bg-[#00e5ff]' : 'bg-slate-500'
                  }`}
                />
                <span className="font-mono text-[9px] font-extrabold text-cyan-300 shrink-0 tabular-nums">
                  D{idx + 1}
                </span>
                <span className="font-mono text-[10px] font-bold tracking-[0.08em] shrink-0 tabular-nums">
                  {cam.code}
                </span>
                <span className="hidden sm:inline font-mono text-[9px] text-slate-300 uppercase truncate max-w-[85px]">
                  {cam.shortLabel}
                </span>

                {isPro && isActivePane && (
                  <span className="hidden md:inline px-1 py-[1px] bg-[#00e5ff] text-slate-950 font-mono text-[8px] font-extrabold rounded-[1px] shrink-0">
                    FOCUS
                  </span>
                )}

                {onSetDualSlot && (
                  <select
                    value={cam.id}
                    aria-label={`Change Dual Pane D${idx + 1} camera`}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onSetDualSlot(slotIdx, e.target.value as CameraId)
                    }
                    className="pointer-events-auto bg-[#0d121c] border border-white/15 hover:border-cyan-400 rounded-[2px] px-1 py-0.5 font-mono text-[9px] text-slate-200 focus:outline-none cursor-pointer shrink-0"
                  >
                    {incident.cameras.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleExpandPane(cam.id);
                  }}
                  title={`Expand ${cam.code} to Single View`}
                  className="pointer-events-auto px-1.5 py-0.5 bg-[#141c2b] hover:bg-cyan-500/25 border border-cyan-500/45 text-cyan-200 rounded-[2px] font-mono text-[8px] font-extrabold flex items-center gap-0.5 transition-colors shrink-0"
                >
                  <Expand className="w-2.5 h-2.5" />
                  <span className="hidden sm:inline">EXPAND</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* QUAD-VIEW 2x2 CROSSHAIR DIVIDERS & CUSTOMIZABLE QUADRANT LABELS */}
      {viewMode === 'quad' && (
        <div className="absolute inset-0">
          <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-[#00e5ff]/35 shadow-[0_0_8px_rgba(0,229,255,0.3)]" />
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px bg-[#00e5ff]/35 shadow-[0_0_8px_rgba(0,229,255,0.3)]" />
          <div className="vor-glass absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 border !border-[#00e5ff]/55 rounded-full flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-[#00e5ff]" />
          </div>

          {quadFeeds.map((cam, idx) => {
            const isActiveQuad = cam.id === activeCameraId;
            const slotIdx = idx as 0 | 1 | 2 | 3;
            const posClasses =
              idx === 0
                ? 'left-2.5 top-[calc(50%-34px)]'
                : idx === 1
                  ? 'left-[calc(50%+10px)] top-[calc(50%-34px)]'
                  : idx === 2
                    ? 'left-2.5 top-[calc(50%+10px)]'
                    : 'left-[calc(50%+10px)] top-[calc(50%+10px)]';

            return (
              <div
                key={`quad-hud-${idx}`}
                className={`absolute ${posClasses} vor-glass flex items-center gap-1.5 px-2 py-0.5 rounded-sm border max-w-[46%] ${
                  isActiveQuad
                    ? '!border-[#00e5ff]/85 text-cyan-200 shadow-[0_0_10px_rgba(0,229,255,0.26)]'
                    : 'text-slate-300'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isActiveQuad ? 'bg-[#00e5ff]' : 'bg-slate-500'
                  }`}
                />
                <span className="font-mono text-[9px] font-extrabold text-cyan-300">
                  Q{idx + 1}
                </span>
                <span className="font-mono text-[10px] font-bold tracking-wider shrink-0">
                  {cam.code}
                </span>
                <span
                  className={`font-mono text-[9px] uppercase opacity-80 truncate max-w-[68px] ${
                    idx === 1 && showRadar ? 'hidden 2xl:inline' : 'hidden md:inline'
                  }`}
                >
                  {cam.shortLabel}
                </span>

                {onSetQuadSlot && (
                  <select
                    value={cam.id}
                    aria-label={`Change Quad slot Q${idx + 1} camera`}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onSetQuadSlot(slotIdx, e.target.value as CameraId)
                    }
                    className="pointer-events-auto bg-[#0d121c] border border-[#1f2b3e] hover:border-cyan-400 rounded-[2px] px-1 py-0 font-mono text-[9px] text-slate-200 focus:outline-none cursor-pointer"
                  >
                    {incident.cameras.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleExpandPane(cam.id);
                  }}
                  title={`Expand Q${idx + 1} (${cam.code}) to Single Feed`}
                  className="pointer-events-auto px-1 py-[1px] bg-[#141c2b] hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 rounded-[2px] font-mono text-[8px] font-bold flex items-center gap-0.5 shrink-0"
                >
                  <Expand className="w-2.5 h-2.5" />
                  <span className="hidden sm:inline">
                    {isActiveQuad ? 'FOCUS' : 'EXPAND'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* TOP HUD SAFE BAR: SCOREBUG (LEFT) + CAM TALLY (RIGHT) + CENTER ALERTS BELOW (NEVER OVERLAPPING) */}
      <div className="absolute top-2.5 inset-x-2.5 flex flex-col gap-1.5 pointer-events-none z-20">
        <div className="flex items-start justify-between gap-2">
          {/* TOP-LEFT: BROADCAST SCOREBUG + VAR CHECK / ON-FIELD / MULTI-PHASE APP */}
          <div className="flex flex-col items-start gap-1.5 min-w-0 max-w-[54%]">
            <div className="vor-glass flex items-stretch border rounded-sm overflow-hidden">
              <div className="px-2 py-1 bg-[#141d2e]/85 border-r border-white/10 flex items-center">
                <span className="font-mono text-[10px] font-bold tracking-[0.12em] text-cyan-300 uppercase">
                  {incident.competition.split(' ')[0]}
                </span>
              </div>
              <div className="flex items-center gap-1.5 px-2 py-1 font-display text-sm font-bold tracking-wide">
                <span
                  className="w-1.5 h-3.5 rounded-[1px]"
                  style={{ backgroundColor: incident.homeTeam.kit.primary }}
                />
                <span className="text-white">{incident.homeTeam.code}</span>
                <span className="px-1.5 py-[1px] bg-[#121a28]/90 border border-white/10 text-white font-mono text-xs rounded-[2px] tabular-nums">
                  {incident.homeTeam.score} - {incident.awayTeam.score}
                </span>
                <span className="text-white">{incident.awayTeam.code}</span>
                <span
                  className="w-1.5 h-3.5 rounded-[1px]"
                  style={{ backgroundColor: incident.awayTeam.kit.primary }}
                />
              </div>
              <div className="px-2 py-1 bg-[#141d2e]/85 border-l border-white/10 font-mono text-[11px] font-bold text-[#ffb300] flex items-center tabular-nums">
                {incident.minute}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {proofMode ? (
                <div className="vor-glass flex items-center gap-1.5 px-2 py-0.5 border !border-emerald-400/65 rounded-sm">
                  <span className="relative flex h-2 w-2">
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                  </span>
                  <span className="font-mono text-[10px] font-bold tracking-[0.12em] text-emerald-300">
                    OFFICIAL PROOF
                  </span>
                </div>
              ) : (
                !isLiveWatchWatching && (
                  <div className="vor-glass flex items-center gap-1.5 px-2 py-0.5 border !border-[#ffb300]/55 rounded-sm">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#ffb300]" />
                    </span>
                    <span className="font-mono text-[10px] font-bold tracking-[0.12em] text-[#ffb300]">
                      {isPro ? 'VAR CHECK IN PROGRESS' : 'VAR CHECK'}
                    </span>
                  </div>
                )
              )}

              <div className="vor-glass px-2 py-0.5 border rounded-sm font-mono text-[10px] font-semibold text-slate-200 tracking-[0.06em]">
                ON-FIELD:{' '}
                <span className="text-white font-bold">
                  {incident.onFieldCall.decision}
                </span>
              </div>
            </div>

            {incident.appPhases && incident.appPhases.length > 0 && (
              <div className="vor-glass px-2 py-0.5 border !border-violet-400/55 rounded-sm font-mono text-[10px] font-bold tracking-[0.1em] text-violet-200 flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-violet-300" />
                <span>
                  {isPro
                    ? `MULTI-PHASE APP CHECK (${incident.appPhases.length} STAGES)`
                    : `2-PHASE APP CHECK`}
                </span>
              </div>
            )}

            {/* Pro-only verbose Optical Lens / Focus Peaking badges */}
            {isPro && (broadcastOverlay.enabled || showFocusPeaking) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {broadcastOverlay.enabled && (
                  <div className="vor-glass flex items-center gap-1.5 px-2 py-0.5 border rounded-sm font-mono text-[9px] font-bold tracking-[0.1em] text-slate-300 tabular-nums">
                    <Aperture className="w-3 h-3 text-[#00e5ff]" />
                    <span>
                      OPTICAL · f/2.8 · 1/1000s ·{' '}
                      <span className="text-cyan-300 uppercase">
                        {activeCamera.lensType}
                      </span>
                    </span>
                  </div>
                )}
                {showFocusPeaking && (
                  <div className="vor-glass px-2 py-0.5 border !border-amber-400/55 rounded-sm font-mono text-[9px] font-bold tracking-[0.12em] text-amber-300 flex items-center gap-1">
                    <Focus className="w-2.5 h-2.5 text-[#ffb300]" />
                    <span>PEAKING ASSIST: ACTIVE</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* TOP-RIGHT: CAMERA TALLY, ZOOM, SMPTE (Pro), SPEED TAG */}
          <div className="flex flex-col items-end gap-1.5 min-w-0 max-w-[44%]">
            <div className="vor-glass flex items-center gap-1.5 px-2.5 py-1 border rounded-sm max-w-full">
              <span className="flex items-center gap-1 shrink-0">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isPlaying ? 'bg-[#ff2e4c] animate-pulse shadow-[0_0_6px_#ff2e4c]' : 'bg-[#00e5ff]'
                  }`}
                />
                {isPro && (
                  <span className="font-mono text-[10px] font-bold tracking-[0.1em] text-slate-400">
                    {isPlaying ? 'REC' : 'HOLD'}
                  </span>
                )}
              </span>
              {isPro ? (
                <span className="font-mono text-[11px] font-bold tracking-[0.06em] text-white truncate tabular-nums">
                  {activeCamera.code} · {activeCamera.name.toUpperCase()} ·{' '}
                  <span className="text-cyan-300">{activeCamera.lensType}</span>
                </span>
              ) : (
                <span className="font-mono text-[11px] font-bold tracking-[0.06em] text-white truncate tabular-nums">
                  {activeCamera.code} · {activeCamera.shortLabel}
                </span>
              )}
              {!isPro && (
                <span
                  className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[10px] font-bold tracking-[0.08em] shrink-0 tabular-nums ${speedTag.classes}`}
                >
                  {speedTag.label}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {cinemaMode && (
                <button
                  type="button"
                  onClick={onToggleCinemaMode}
                  className="vor-glass pointer-events-auto px-2 py-0.5 border !border-emerald-400/60 hover:bg-emerald-500/25 text-emerald-200 rounded-sm font-mono text-[10px] font-bold flex items-center gap-1 transition-colors"
                >
                  <Minimize2 className="w-3 h-3" />
                  <span>EXIT CINEMA [F]</span>
                </button>
              )}

              {(isPro || zoomState.zoom > 1.05) && (
                <div
                  className={`vor-glass flex items-center gap-1 px-2 py-0.5 rounded-sm border font-mono text-[10px] font-bold tabular-nums ${
                    zoomState.zoom > 1.05
                      ? '!border-cyan-400/55 text-cyan-200'
                      : 'text-slate-300'
                  }`}
                >
                  <ZoomIn className="w-3 h-3" />
                  <span>ZOOM {zoomState.zoom.toFixed(1)}x</span>
                </div>
              )}

              {isPro && (
                <>
                  <div className="vor-glass px-2 py-0.5 border rounded-sm font-mono text-[10px] font-bold tracking-[0.08em] text-slate-100 tabular-nums">
                    {smpte}
                  </div>

                  <div
                    className={`vor-glass px-2 py-0.5 border rounded-sm font-mono text-[10px] font-bold tracking-[0.08em] tabular-nums ${speedTag.classes}`}
                  >
                    {speedTag.label}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* CENTER STRIP BELOW TOP ROW: PROOF MODE / ACADEMY DRILL / LIVE WATCH / 360 FREE ORBIT / GUIDED CALIBRATION PROMPT */}
        {(proofMode ||
          academySession?.active ||
          isLiveWatchWatching ||
          freeOrbit ||
          toolAccent.prompt) && (
          <div className="flex flex-col items-center gap-1 w-full">
            {proofMode && (() => {
              const gt = incident.groundTruth;
              const ot = gt.offsideTruth;
              const glt = gt.gltTruth;
              const proofFrame =
                gt.kickFrame ?? gt.contactFrame ?? glt?.keyFrame ?? currentFrame;
              const hasUserLines =
                calibration.defenderLineX !== null ||
                calibration.attackerLineX !== null;
              return (
                <div className="vor-glass-strong pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 border !border-emerald-400/65 rounded-sm max-w-full">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Box className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="font-mono text-[10px] font-extrabold tracking-[0.1em] text-emerald-200 uppercase whitespace-nowrap">
                      OFFICIAL GROUND-TRUTH EVIDENCE
                    </span>
                    <span className="px-1.5 py-[1px] bg-[#141c2b] border border-white/15 rounded-[2px] font-mono text-[9px] font-bold text-cyan-300 tabular-nums shrink-0">
                      F{proofFrame}
                    </span>
                    {ot && (
                      <span
                        className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-extrabold tabular-nums shrink-0 ${
                          ot.isOffside
                            ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200'
                            : 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
                        }`}
                      >
                        {ot.marginCm > 0 ? '+' : ''}
                        {ot.marginCm.toFixed(1)}cm {ot.isOffside ? 'OFFSIDE' : 'ONSIDE'}
                      </span>
                    )}
                    {!ot && glt && (
                      <span
                        className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-extrabold tabular-nums shrink-0 ${
                          glt.isGoal
                            ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
                            : 'bg-rose-500/20 border border-rose-400/60 text-rose-200'
                        }`}
                      >
                        {glt.marginMm > 0 ? '+' : ''}
                        {glt.marginMm.toFixed(1)}mm {glt.isGoal ? 'GOAL' : 'NO GOAL'}
                      </span>
                    )}
                    {!ot && !glt && gt.spatialTruth && (
                      <span className="px-1.5 py-[1px] bg-emerald-500/15 border border-emerald-400/50 rounded-[2px] font-mono text-[9px] font-bold text-emerald-100 shrink-0">
                        {gt.spatialTruth.measuredValue}
                      </span>
                    )}
                  </div>

                  {ot && (
                    <span className="hidden xl:inline font-mono text-[9px] text-slate-300 whitespace-nowrap">
                      <span className="text-emerald-300 font-bold">OFFICIAL</span>: Dashed Emerald/Gold
                      {hasUserLines && (
                        <>
                          {' '}· <span className="text-cyan-300 font-bold">YOURS</span>: Solid Blue/Red
                        </>
                      )}
                    </span>
                  )}

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onReopenVerdictReport && (
                      <button
                        type="button"
                        onClick={onReopenVerdictReport}
                        className="px-2 py-0.5 bg-[#141c2b] hover:bg-cyan-500/20 border border-cyan-500/50 text-cyan-200 rounded-[2px] font-mono text-[9px] font-extrabold tracking-wider uppercase transition-colors"
                      >
                        Reopen Report
                      </button>
                    )}
                    {onNextIncidentFromProof && (
                      <button
                        type="button"
                        onClick={onNextIncidentFromProof}
                        className="px-2 py-0.5 bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-300/70 text-cyan-100 rounded-[2px] font-mono text-[9px] font-extrabold tracking-wider uppercase flex items-center gap-1 transition-colors"
                      >
                        <span>Next Case</span>
                        <ArrowRight className="w-2.5 h-2.5" />
                      </button>
                    )}
                    {onCloseProofMode && (
                      <button
                        type="button"
                        onClick={onCloseProofMode}
                        title="Close Proof Overlay"
                        aria-label="Close Proof"
                        className="p-0.5 bg-[#141c2b] hover:bg-slate-700 border border-white/15 hover:border-slate-400 text-slate-300 hover:text-white rounded-[2px] transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
            {academySession?.active && (
              <div className="vor-glass-strong flex items-center gap-2 px-3 py-1 border !border-amber-400/65 rounded-sm">
                <Timer className="w-3.5 h-3.5 text-[#ffb300] shrink-0" />
                <span className="font-mono text-[10px] font-extrabold tracking-[0.08em] text-amber-200 uppercase whitespace-nowrap tabular-nums">
                  DRILL: {academySession.drill.title} · ROUND{' '}
                  {academySession.roundIndex + 1}/{academySession.totalRounds} ·{' '}
                  {Math.max(0, Math.ceil(academySession.remainingSec))}s
                </span>
                {academySession.lastRoundFeedback && (
                  <span
                    className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-extrabold tabular-nums ${
                      academySession.lastRoundFeedback.passed
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                        : 'bg-rose-500/25 text-rose-200 border border-rose-400/60'
                    }`}
                  >
                    {academySession.lastRoundFeedback.passed ? 'PASS' : 'MISS'}{' '}
                    {academySession.lastRoundFeedback.score}
                  </span>
                )}
              </div>
            )}

            {isLiveWatchWatching && (
              <div className="vor-glass-strong flex items-center gap-2 px-3 py-1 border !border-rose-400/70 rounded-sm max-w-full">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-80" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                </span>
                <span className="font-mono text-[10px] font-extrabold tracking-[0.12em] text-rose-100 uppercase whitespace-nowrap">
                  LIVE MATCH FEED
                </span>
                {incident.liveWatch?.broadcastTicker && (
                  <span className="hidden md:inline font-sans text-[11px] text-rose-100/90 truncate max-w-[260px]">
                    · {incident.liveWatch.broadcastTicker}
                  </span>
                )}
              </div>
            )}

            {freeOrbit && (
              <div className="vor-glass-strong pointer-events-auto flex items-center gap-2 px-3 py-1 border !border-[#00e5ff]/65 rounded-sm">
                <Orbit className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                <span className="font-mono text-[10px] font-bold tracking-[0.06em] text-cyan-100 whitespace-nowrap">
                  360° FREE ORBIT · Drag to rotate · Scroll to zoom
                </span>
                <button
                  type="button"
                  onClick={onToggleFreeOrbit}
                  className="px-2 py-0.5 bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/60 text-cyan-100 rounded-[2px] font-mono text-[9px] font-extrabold tracking-wider transition-colors shrink-0"
                >
                  Exit Orbit [O]
                </button>
              </div>
            )}

            {toolAccent.prompt && (
              <div
                className="vor-glass-strong flex items-center gap-2 px-3.5 py-1.5 border rounded-sm max-w-full"
                style={{
                  borderColor: toolAccent.stroke,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 8px 28px rgba(0,0,0,0.75), 0 0 14px ${toolAccent.stroke}28`,
                }}
              >
                {activeTool === 'pin_contact' ? (
                  <Target className="w-3.5 h-3.5 text-[#ffb300] shrink-0" />
                ) : (
                  <Crosshair
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: toolAccent.stroke }}
                  />
                )}
                <span className="font-sans text-xs font-semibold text-white leading-snug">
                  {toolAccent.prompt}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* LIVE 2D TACTICAL RADAR (TOP-RIGHT BELOW TALLY) */}
      {showRadar && (
        <div
          className={`absolute ${
            isPro ? 'top-[86px]' : 'top-[62px]'
          } right-2.5 pointer-events-auto z-20 ${
            showGltCard ? 'hidden sm:block' : ''
          }`}
        >
          <TacticalRadar
            incident={incident}
            activeCameraId={activeCameraId}
            playbackRef={playbackRef}
            currentFrame={currentFrame}
            onClose={onToggleRadar}
          />
        </div>
      )}

      {/* HAWK-EYE GLT 2D CROSS-SECTION CARD (docks beside Radar when Radar is open so zero overlap) */}
      {showGltCard && gltTruth && gltGeometry && (
        <div
          className={`vor-glass-strong pointer-events-auto absolute ${
            showRadar ? 'right-[240px] lg:right-[246px]' : 'right-2.5'
          } ${
            hasBothLines ? 'bottom-12' : 'bottom-2.5'
          } z-20 w-[228px] lg:w-[258px] max-w-[calc(100%-20px)] border rounded-sm overflow-hidden ${
            gltTruth.isGoal ? '!border-emerald-400/70' : '!border-rose-400/70'
          }`}
        >
          <div className="px-2.5 py-1.5 bg-[#0f1624]/90 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[10px] font-extrabold tracking-wider ${
                  gltTruth.isGoal
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-rose-500 text-white'
                }`}
              >
                {gltTruth.isGoal ? 'GOAL' : 'NO GOAL'}
              </span>
              <span className="font-mono text-[9px] font-bold tracking-wider text-cyan-300 truncate">
                HAWK-EYE GLT
              </span>
            </div>
            {onToggleGltReplay && (
              <button
                type="button"
                onClick={onToggleGltReplay}
                aria-label="Close Hawk-Eye GLT diagram"
                className="text-slate-400 hover:text-white p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="p-2 flex flex-col gap-1.5">
            {/* Cross-Section Millimeter Diagram */}
            <svg
              viewBox="0 0 240 92"
              className="w-full h-[88px] bg-[#07111a] border border-[#1f2b3e] rounded-[2px]"
              aria-label="Hawk-Eye Goal-Line Technology Cross-Section Diagram"
            >
              {/* Turf vs Goal Mouth Background */}
              <rect x="0" y="0" width={gltGeometry.lineLeftX} height="92" fill="#091a14" />
              <rect
                x={gltGeometry.insideLineEdgeX}
                y="0"
                width={240 - gltGeometry.insideLineEdgeX}
                height="92"
                fill="#071220"
              />
              {/* 120mm Painted White Goal Line */}
              <rect
                x={gltGeometry.lineLeftX}
                y="0"
                width={gltGeometry.lineWidthPx}
                height="92"
                fill="rgba(241,245,249,0.88)"
              />
              {/* Goal-Line Decision Plane (Inside Edge) */}
              <line
                x1={gltGeometry.insideLineEdgeX}
                y1="0"
                x2={gltGeometry.insideLineEdgeX}
                y2="92"
                stroke="#00e5ff"
                strokeWidth="1.5"
                strokeDasharray="3 2"
              />
              {/* Goalpost cross-section circle */}
              <circle
                cx={gltGeometry.lineLeftX + gltGeometry.lineWidthPx / 2}
                cy="12"
                r="5"
                fill="#ffffff"
                stroke="#475569"
                strokeWidth="1.2"
              />
              {/* Ball sphere */}
              <circle
                cx={gltGeometry.ballCenterX}
                cy="48"
                r={gltGeometry.ballRadiusPx}
                fill={gltTruth.isGoal ? 'rgba(16,185,129,0.28)' : 'rgba(255,46,76,0.25)'}
                stroke={gltTruth.isGoal ? '#34d399' : '#fb7185'}
                strokeWidth="2"
              />
              {/* Ball Back-Edge Vertical Projection */}
              <line
                x1={gltGeometry.ballBackEdgeX}
                y1="14"
                x2={gltGeometry.ballBackEdgeX}
                y2="82"
                stroke={gltTruth.isGoal ? '#34d399' : '#ffb300'}
                strokeWidth="1.5"
              />
              {/* Labels */}
              <text
                x="8"
                y="14"
                fill="#94a3b8"
                fontSize="8"
                fontFamily="monospace"
                fontWeight="700"
              >
                PITCH
              </text>
              <text
                x="232"
                y="14"
                textAnchor="end"
                fill="#38bdf8"
                fontSize="8"
                fontFamily="monospace"
                fontWeight="700"
              >
                GOAL
              </text>
              <text
                x="232"
                y="84"
                textAnchor="end"
                fill={gltTruth.isGoal ? '#34d399' : '#fb7185'}
                fontSize="9"
                fontFamily="monospace"
                fontWeight="800"
              >
                {gltTruth.marginMm >= 0
                  ? `+${gltTruth.marginMm.toFixed(1)}mm`
                  : `${gltTruth.marginMm.toFixed(1)}mm`}
              </text>
            </svg>

            <div className="flex items-center justify-between font-mono text-[10px]">
              <span className="text-slate-300 font-semibold truncate">
                {gltTruth.marginMm >= 0
                  ? `Whole ball over line by +${gltTruth.marginMm.toFixed(1)} mm`
                  : `Short of crossing by ${Math.abs(gltTruth.marginMm).toFixed(1)} mm`}
              </span>
              <span className="text-slate-400 shrink-0 ml-1">F{gltTruth.keyFrame}</span>
            </div>
          </div>
        </div>
      )}

      {/* LIVE MATCH WATCH: PROMINENT BOTTOM-CENTER FITTS'S-LAW STOP PLAY CTA */}
      {isLiveWatchWatching && onStopPlayLiveWatch && (
        <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-30">
          <button
            type="button"
            onClick={onStopPlayLiveWatch}
            className="px-6 py-3 bg-gradient-to-r from-rose-600 via-[#ff2e4c] to-amber-500 hover:brightness-110 border-2 border-amber-200 text-white rounded-sm font-display text-lg sm:text-xl font-extrabold tracking-widest uppercase flex items-center gap-2.5 shadow-[0_0_32px_rgba(255,46,76,0.55)] animate-pulse transition-all"
          >
            <Radio className="w-5 h-5" />
            <span>[SPACE] STOP PLAY — VAR CHECK!</span>
          </button>
        </div>
      )}

      {/* BOTTOM-LEFT: DISMISSIBLE COMMS SUBTITLE STRIP (1-LINE IN STANDARD, COMPACT 3-LINE IN PRO) */}
      {!stadiumVerdict && !isLiveWatchWatching && visibleComms.length > 0 && (
        <>
          {isCommsHidden ? (
            <button
              type="button"
              onClick={handleToggleComms}
              className="vor-glass pointer-events-auto absolute bottom-2.5 left-2.5 px-2.5 py-1 hover:bg-[#141c2b]/90 border hover:!border-cyan-400/50 rounded-sm font-mono text-[10px] font-bold text-slate-300 hover:text-cyan-200 flex items-center gap-1.5 transition-colors"
            >
              <MessageSquare className="w-3 h-3 text-[#00e5ff]" />
              <span>Show Comms</span>
            </button>
          ) : isPro ? (
            <div
              className={`vor-glass-strong pointer-events-auto absolute bottom-2.5 left-2.5 ${
                showGltCard && showRadar
                  ? 'w-[250px] lg:w-[330px] max-w-[34%] lg:max-w-[44%]'
                  : 'w-[330px] max-w-[44%]'
              } border rounded-sm p-2`}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-1 mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Radio className="w-3 h-3 text-[#00e5ff]" />
                  <span className="font-mono text-[9px] font-bold tracking-[0.14em] text-cyan-300 uppercase">
                    LIVE VOR // REF COMMS
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1">
                    <Mic className="w-3 h-3 text-emerald-400" />
                    <span className="font-mono text-[9px] text-emerald-400 font-semibold tracking-wider">
                      CH-1 OPEN
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleComms}
                    aria-label="Dismiss Comms Transcript"
                    title="Hide Comms Transcript"
                    className="text-slate-400 hover:text-white transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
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
          ) : (
            /* Standard Mode: Sleek single-line live subtitle strip */
            <div className="vor-glass pointer-events-auto absolute bottom-2.5 left-2.5 max-w-[min(520px,62%)] border rounded-sm px-2.5 py-1.5 flex items-center gap-2">
              <span
                className={`px-1.5 py-[1px] text-[9px] font-mono font-bold border rounded-[2px] shrink-0 ${getSpeakerBadge(
                  visibleComms[visibleComms.length - 1].speaker
                )}`}
              >
                {visibleComms[visibleComms.length - 1].speaker}
              </span>
              <span className="font-sans text-xs text-slate-100 truncate">
                {visibleComms[visibleComms.length - 1].text}
              </span>
              <button
                type="button"
                onClick={handleToggleComms}
                aria-label="Dismiss live comms subtitle"
                title="Dismiss subtitle"
                className="text-slate-400 hover:text-white shrink-0 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      )}

      {/* BOTTOM-RIGHT: OFFSIDE VERDICT PILL (PLAIN-ENGLISH IN STANDARD, FULL TELEMETRY IN PRO) */}
      {(hasBothLines ||
        calibration.defenderLineX !== null ||
        calibration.attackerLineX !== null) && (
        <div className="vor-glass-strong absolute bottom-2.5 right-2.5 px-3 py-1.5 border rounded-sm flex items-center gap-2 whitespace-nowrap">
          {isPro && calibration.defenderLineX !== null && (
            <span className="font-mono text-[11px] font-bold text-blue-400 tabular-nums">
              BLUE DEF: {calibration.defenderLineX.toFixed(2)}m
            </span>
          )}
          {isPro &&
            calibration.defenderLineX !== null &&
            calibration.attackerLineX !== null && (
              <span className="text-slate-600 font-mono text-xs">|</span>
            )}
          {isPro && calibration.attackerLineX !== null && (
            <span className="font-mono text-[11px] font-bold text-rose-400 tabular-nums">
              RED ATT: {calibration.attackerLineX.toFixed(2)}m
            </span>
          )}
          {hasBothLines && offsideDeltaCm !== null && (
            <>
              {isPro && <span className="text-slate-600 font-mono text-xs">|</span>}
              <span
                className={`px-2.5 py-0.5 rounded-sm border font-mono text-xs font-extrabold tracking-wide tabular-nums ${
                  isOffsideDelta
                    ? 'bg-rose-500/20 border-rose-500/70 text-rose-200'
                    : 'bg-emerald-500/20 border-emerald-500/70 text-emerald-200'
                }`}
              >
                {isOffsideDelta
                  ? `OFFSIDE (${offsideDeltaCm.toFixed(1)} cm)`
                  : `ONSIDE (+${offsideDeltaCm.toFixed(1)} cm)`}
              </span>
            </>
          )}
          {!hasBothLines && (
            <span className="font-mono text-[10px] font-bold text-slate-300">
              {calibration.defenderLineX === null
                ? isPro
                  ? 'PLACE BLUE DEF LINE'
                  : '1/2 · Draw Defender Line'
                : isPro
                  ? 'PLACE RED ATT LINE'
                  : '2/2 · Draw Attacker Line'}
            </span>
          )}
        </div>
      )}

      {/* LIVE STADIUM VERDICT LOWER-THIRD BAR */}
      {stadiumVerdict && (
        <div
          className={`vor-glass-strong absolute bottom-3 left-1/2 -translate-x-1/2 z-30 w-[min(640px,92%)] border-2 rounded-sm px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
            stadiumVerdict.status === 'OFR_REVIEW'
              ? '!border-[#ffb300]'
              : stadiumVerdict.isPositiveCall
                ? '!border-emerald-400'
                : '!border-[#ff2e4c]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={`w-9 h-9 rounded-sm border flex items-center justify-center shrink-0 ${
                stadiumVerdict.status === 'OFR_REVIEW'
                  ? 'bg-amber-500/20 border-amber-400 text-[#ffb300]'
                  : stadiumVerdict.isPositiveCall
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-400 text-[#ff2e4c]'
              }`}
            >
              {stadiumVerdict.isPositiveCall ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <ShieldAlert className="w-5 h-5" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-extrabold tracking-widest uppercase ${
                    stadiumVerdict.status === 'OFR_REVIEW'
                      ? 'bg-[#ffb300] text-slate-950'
                      : stadiumVerdict.isPositiveCall
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-[#ff2e4c] text-white'
                  }`}
                >
                  {stadiumVerdict.status.replace(/_/g, ' ')}
                </span>
                <span className="font-mono text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                  STADIUM BIG SCREEN ·{' '}
                  {stadiumVerdict.actionType.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="font-display text-lg font-extrabold tracking-wider uppercase text-white truncate mt-0.5">
                {stadiumVerdict.headline}
              </div>
            </div>
          </div>

          {onSkipVerdictPreview && (
            <button
              type="button"
              onClick={onSkipVerdictPreview}
              className="vor-key-sheen pointer-events-auto h-8 px-3 bg-gradient-to-r from-cyan-500 to-[#00e5ff] hover:from-cyan-400 hover:to-cyan-300 border border-cyan-200 text-slate-950 rounded-sm font-display text-sm font-extrabold tracking-wider uppercase flex items-center gap-1 shrink-0 shadow-[0_0_16px_rgba(0,229,255,0.3)] transition-all"
            >
              <span>OPEN KMI REPORT</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* 4x LIVE PIXEL MAGNIFIER LOUPE */}
      {showLoupe && hoverInfo && (
        <div
          className="vor-glass-strong absolute z-30 flex flex-col border-2 rounded-sm overflow-hidden"
          style={{
            left: `${loupeCoords.left}px`,
            top: `${loupeCoords.top}px`,
            borderColor: toolAccent.stroke,
          }}
        >
          <div className="flex items-center justify-between px-1.5 py-0.5 bg-[#0f1624]/92 border-b border-white/10">
            <div className="flex items-center gap-1">
              <Crosshair
                className="w-2.5 h-2.5"
                style={{ color: toolAccent.stroke }}
              />
              <span className="font-mono text-[9px] font-bold tracking-[0.1em] text-slate-200">
                4.0x OPTIC
              </span>
            </div>
            <span className="font-mono text-[9px] font-bold text-cyan-300 tabular-nums">
              X:{hoverInfo.worldPos[0].toFixed(2)}m
            </span>
          </div>

          <canvas
            ref={loupeCanvasRef}
            width={LOUPE_SIZE}
            height={LOUPE_SIZE}
            className="block w-[132px] h-[132px]"
          />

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
