import React from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Move,
  ScanLine,
  Sliders,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import { CalibrationToolsPanelProps } from '../types/ui';

export const CalibrationToolsPanel: React.FC<CalibrationToolsPanelProps> = ({
  incident,
  currentFrame,
  activeTool,
  calibration,
  onSelectTool,
  onMarkKickFrame,
  onNudgeOffsideLine,
  onToggleSaot,
  onToggleLineLaser,
  onClearCalibration,
}) => {
  const { toolsEnabled } = incident;
  const offsideAvailable = toolsEnabled.offsideLines;
  const kickAvailable = toolsEnabled.offsideLines || toolsEnabled.saotSkeleton;
  const laserAvailable =
    toolsEnabled.boxLineLaser ||
    toolsEnabled.goalBylineLaser ||
    toolsEnabled.offsideLines;
  const saotAvailable = toolsEnabled.saotSkeleton;
  const contactAvailable = toolsEnabled.contactMarker;

  const hasDefLine = calibration.defenderLineX !== null;
  const hasAttLine = calibration.attackerLineX !== null;
  const deltaCm =
    calibration.defenderLineX !== null && calibration.attackerLineX !== null
      ? Math.round((calibration.defenderLineX - calibration.attackerLineX) * 1000) /
        10
      : null;

  const laserLabel =
    incident.lineOverlayType === '18_yard'
      ? '18-YD BOX LASER'
      : incident.lineOverlayType === 'goal_line' ||
          incident.lineOverlayType === 'byline'
        ? 'GOAL / BYLINE LASER'
        : '3D LINE LASER';

  // Build concise live calibration status string
  let statusReadout = `FRAME ${currentFrame} | READY`;
  let statusTone = 'text-slate-300 border-[#1f2b3e] bg-[#06080d]';

  if (offsideAvailable) {
    const kickPart =
      calibration.kickFrame !== null
        ? `KICK FRAME: ${calibration.kickFrame}`
        : 'KICK FRAME: UNSET';
    if (deltaCm !== null) {
      const sideText = deltaCm < 0 ? 'OFFSIDE' : 'ONSIDE';
      const signed = deltaCm > 0 ? `+${deltaCm.toFixed(1)}` : deltaCm.toFixed(1);
      statusReadout = `${kickPart} | DELTA: ${signed} cm ${sideText}`;
      statusTone =
        deltaCm < 0
          ? 'text-rose-300 border-rose-500/40 bg-rose-500/10'
          : 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10';
    } else {
      statusReadout = `${kickPart} | PLACE ${!hasDefLine ? 'BLUE DEF' : 'RED ATT'} LINE`;
      statusTone = 'text-cyan-300 border-cyan-500/30 bg-cyan-500/5';
    }
  } else if (calibration.pinnedContacts.length > 0) {
    const latest =
      calibration.pinnedContacts[calibration.pinnedContacts.length - 1];
    statusReadout = `CONTACT PINS: ${calibration.pinnedContacts.length} | LATEST: F${latest.frame}`;
    statusTone = 'text-amber-300 border-amber-500/40 bg-amber-500/10';
  } else if (calibration.lineLaserEnabled) {
    statusReadout = `${laserLabel}: ENGAGED @ FRAME ${currentFrame}`;
    statusTone = 'text-cyan-300 border-cyan-500/40 bg-cyan-500/10';
  }

  return (
    <section className="w-full bg-[#0d121c] border border-[#1f2b3e] rounded-sm p-2.5 flex flex-col gap-2 select-none">
      {/* Header Row */}
      <div className="flex items-center justify-between border-b border-[#1f2b3e] pb-1.5">
        <div className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-[#00e5ff]" />
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-slate-100">
            HAWK-EYE & CALIBRATION DECK
          </h2>
        </div>

        <button
          type="button"
          onClick={onClearCalibration}
          title="Reset all calibrated lines, kick mark, and pins"
          className="px-2 py-0.5 bg-[#06080d] hover:bg-rose-500/15 border border-[#1f2b3e] hover:border-rose-500/50 text-slate-300 hover:text-rose-300 rounded-sm font-mono text-[10px] font-bold flex items-center gap-1 transition-colors"
        >
          <Trash2 className="w-3 h-3" />
          <span>CLEAR LINES</span>
        </button>
      </div>

      {/* Primary Tool Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        {/* 1. INSPECT / PAN */}
        <button
          type="button"
          onClick={() => onSelectTool('inspect')}
          className={`px-2 py-1.5 rounded-sm border text-left transition-all flex items-center justify-between gap-1 ${
            activeTool === 'inspect'
              ? 'bg-cyan-500/20 border-[#00e5ff] text-white shadow-[0_0_10px_rgba(0,229,255,0.2)]'
              : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-slate-500'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Move className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
            <span className="font-mono text-[10px] font-bold truncate">
              INSPECT / PAN
            </span>
          </span>
          <span className="font-mono text-[9px] text-slate-400 shrink-0">[1]</span>
        </button>

        {/* K. MARK KICK FRAME */}
        <button
          type="button"
          onClick={onMarkKickFrame}
          disabled={!kickAvailable}
          title={
            kickAvailable
              ? 'Lock current frame as Pass Kick Point [K]'
              : 'Kick Point marker not required for this incident'
          }
          className={`px-2 py-1.5 rounded-sm border text-left transition-all flex items-center justify-between gap-1 ${
            !kickAvailable
              ? 'bg-[#06080d]/60 border-[#1f2b3e]/60 text-slate-600 cursor-not-allowed'
              : calibration.kickFrame !== null
                ? 'bg-cyan-500/15 border-cyan-400/70 text-cyan-200 hover:bg-cyan-500/25'
                : 'bg-[#06080d] border-[#1f2b3e] text-slate-200 hover:bg-[#141c2b] hover:border-cyan-500/50'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Crosshair className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
            <span className="font-mono text-[10px] font-bold truncate">
              {calibration.kickFrame !== null
                ? `KICK: F${calibration.kickFrame}`
                : 'MARK KICK FRAME'}
            </span>
          </span>
          <span className="font-mono text-[9px] text-slate-400 shrink-0">[K]</span>
        </button>

        {/* 2. BLUE LINE (DEFENDER) */}
        <button
          type="button"
          onClick={() => onSelectTool('offside_defender')}
          disabled={!offsideAvailable}
          className={`px-2 py-1.5 rounded-sm border text-left transition-all flex items-center justify-between gap-1 ${
            !offsideAvailable
              ? 'bg-[#06080d]/60 border-[#1f2b3e]/60 text-slate-600 cursor-not-allowed'
              : activeTool === 'offside_defender'
                ? 'bg-blue-600/25 border-blue-400 text-white shadow-[0_0_10px_rgba(59,130,246,0.3)]'
                : hasDefLine
                  ? 'bg-blue-500/10 border-blue-500/50 text-blue-200 hover:bg-blue-500/20'
                  : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-blue-500/50'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
            <span className="font-mono text-[10px] font-bold truncate">
              BLUE LINE (DEF)
            </span>
          </span>
          <span className="font-mono text-[9px] text-slate-400 shrink-0">[2]</span>
        </button>

        {/* 3. RED LINE (ATTACKER) */}
        <button
          type="button"
          onClick={() => onSelectTool('offside_attacker')}
          disabled={!offsideAvailable}
          className={`px-2 py-1.5 rounded-sm border text-left transition-all flex items-center justify-between gap-1 ${
            !offsideAvailable
              ? 'bg-[#06080d]/60 border-[#1f2b3e]/60 text-slate-600 cursor-not-allowed'
              : activeTool === 'offside_attacker'
                ? 'bg-rose-600/25 border-rose-400 text-white shadow-[0_0_10px_rgba(255,46,76,0.3)]'
                : hasAttLine
                  ? 'bg-rose-500/10 border-rose-500/50 text-rose-200 hover:bg-rose-500/20'
                  : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-rose-500/50'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#ff2e4c] shrink-0" />
            <span className="font-mono text-[10px] font-bold truncate">
              RED LINE (ATT)
            </span>
          </span>
          <span className="font-mono text-[9px] text-slate-400 shrink-0">[3]</span>
        </button>

        {/* 4. PIN CONTACT MARKER */}
        <button
          type="button"
          onClick={() => onSelectTool('pin_contact')}
          disabled={!contactAvailable}
          className={`px-2 py-1.5 rounded-sm border text-left transition-all flex items-center justify-between gap-1 ${
            !contactAvailable
              ? 'bg-[#06080d]/60 border-[#1f2b3e]/60 text-slate-600 cursor-not-allowed'
              : activeTool === 'pin_contact'
                ? 'bg-amber-500/25 border-amber-400 text-white shadow-[0_0_10px_rgba(255,179,0,0.28)]'
                : calibration.pinnedContacts.length > 0
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-200 hover:bg-amber-500/20'
                  : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-amber-500/50'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Target className="w-3.5 h-3.5 text-[#ffb300] shrink-0" />
            <span className="font-mono text-[10px] font-bold truncate">
              PIN CONTACT
              {calibration.pinnedContacts.length > 0
                ? ` (${calibration.pinnedContacts.length})`
                : ''}
            </span>
          </span>
          <span className="font-mono text-[9px] text-slate-400 shrink-0">[4]</span>
        </button>

        {/* 3D LINE LASER TOGGLE */}
        <button
          type="button"
          onClick={onToggleLineLaser}
          disabled={!laserAvailable}
          className={`px-2 py-1.5 rounded-sm border text-left transition-all flex items-center justify-between gap-1 ${
            !laserAvailable
              ? 'bg-[#06080d]/60 border-[#1f2b3e]/60 text-slate-600 cursor-not-allowed'
              : calibration.lineLaserEnabled
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-[0_0_10px_rgba(16,185,129,0.22)]'
                : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-emerald-500/50'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <ScanLine className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-mono text-[10px] font-bold truncate">
              {laserLabel}
            </span>
          </span>
          <span className="font-mono text-[9px] font-bold shrink-0">
            {calibration.lineLaserEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* SAOT 3D Skeleton Toggle (when enabled for incident) */}
      {saotAvailable && (
        <button
          type="button"
          onClick={onToggleSaot}
          className={`w-full px-2.5 py-1.5 rounded-sm border flex items-center justify-between transition-all ${
            calibration.saotEnabled
              ? 'bg-cyan-500/20 border-[#00e5ff] text-cyan-100 shadow-[0_0_12px_rgba(0,229,255,0.2)]'
              : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-cyan-500/50'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#00e5ff]" />
            <span className="font-mono text-[10px] font-bold tracking-wider">
              SAOT 3D SKELETON LIMB PROJECTION
            </span>
          </span>
          <span
            className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-bold ${
              calibration.saotEnabled
                ? 'bg-[#00e5ff] text-slate-950'
                : 'bg-[#141c2b] text-slate-400'
            }`}
          >
            {calibration.saotEnabled ? 'ACTIVE' : 'ENGAGE'}
          </span>
        </button>
      )}

      {/* Fine 1cm Micro-Nudge Controls (once Blue/Red lines are placed) */}
      {(hasDefLine || hasAttLine) && offsideAvailable && (
        <div className="grid grid-cols-1 gap-1.5 pt-0.5">
          {hasDefLine && calibration.defenderLineX !== null && (
            <div className="flex items-center justify-between gap-1.5 px-2 py-1 bg-blue-500/10 border border-blue-500/35 rounded-sm">
              <span className="font-mono text-[10px] font-bold text-blue-300 tabular-nums">
                BLUE DEF: {calibration.defenderLineX.toFixed(2)}m
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onNudgeOffsideLine('defender', -1)}
                  className="px-1.5 py-0.5 bg-[#06080d] hover:bg-blue-500/25 border border-blue-500/40 text-blue-200 rounded-[2px] font-mono text-[9px] font-bold flex items-center transition-colors"
                >
                  <ChevronLeft className="w-2.5 h-2.5" />
                  <span>1cm</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNudgeOffsideLine('defender', 1)}
                  className="px-1.5 py-0.5 bg-[#06080d] hover:bg-blue-500/25 border border-blue-500/40 text-blue-200 rounded-[2px] font-mono text-[9px] font-bold flex items-center transition-colors"
                >
                  <span>+1cm</span>
                  <ChevronRight className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>
          )}

          {hasAttLine && calibration.attackerLineX !== null && (
            <div className="flex items-center justify-between gap-1.5 px-2 py-1 bg-rose-500/10 border border-rose-500/35 rounded-sm">
              <span className="font-mono text-[10px] font-bold text-rose-300 tabular-nums">
                RED ATT: {calibration.attackerLineX.toFixed(2)}m
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onNudgeOffsideLine('attacker', -1)}
                  className="px-1.5 py-0.5 bg-[#06080d] hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 rounded-[2px] font-mono text-[9px] font-bold flex items-center transition-colors"
                >
                  <ChevronLeft className="w-2.5 h-2.5" />
                  <span>1cm</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNudgeOffsideLine('attacker', 1)}
                  className="px-1.5 py-0.5 bg-[#06080d] hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 rounded-[2px] font-mono text-[9px] font-bold flex items-center transition-colors"
                >
                  <span>+1cm</span>
                  <ChevronRight className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Calibration Status Readout Strip */}
      <div
        className={`px-2 py-1 border rounded-sm font-mono text-[10px] font-bold tracking-wide flex items-center gap-1.5 truncate ${statusTone}`}
      >
        <Activity className="w-3 h-3 shrink-0" />
        <span className="truncate tabular-nums">{statusReadout}</span>
      </div>
    </section>
  );
};

export default CalibrationToolsPanel;
