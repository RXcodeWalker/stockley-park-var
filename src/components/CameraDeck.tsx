import React from 'react';
import {
  Camera,
  Grid2x2,
  RotateCcw,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CameraDeckProps } from '../types/ui';

export const CameraDeck: React.FC<CameraDeckProps> = ({
  incident,
  activeCameraId,
  viewMode,
  quadCameraIds,
  camerasVisited,
  zoomState,
  onSelectCamera,
  onToggleViewMode,
  onResetZoom,
  onStepZoom,
}) => {
  const visitedCount = camerasVisited.length;
  const totalCameras = incident.cameras.length;

  return (
    <div className="w-full bg-[#0d121c] border border-[#1f2b3e] rounded-sm px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 select-none">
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
            const quadSlotIdx = quadCameraIds.indexOf(cam.id);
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
                    : isInQuad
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
                <span className="hidden xl:inline font-mono text-[9px] text-slate-400 uppercase truncate max-w-[78px]">
                  {cam.shortLabel}
                </span>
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

      {/* Right: SINGLE / QUAD 4-UP Toggle + Optical Zoom Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {/* View Mode Toggle */}
        <button
          type="button"
          onClick={() =>
            onToggleViewMode(viewMode === 'single' ? 'quad' : 'single')
          }
          title="Toggle Single Feed / Quad 4-Up Matrix [Q]"
          className={`h-7 px-2.5 rounded-sm border font-mono text-[10px] font-bold tracking-wider flex items-center gap-1.5 transition-colors ${
            viewMode === 'quad'
              ? 'bg-[#00e5ff]/20 border-[#00e5ff] text-cyan-200 shadow-[0_0_10px_rgba(0,229,255,0.22)]'
              : 'bg-[#141c2b] border-[#1f2b3e] text-slate-200 hover:border-cyan-500/60 hover:text-cyan-300'
          }`}
        >
          {viewMode === 'quad' ? (
            <Grid2x2 className="w-3.5 h-3.5 text-[#00e5ff]" />
          ) : (
            <Square className="w-3.5 h-3.5 text-slate-300" />
          )}
          <span>{viewMode === 'quad' ? 'QUAD 4-UP' : 'SINGLE'}</span>
          <span className="px-1 py-[1px] bg-[#06080d] border border-[#1f2b3e] text-[9px] text-slate-400 rounded-[1px]">
            [Q]
          </span>
        </button>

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
  );
};

export default CameraDeck;
