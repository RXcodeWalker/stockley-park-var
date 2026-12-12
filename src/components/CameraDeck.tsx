import React from 'react';
import {
  Aperture,
  Camera,
  Columns2,
  Compass,
  Focus,
  Grid2x2,
  Maximize2,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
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
  onSelectCamera,
  onToggleViewMode,
  onSetDualSlot,
  onSetQuadSlot,
  onToggleRadar,
  onToggleBroadcastOverlay,
  onToggleFocusPeaking,
  onToggleCinemaMode,
  onResetZoom,
  onStepZoom,
}) => {
  const visitedCount = camerasVisited.length;
  const totalCameras = incident.cameras.length;

  return (
    <div className="w-full bg-[#0d121c] border border-[#1f2b3e] rounded-sm px-2.5 py-1.5 flex flex-col gap-1.5 select-none">
      {/* Row 1: Camera Switcher + View Modes + HUD Toggles + Optical Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Camera Matrix + Inspected Counter */}
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto">
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#1f2b3e] shrink-0">
            <Camera className="w-3.5 h-3.5 text-[#00e5ff]" />
            <div className="flex flex-col leading-none">
              <span className="font-mono text-[9px] text-slate-400 tracking-wider uppercase">
                ANGLE INSPECTED
              </span>
              <span className="font-mono text-[11px] font-bold text-emerald-400 tabular-nums mt-0.5">
                {visitedCount} / {totalCameras} ANGLES
              </span>
            </div>
          </div>

          {/* 7 Camera Switcher Keys */}
          <div className="flex items-center gap-1 flex-wrap">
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
                  title={`${cam.code}: ${cam.name} (${cam.lensType})`}
                  className={`relative px-2 py-1 rounded-sm border transition-all flex items-center gap-1.5 shrink-0 ${
                    isActive
                      ? 'bg-cyan-500/20 border-[#00e5ff] text-white shadow-[0_0_12px_rgba(0,229,255,0.28)]'
                      : isInDual || isInQuad
                        ? 'bg-[#141c2b] border-cyan-500/40 text-slate-200 hover:border-cyan-400'
                        : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-slate-500'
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
                  <span className="font-mono text-[10px] font-bold tracking-wider">
                    {cam.code}
                  </span>
                  <span className="hidden 2xl:inline font-mono text-[9px] text-slate-400 uppercase truncate max-w-[74px]">
                    {cam.shortLabel}
                  </span>
                  {isInDual && (
                    <span className="px-1 py-0 bg-cyan-500/20 text-cyan-300 font-mono text-[8px] font-bold rounded-[1px]">
                      D{dualSlotIdx + 1}
                    </span>
                  )}
                  {isInQuad && (
                    <span className="px-1 py-0 bg-cyan-500/20 text-cyan-300 font-mono text-[8px] font-bold rounded-[1px]">
                      Q{quadSlotIdx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Segmented View Switcher + Radar/Lens/Peak/Cinema + Zoom */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* Segmented View Mode Switcher: SINGLE | DUAL [D] | QUAD [Q] */}
          <div
            className="flex items-center bg-[#06080d] border border-[#1f2b3e] rounded-sm p-0.5 gap-0.5"
            role="group"
            aria-label="Viewport Matrix Mode"
          >
            <button
              type="button"
              onClick={() => onToggleViewMode('single')}
              title="Single Full-Frame Feed"
              className={`h-6 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-wider flex items-center gap-1 transition-colors ${
                viewMode === 'single'
                  ? 'bg-cyan-500/25 border border-[#00e5ff] text-cyan-100'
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
              className={`h-6 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-wider flex items-center gap-1 transition-colors ${
                viewMode === 'dual'
                  ? 'bg-cyan-500/25 border border-[#00e5ff] text-cyan-100 shadow-[0_0_8px_rgba(0,229,255,0.2)]'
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
              className={`h-6 px-2 rounded-[2px] font-mono text-[10px] font-bold tracking-wider flex items-center gap-1 transition-colors ${
                viewMode === 'quad'
                  ? 'bg-cyan-500/25 border border-[#00e5ff] text-cyan-100 shadow-[0_0_8px_rgba(0,229,255,0.2)]'
                  : 'border border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141c2b]'
              }`}
            >
              <Grid2x2 className="w-3 h-3" />
              <span>QUAD</span>
              <span className="text-[8px] opacity-75">[Q]</span>
            </button>
          </div>

          {/* Tactical Radar, Lens FX, Focus Peaking, Cinema Mode */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleRadar}
              aria-pressed={showRadar}
              title="Toggle 2D Tactical Pitch Radar [M]"
              className={`h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                showRadar
                  ? 'bg-cyan-500/20 border-[#00e5ff] text-cyan-200 shadow-[0_0_10px_rgba(0,229,255,0.2)]'
                  : 'bg-[#141c2b] border-[#1f2b3e] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300'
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
              className={`h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                broadcastOverlay.enabled
                  ? 'bg-cyan-500/20 border-[#00e5ff] text-cyan-200'
                  : 'bg-[#141c2b] border-[#1f2b3e] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300'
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
              className={`h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                broadcastOverlay.focusPeaking
                  ? 'bg-amber-500/20 border-[#ffb300] text-amber-200 shadow-[0_0_10px_rgba(255,179,0,0.2)]'
                  : 'bg-[#141c2b] border-[#1f2b3e] text-slate-300 hover:border-amber-500/50 hover:text-amber-300'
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
              className={`h-7 px-2 rounded-sm border font-mono text-[10px] font-bold flex items-center gap-1 transition-colors ${
                cinemaMode
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-[#141c2b] border-[#1f2b3e] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300'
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

          {/* Optical Zoom Controls */}
          <div className="flex items-center bg-[#06080d] border border-[#1f2b3e] rounded-sm overflow-hidden">
            <button
              type="button"
              onClick={() => onStepZoom(-0.5)}
              disabled={zoomState.zoom <= 1.01}
              aria-label="Zoom out"
              title="Optical Zoom Out (-)"
              className="h-7 w-7 flex items-center justify-center text-slate-300 hover:bg-[#141c2b] hover:text-cyan-300 disabled:opacity-35 disabled:pointer-events-none border-r border-[#1f2b3e] transition-colors"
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
              className="h-7 w-7 flex items-center justify-center text-slate-300 hover:bg-[#141c2b] hover:text-cyan-300 disabled:opacity-35 disabled:pointer-events-none border-l border-[#1f2b3e] transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Customizable Dual/Quad Slot Assignment Strip */}
      {(viewMode === 'dual' || viewMode === 'quad') && (
        <div className="pt-1.5 border-t border-[#1f2b3e] flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold tracking-wider text-cyan-300 uppercase shrink-0">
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
                    className={`flex items-center gap-1.5 px-2 py-0.5 rounded-sm border bg-[#06080d] ${
                      isFocused ? 'border-[#00e5ff]' : 'border-[#1f2b3e]'
                    }`}
                  >
                    <span className="font-mono text-[9px] font-extrabold text-cyan-300">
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
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-sm border bg-[#06080d] ${
                      isFocused ? 'border-[#00e5ff]' : 'border-[#1f2b3e]'
                    }`}
                  >
                    <span className="font-mono text-[9px] font-extrabold text-cyan-300">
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
