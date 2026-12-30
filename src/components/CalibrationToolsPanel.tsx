import React from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Flag,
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
  operatorMode,
  guidedSteps,
  onSelectTool,
  onMarkKickFrame,
  onNudgeOffsideLine,
  onToggleSaot,
  onToggleLineLaser,
  onToggleGltReplay,
  onClearCalibration,
  onJumpToKeyFrame,
  onJumpToRecommendedAngle,
}) => {
  const isPro = operatorMode === 'pro';
  const { toolsEnabled } = incident;
  const offsideAvailable = toolsEnabled.offsideLines;
  const kickAvailable = toolsEnabled.offsideLines || toolsEnabled.saotSkeleton;
  const laserAvailable =
    toolsEnabled.boxLineLaser ||
    toolsEnabled.goalBylineLaser ||
    toolsEnabled.offsideLines;
  const saotAvailable = toolsEnabled.saotSkeleton;
  const contactAvailable = toolsEnabled.contactMarker;
  const gltAvailable = Boolean(
    incident.groundTruth.gltTruth || toolsEnabled.gltReplay
  );

  const hasDefLine = calibration.defenderLineX !== null;
  const hasAttLine = calibration.attackerLineX !== null;
  const deltaCm =
    calibration.defenderLineX !== null && calibration.attackerLineX !== null
      ? Math.round((calibration.defenderLineX - calibration.attackerLineX) * 1000) /
        10
      : null;

  const laserLabel = isPro
    ? incident.lineOverlayType === '18_yard'
      ? '18-YD BOX LASER'
      : incident.lineOverlayType === 'goal_line' ||
          incident.lineOverlayType === 'byline'
        ? 'GOAL / BYLINE LASER'
        : '3D LINE LASER'
    : incident.lineOverlayType === '18_yard'
      ? '18-Yard Box Laser'
      : incident.lineOverlayType === 'goal_line' ||
          incident.lineOverlayType === 'byline'
        ? 'Goal-Line Laser'
        : '3D Pitch Laser';

  // Guided 4-Step Workflow items for Standard Mode
  const guidedItems = [
    { id: 1, label: '1. Key Moment', done: guidedSteps.step1Scrubbed },
    { id: 2, label: '2. Best Angle', done: guidedSteps.step2AngleChecked },
    { id: 3, label: '3. Verify Line / Contact', done: guidedSteps.step3VerifiedTool },
    { id: 4, label: '4. Transmit Call', done: guidedSteps.step4RulingSelected },
  ];
  const firstPendingStepId =
    guidedItems.find((s) => !s.done)?.id ?? null;

  // Build concise live calibration status string (Pro VOR mode)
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
  } else if (gltAvailable && calibration.gltReplayActive) {
    statusReadout = `HAWK-EYE GLT 3D: ACTIVE @ FRAME ${currentFrame}`;
    statusTone = 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10';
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
    <section className="w-full bg-[#0d121c] border border-[#1f2b3e] rounded-sm p-2 flex flex-col gap-1.5 select-none">
      {/* Header Row */}
      <div className="flex items-center justify-between border-b border-[#1f2b3e] pb-1">
        <div className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-[#00e5ff]" />
          <h2 className="font-display text-sm font-bold tracking-wider uppercase text-slate-100">
            {isPro ? 'HAWK-EYE & CALIBRATION DECK' : 'GUIDED REVIEW & TOOLS'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClearCalibration}
          title="Reset all calibrated lines, pass mark, and contact pins"
          className="px-2 py-0.5 bg-[#06080d] hover:bg-rose-500/15 border border-[#1f2b3e] hover:border-rose-500/50 text-slate-300 hover:text-rose-300 rounded-sm font-mono text-[10px] font-bold flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
        >
          <Trash2 className="w-3 h-3" />
          <span>{isPro ? 'CLEAR LINES' : 'Reset'}</span>
        </button>
      </div>

      {/* Standard Mode: 4-Step Guided Workflow Rail + One-Click Assist */}
      {!isPro && (
        <div className="bg-[#06080d] border border-cyan-500/30 rounded-sm p-1.5 flex flex-col gap-1.5">
          <div className="grid grid-cols-2 gap-1">
            {guidedItems.map((step) => {
              const isNext = !step.done && step.id === firstPendingStepId;
              return (
                <div
                  key={step.id}
                  className={`px-2 py-1 rounded-sm border flex items-center gap-1.5 transition-colors ${
                    step.done
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                      : isNext
                        ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                        : 'bg-[#0d121c] border-[#1f2b3e] text-slate-400'
                  }`}
                >
                  {step.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <span
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center font-mono text-[8px] font-bold shrink-0 ${
                        isNext
                          ? 'border-[#00e5ff] text-[#00e5ff]'
                          : 'border-slate-600 text-slate-500'
                      }`}
                    >
                      {step.id}
                    </span>
                  )}
                  <span className="font-mono text-[10px] font-bold truncate">
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={onJumpToKeyFrame}
              className="px-2 py-1 bg-[#141c2b] hover:bg-amber-500/15 border border-amber-500/45 text-amber-200 rounded-sm font-mono text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <Flag className="w-3 h-3 text-[#ffb300] shrink-0" />
              <span className="truncate">Jump to Key Frame</span>
            </button>
            <button
              type="button"
              onClick={onJumpToRecommendedAngle}
              className="px-2 py-1 bg-[#141c2b] hover:bg-cyan-500/15 border border-cyan-500/45 text-cyan-200 rounded-sm font-mono text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
            >
              <Compass className="w-3 h-3 text-[#00e5ff] shrink-0" />
              <span className="truncate">Best Angle</span>
            </button>
          </div>
        </div>
      )}

      {/* Primary Tool Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        {/* 1. INSPECT / PAN */}
        <button
          type="button"
          onClick={() => onSelectTool('inspect')}
          className={`px-2 py-1 rounded-sm border text-left transition-all flex items-center justify-between gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
            activeTool === 'inspect'
              ? 'bg-cyan-500/20 border-[#00e5ff] text-white shadow-[0_0_10px_rgba(0,229,255,0.2)]'
              : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-slate-500'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <Move className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
            <span className="font-mono text-[10px] font-bold truncate">
              {isPro ? 'INSPECT / PAN' : 'Inspect / Pan'}
            </span>
          </span>
          {isPro && (
            <span className="font-mono text-[9px] text-slate-400 shrink-0">[1]</span>
          )}
        </button>

        {/* K. MARK KICK / PASS FRAME */}
        <button
          type="button"
          onClick={onMarkKickFrame}
          disabled={!kickAvailable}
          title={
            kickAvailable
              ? 'Lock current frame as Pass Frame [K]'
              : 'Pass frame marker not required for this incident'
          }
          className={`px-2 py-1 rounded-sm border text-left transition-all flex items-center justify-between gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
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
              {isPro
                ? calibration.kickFrame !== null
                  ? `KICK: F${calibration.kickFrame}`
                  : 'MARK KICK FRAME'
                : calibration.kickFrame !== null
                  ? `Pass Frame (F${calibration.kickFrame})`
                  : 'Mark Pass Frame'}
            </span>
          </span>
          {isPro && (
            <span className="font-mono text-[9px] text-slate-400 shrink-0">[K]</span>
          )}
        </button>

        {/* 2. BLUE LINE (DEFENDER) */}
        <button
          type="button"
          onClick={() => onSelectTool('offside_defender')}
          disabled={!offsideAvailable}
          className={`px-2 py-1 rounded-sm border text-left transition-all flex items-center justify-between gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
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
              {isPro ? 'BLUE LINE (DEF)' : 'Draw Offside (1/2 Def)'}
            </span>
          </span>
          {isPro && (
            <span className="font-mono text-[9px] text-slate-400 shrink-0">[2]</span>
          )}
        </button>

        {/* 3. RED LINE (ATTACKER) */}
        <button
          type="button"
          onClick={() => onSelectTool('offside_attacker')}
          disabled={!offsideAvailable}
          className={`px-2 py-1 rounded-sm border text-left transition-all flex items-center justify-between gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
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
              {isPro ? 'RED LINE (ATT)' : 'Draw Offside (2/2 Att)'}
            </span>
          </span>
          {isPro && (
            <span className="font-mono text-[9px] text-slate-400 shrink-0">[3]</span>
          )}
        </button>

        {/* 4. PIN CONTACT MARKER */}
        <button
          type="button"
          onClick={() => onSelectTool('pin_contact')}
          disabled={!contactAvailable}
          className={`px-2 py-1 rounded-sm border text-left transition-all flex items-center justify-between gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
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
              {isPro ? 'PIN CONTACT' : 'Pin Contact Point'}
              {calibration.pinnedContacts.length > 0
                ? ` (${calibration.pinnedContacts.length})`
                : ''}
            </span>
          </span>
          {isPro && (
            <span className="font-mono text-[9px] text-slate-400 shrink-0">[4]</span>
          )}
        </button>

        {/* 3D LINE LASER TOGGLE */}
        <button
          type="button"
          onClick={onToggleLineLaser}
          disabled={!laserAvailable}
          className={`px-2 py-1 rounded-sm border text-left transition-all flex items-center justify-between gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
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
          className={`w-full px-2.5 py-1 rounded-sm border flex items-center justify-between transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
            calibration.saotEnabled
              ? 'bg-cyan-500/20 border-[#00e5ff] text-cyan-100 shadow-[0_0_12px_rgba(0,229,255,0.2)]'
              : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-cyan-500/50'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#00e5ff]" />
            <span className="font-mono text-[10px] font-bold tracking-wider">
              {isPro
                ? 'SAOT 3D SKELETON LIMB PROJECTION'
                : '3D Offside Skeleton'}
            </span>
          </span>
          <span
            className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-bold ${
              calibration.saotEnabled
                ? 'bg-[#00e5ff] text-slate-950'
                : 'bg-[#141c2b] text-slate-400'
            }`}
          >
            {calibration.saotEnabled ? 'ACTIVE' : isPro ? 'ENGAGE' : 'SHOW'}
          </span>
        </button>
      )}

      {/* Hawk-Eye GLT 3D Virtual Replay Toggle (when goal-line incident has GLT) */}
      {gltAvailable && (
        <button
          type="button"
          onClick={() => onToggleGltReplay?.()}
          disabled={!onToggleGltReplay}
          className={`w-full px-2.5 py-1 rounded-sm border flex items-center justify-between transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
            !onToggleGltReplay
              ? 'bg-[#06080d]/60 border-[#1f2b3e]/60 text-slate-600 cursor-not-allowed'
              : calibration.gltReplayActive
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.22)]'
                : 'bg-[#06080d] border-[#1f2b3e] text-slate-300 hover:bg-[#141c2b] hover:border-emerald-500/50'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <ScanLine className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-mono text-[10px] font-bold tracking-wider">
              {isPro ? 'HAWK-EYE GLT 3D VIRTUAL REPLAY' : 'Hawk-Eye GLT 3D'}
            </span>
          </span>
          <span
            className={`px-1.5 py-[1px] rounded-[2px] font-mono text-[9px] font-bold ${
              calibration.gltReplayActive
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-[#141c2b] text-slate-400'
            }`}
          >
            {calibration.gltReplayActive ? 'ACTIVE' : isPro ? 'ENGAGE' : 'VIEW'}
          </span>
        </button>
      )}

      {/* Standard Mode: Compact Verdict Pill (replaces dense 1cm micro-nudge & raw telemetry) */}
      {!isPro && deltaCm !== null && offsideAvailable && (
        <div
          className={`px-2.5 py-1 rounded-sm border font-mono text-[11px] font-extrabold flex items-center justify-between ${
            deltaCm < 0
              ? 'bg-rose-500/15 border-rose-500/50 text-rose-200'
              : 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
          }`}
        >
          <span>LINE MARGIN VERDICT</span>
          <span className="tabular-nums">
            {deltaCm > 0 ? `+${deltaCm.toFixed(1)}` : deltaCm.toFixed(1)} cm ·{' '}
            {deltaCm < 0 ? 'OFFSIDE' : 'ONSIDE'}
          </span>
        </div>
      )}

      {/* Pro Mode Only: Fine 1cm Micro-Nudge Controls + Raw Calibration Readout */}
      {isPro && (hasDefLine || hasAttLine) && offsideAvailable && (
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

      {isPro && (
        <div
          className={`px-2 py-1 border rounded-sm font-mono text-[10px] font-bold tracking-wide flex items-center gap-1.5 truncate ${statusTone}`}
        >
          <Activity className="w-3 h-3 shrink-0" />
          <span className="truncate tabular-nums">{statusReadout}</span>
        </div>
      )}
    </section>
  );
};

export default CalibrationToolsPanel;
