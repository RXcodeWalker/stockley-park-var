import React, { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  Camera,
  Check,
  ChevronDown,
  Columns2,
  Compass,
  Focus,
  Grid2x2,
  Maximize2,
  Minimize2,
  Orbit,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CameraDeckProps } from '../types/ui';
import { CameraId } from '../types/var';

export const CameraDeck: React.FC<CameraDeckProps> = ({
  incident,
  activeCameraId,
  viewMode,
  dualCameraIds,
  quadCameraIds,
  camerasVisited,
  zoomState,
  showRadar,
  broadcastOverlay,
  cinemaMode,
  operatorMode,
  freeOrbit,
  onSelectCamera,
  onToggleViewMode,
  onSetDualSlot,
  onSetQuadSlot,
  onToggleRadar,
  onToggleBroadcastOverlay,
  onToggleFocusPeaking,
  onToggleCinemaMode,
  onToggleFreeOrbit,
  onJumpToRecommendedAngle,
  onResetZoom,
  onStepZoom,
}) => {
  const isPro = operatorMode === 'pro';
  const visitedCount = camerasVisited.length;
  const totalCameras = incident.cameras.length;

  const [displayPopoverOpen, setDisplayPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!displayPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setDisplayPopoverOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDisplayPopoverOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [displayPopoverOpen]);

  useEffect(() => {
    setDisplayPopoverOpen(false);
  }, [operatorMode]);

  const handleJumpRecommended = () => {
    if (onJumpToRecommendedAngle) {
      onJumpToRecommendedAngle();
    } else {
      const rec =
        incident.cameras.find((c) => c.recommended) ??
        incident.cameras[1] ??
        incident.cameras[0];
      if (rec) onSelectCamera(rec.id);
    }
    setDisplayPopoverOpen(false);
  };

  return (
    <div className="vor-chassis w-full border rounded-sm px-2.5 py-1.5 flex flex-col gap-1.5 select-none">
      {/* Row 1: Camera Switcher + 360 Orbit + View Modes / Display Popover + Optical Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Camera Matrix + Inspected Counter */}
        <div className="flex items-center gap-2 min-w-[min(100%,460px)] flex-1">
          <div className="flex items-center gap-1.5 pr-2 border-r border-white/10 shrink-0">
            <Camera className="w-3.5 h-3.5 text-[#00e5ff]" />
            <div className="flex flex-col leading-none">
              <span className="font-mono text-[9px] text-slate-400 tracking-[0.12em] uppercase">
                {isPro ? 'ANGLE INSPECTED' : 'ANGLES'}
              </span>
              <span className="font-mono text-[11px] font-bold text-emerald-400 tabular-nums mt-0.5">
                {visitedCount}/{totalCameras}
              </span>
            </div>
          </div>

          {/* 7 Camera Switcher Pills */}
          <div className="flex items-center gap-1 flex-wrap min-w-0">
            {incident.cameras.map((cam) => {
              const isActive = cam.id === activeCameraId;
              const isVisited = camerasVisited.includes(cam.id);
              const dualSlotIdx = dualCameraIds.indexOf(cam.id);
              const quadSlotIdx = quadCameraIds.indexOf(cam.id);
              const isInDual = viewMode === 'dual' && dualSlotIdx !== -1;
              const isInQuad = viewMode === 'quad' && quadSlotIdx !== -1;

              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSelectCamera(cam.id)}
                  title={`${cam.code}: ${cam.name} (${cam.lensType})${
                    cam.recommended ? ' · Recommended decisive angle' : ''
                  }`}
                  className={`vor-key-sheen relative px-2 py-1 rounded-sm border transition-all flex items-center gap-1.5 shrink-0 ${
                    isActive
                      ? 'bg-cyan-500/20 border-[#00e5ff]/85 text-white shadow-[0_0_12px_rgba(0,229,255,0.24)]'
                      : cam.recommended
                        ? 'bg-[#121b2b] border-amber-400/50 text-slate-100 hover:bg-[#172236] hover:border-amber-300'
                        : isInDual || isInQuad
                          ? 'bg-[#141d2e] border-cyan-500/40 text-slate-200 hover:border-cyan-400'
                          : 'bg-[#070b13] border-white/10 text-slate-300 hover:bg-[#141c2b] hover:border-slate-500/60'
                  }`}
                >
                  {/* Green Visited Dot / Live Red Tally */}
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isActive
                        ? 'bg-[#ff2e4c] shadow-[0_0_6px_#ff2e4c]'
                        : isVisited
                          ? 'bg-[#10b981]'
                          : 'bg-slate-600'
                    }`}
                  />
                  {isPro && (
                    <span className="font-mono text-[10px] font-bold tracking-[0.08em] tabular-nums">
                      {cam.code}
                    </span>
                  )}
                  <span
                    className={`font-mono text-[10px] font-semibold truncate max-w-[90px] ${
                      isPro ? 'hidden 2xl:inline text-[9px] text-slate-300 uppercase' : ''
                    }`}
                  >
                    {cam.shortLabel}
                  </span>
                  {cam.recommended && (
                    <span className="px-1 py-0 bg-amber-400/20 border border-amber-400/60 text-amber-300 font-mono text-[8px] font-extrabold rounded-[2px] tracking-wider shrink-0">
                      REC
                    </span>
                  )}
                  {isInDual && (
                    <span className="px-1 py-0 bg-cyan-500/20 text-cyan-300 font-mono text-[8px] font-bold rounded-[1px] tabular-nums">
                      D{dualSlotIdx + 1}
                    </span>
                  )}
                  {isInQuad && (
                    <span className="px-1 py-0 bg-cyan-500/20 text-cyan-300 font-mono text-[8px] font-bold rounded-[1px] tabular-nums">
                      Q{quadSlotIdx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: 360 Orbit + (Standard: Display & Views Popover | Pro: Full Controls) + Zoom */}
        <div className="flex flex-wrap items-center gap-1.5 max-w-full">
          {/* 360° Free-Orbit Toggle */}
          <button
            type="button"
            onClick={onToggleFreeOrbit}
            aria-pressed={freeOrbit}
            title="Toggle 360° Free-Orbit Camera [O] — drag anywhere to inspect from any angle"
            className={`vor-key-sheen h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
              freeOrbit
                ? 'bg-cyan-500/25 border-[#00e5ff]/85 text-cyan-100 shadow-[0_0_10px_rgba(0,229,255,0.25)]'
                : 'bg-[#121a29] border-white/12 text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200'
            }`}
          >
            <Orbit className="w-3.5 h-3.5 text-[#00e5ff]" />
            <span>360° Orbit</span>
            <span className="text-[8px] opacity-75">[O]</span>
          </button>

          {!isPro ? (
            /* STANDARD MODE: Single clean "Display & Views" popover button */
            <div ref={popoverRef} className="relative">
              <button
                type="button"
                onClick={() => setDisplayPopoverOpen((prev) => !prev)}
                aria-expanded={displayPopoverOpen}
                aria-haspopup="menu"
                className={`vor-key-sheen h-7 px-2.5 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1.5 transition-colors ${
                  displayPopoverOpen ||
                  viewMode !== 'single' ||
                  showRadar ||
                  broadcastOverlay.enabled ||
                  broadcastOverlay.focusPeaking ||
                  cinemaMode
                    ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-200'
                    : 'bg-[#121a29] border-white/12 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3 text-[#00e5ff]" />
                <span>Display &amp; Views</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${
                    displayPopoverOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {displayPopoverOpen && (
                <div
                  role="menu"
                  aria-label="Display and View Settings"
                  className="vor-glass-strong absolute bottom-full mb-1.5 right-0 z-40 w-64 border rounded-sm p-2.5 flex flex-col gap-2.5"
                >
                  {/* Recommended Angle Quick Jump */}
                  <button
                    type="button"
                    onClick={handleJumpRecommended}
                    className="w-full px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/55 text-amber-200 rounded-sm font-mono text-[10px] font-bold flex items-center justify-between transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#ffb300]" />
                      <span>Jump to Recommended Angle</span>
                    </span>
                  </button>

                  {/* View Mode Layout */}
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                      Monitor Layout
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'single', label: 'Single', icon: Square },
                          { id: 'dual', label: 'Dual [D]', icon: Columns2 },
                          { id: 'quad', label: 'Quad [Q]', icon: Grid2x2 },
                        ] as const
                      ).map((item) => {
                        const Icon = item.icon;
                        const active = viewMode === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onToggleViewMode(item.id)}
                            className={`px-1.5 py-1.5 rounded-sm border font-mono text-[9px] font-bold flex flex-col items-center gap-0.5 transition-colors ${
                              active
                                ? 'bg-cyan-500/20 border-[#00e5ff] text-cyan-100'
                                : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Overlay Toggles */}
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                      Broadcast Overlays
                    </span>
                    {[
                      {
                        label: '2D Pitch Radar [M]',
                        active: showRadar,
                        icon: Compass,
                        onClick: onToggleRadar,
                      },
                      {
                        label: 'Broadcast Lens FX',
                        active: broadcastOverlay.enabled,
                        icon: Aperture,
                        onClick: onToggleBroadcastOverlay,
                      },
                      {
                        label: 'Focus Peaking Reticle',
                        active: broadcastOverlay.focusPeaking,
                        icon: Focus,
                        onClick: onToggleFocusPeaking,
                      },
                      {
                        label: 'Cinema Mode [F]',
                        active: cinemaMode,
                        icon: cinemaMode ? Minimize2 : Maximize2,
                        onClick: () => {
                          onToggleCinemaMode();
                          setDisplayPopoverOpen(false);
                        },
                      },
                    ].map((row) => {
                      const Icon = row.icon;
                      return (
                        <button
                          key={row.label}
                          type="button"
                          onClick={row.onClick}
                          className={`w-full px-2 py-1.5 rounded-sm border font-mono text-[10px] font-semibold flex items-center justify-between transition-colors ${
                            row.active
                              ? 'bg-cyan-500/15 border-cyan-400/55 text-cyan-100'
                              : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Icon className="w-3.5 h-3.5 text-[#00e5ff]" />
                            <span>{row.label}</span>
                          </span>
                          {row.active && (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* PRO VOR MODE: Full View Matrix & Overlay Toolbar */
            <>
              <div
                className="vor-well flex items-center border rounded-sm p-0.5 gap-0.5"
                role="group"
                aria-label="Viewport Matrix Mode"
              >
                <button
                  type="button"
                  onClick={() => onToggleViewMode('single')}
                  title="Single Full-Frame Feed"
                  className={`h-6 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-[0.08em] flex items-center gap-1 transition-colors ${
                    viewMode === 'single'
                      ? 'vor-key-sheen bg-cyan-500/25 border border-[#00e5ff]/85 text-cyan-100'
                      : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141c2b]'
                  }`}
                >
                  <Square className="w-3 h-3" />
                  <span>SINGLE</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleViewMode('dual')}
                  title="Dual 2-Up Sync View [D]"
                  className={`h-6 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-[0.08em] flex items-center gap-1 transition-colors ${
                    viewMode === 'dual'
                      ? 'vor-key-sheen bg-cyan-500/25 border border-[#00e5ff]/85 text-cyan-100 shadow-[0_0_8px_rgba(0,229,255,0.2)]'
                      : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141c2b]'
                  }`}
                >
                  <Columns2 className="w-3 h-3" />
                  <span>DUAL</span>
                  <span className="text-[8px] opacity-75">[D]</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleViewMode('quad')}
                  title="Quad 4-Up Matrix View [Q]"
                  className={`h-6 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-[0.08em] flex items-center gap-1 transition-colors ${
                    viewMode === 'quad'
                      ? 'vor-key-sheen bg-cyan-500/25 border border-[#00e5ff]/85 text-cyan-100 shadow-[0_0_8px_rgba(0,229,255,0.2)]'
                      : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141c2b]'
                  }`}
                >
                  <Grid2x2 className="w-3 h-3" />
                  <span>QUAD</span>
                  <span className="text-[8px] opacity-75">[Q]</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleRadar}
                  aria-pressed={showRadar}
                  title="Toggle 2D Tactical Pitch Radar [M]"
                  className={`vor-key-sheen h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                    showRadar
                      ? 'bg-cyan-500/20 border-[#00e5ff]/85 text-cyan-200 shadow-[0_0_10px_rgba(0,229,255,0.2)]'
                      : 'bg-[#121a29] border-white/12 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300'
                  }`}
                >
                  <Compass className="w-3 h-3" />
                  <span>RADAR</span>
                  <span className="hidden sm:inline text-[8px] opacity-75">[M]</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleBroadcastOverlay}
                  aria-pressed={broadcastOverlay.enabled}
                  title="Toggle Broadcast Optical Lens Authenticity Overlay"
                  className={`vor-key-sheen h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                    broadcastOverlay.enabled
                      ? 'bg-cyan-500/20 border-[#00e5ff]/85 text-cyan-200'
                      : 'bg-[#121a29] border-white/12 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300'
                  }`}
                >
                  <Aperture className="w-3 h-3" />
                  <span>LENS FX</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleFocusPeaking}
                  aria-pressed={broadcastOverlay.focusPeaking}
                  title="Toggle Focus-Peaking Assist Reticle"
                  className={`vor-key-sheen h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                    broadcastOverlay.focusPeaking
                      ? 'bg-amber-500/20 border-[#ffb300]/85 text-amber-200 shadow-[0_0_10px_rgba(255,179,0,0.2)]'
                      : 'bg-[#121a29] border-white/12 text-slate-300 hover:border-amber-500/50 hover:text-amber-300'
                  }`}
                >
                  <Focus className="w-3 h-3" />
                  <span>PEAK</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleCinemaMode}
                  aria-pressed={cinemaMode}
                  title="Toggle Cinema Focus Mode [F]"
                  className={`vor-key-sheen h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                    cinemaMode
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#121a29] border-white/12 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300'
                  }`}
                >
                  {cinemaMode ? (
                    <Minimize2 className="w-3 h-3" />
                  ) : (
                    <Maximize2 className="w-3 h-3" />
                  )}
                  <span className="hidden md:inline">CINEMA</span>
                  <span className="hidden sm:inline text-[8px] opacity-75">[F]</span>
                </button>
              </div>
            </>
          )}

          {/* Optical Zoom Controls */}
          <div className="vor-well flex items-center border rounded-sm overflow-hidden">
            <button
              type="button"
              onClick={() => onStepZoom(-0.5)}
              disabled={zoomState.zoom <= 1.01}
              aria-label="Zoom out"
              title="Optical Zoom Out (-)"
              className="h-7 w-7 flex items-center justify-center text-slate-300 hover:bg-[#141c2b] hover:text-cyan-300 disabled:opacity-35 disabled:pointer-events-none border-r border-white/10 transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onResetZoom}
              title="Reset Optical Zoom to 1.0x"
              className={`h-7 px-2 flex items-center gap-1 font-mono text-[10px] font-bold tabular-nums transition-colors ${
                zoomState.zoom > 1.05
                  ? 'bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
                  : 'text-slate-300 hover:bg-[#141c2b]'
              }`}
            >
              <RotateCcw className="w-2.5 h-2.5 opacity-75" />
              <span>{zoomState.zoom.toFixed(1)}x</span>
            </button>

            <button
              type="button"
              onClick={() => onStepZoom(0.5)}
              disabled={zoomState.zoom >= 5.95}
              aria-label="Zoom in"
              title="Optical Zoom In (+)"
              className="h-7 w-7 flex items-center justify-center text-slate-300 hover:bg-[#141c2b] hover:text-cyan-300 disabled:opacity-35 disabled:pointer-events-none border-l border-white/10 transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Customizable Dual/Quad Slot Assignment Strip (Pro VOR Mode) */}
      {isPro && (viewMode === 'dual' || viewMode === 'quad') && (
        <div className="pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold tracking-[0.12em] text-cyan-300 uppercase shrink-0">
            <SlidersHorizontal className="w-3 h-3" />
            <span>
              {viewMode === 'dual' ? 'DUAL 2-UP SLOTS:' : 'QUAD 4-UP SLOTS:'}
            </span>
          </div>

          {viewMode === 'dual' ? (
            <div className="flex flex-wrap items-center gap-2">
              {dualCameraIds.map((camId, idx) => {
                const slotIdx = idx as 0 | 1;
                const isFocused = camId === activeCameraId;
                return (
                  <label
                    key={`dual-slot-${idx}`}
                    className={`vor-well flex items-center gap-1.5 px-2 py-0.5 rounded-sm border ${
                      isFocused ? 'border-[#00e5ff]/85' : ''
                    }`}
                  >
                    <span className="font-mono text-[9px] font-extrabold text-cyan-300 tabular-nums">
                      D{idx + 1}
                    </span>
                    <select
                      value={camId}
                      aria-label={`Assign camera for Dual slot D${idx + 1}`}
                      onChange={(e) =>
                        onSetDualSlot(slotIdx, e.target.value as CameraId)
                      }
                      className="bg-transparent font-mono text-[10px] font-semibold text-slate-100 focus:outline-none cursor-pointer pr-1"
                    >
                      {incident.cameras.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          className="bg-[#0d121c] text-slate-100"
                        >
                          {c.code} · {c.shortLabel}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {quadCameraIds.map((camId, idx) => {
                const slotIdx = idx as 0 | 1 | 2 | 3;
                const isFocused = camId === activeCameraId;
                return (
                  <label
                    key={`quad-slot-${idx}`}
                    className={`vor-well flex items-center gap-1 px-1.5 py-0.5 rounded-sm border ${
                      isFocused ? 'border-[#00e5ff]/85' : ''
                    }`}
                  >
                    <span className="font-mono text-[9px] font-extrabold text-cyan-300 tabular-nums">
                      Q{idx + 1}
                    </span>
                    <select
                      value={camId}
                      aria-label={`Assign camera for Quad slot Q${idx + 1}`}
                      onChange={(e) =>
                        onSetQuadSlot(slotIdx, e.target.value as CameraId)
                      }
                      className="bg-transparent font-mono text-[10px] font-semibold text-slate-100 focus:outline-none cursor-pointer pr-1"
                    >
                      {incident.cameras.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          className="bg-[#0d121c] text-slate-100"
                        >
                          {c.code} · {c.shortLabel}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CameraDeck;
