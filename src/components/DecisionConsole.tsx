import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  Layers,
  Lock,
  Radio,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { DecisionConsoleProps } from '../types/ui';
import { OnFieldCall, VarActionType } from '../types/var';

function getActionBadge(
  actionType: VarActionType,
  isPro: boolean
): {
  label: string;
  classes: string;
} {
  switch (actionType) {
    case 'CONFIRM_ON_FIELD':
      return {
        label: isPro ? 'CONFIRM' : 'Confirm Call',
        classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45',
      };
    case 'FACTUAL_OVERTURN':
      return {
        label: isPro ? 'FACTUAL OVERTURN' : 'Factual Overturn (Direct)',
        classes: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/45',
      };
    case 'RECOMMEND_OFR':
      return {
        label: isPro ? 'RECOMMEND OFR' : 'Send Ref to Monitor (OFR)',
        classes: 'bg-amber-500/15 text-amber-300 border-amber-500/45',
      };
  }
}

function getFlagBadgeClasses(flagStatus: OnFieldCall['flagStatus']): string {
  switch (flagStatus) {
    case 'FLAG UP (OFFSIDE)':
    case 'FLAG UP (OUT OF PLAY)':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/45';
    case 'FLAG DOWN':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/45';
    case 'NO FLAG':
      return 'bg-slate-700/40 text-slate-300 border-slate-600/60';
  }
}

export const DecisionConsole: React.FC<DecisionConsoleProps> = ({
  incident,
  selectedRulingId,
  telemetry,
  operatorMode,
  guidedSteps,
  disabledReason,
  onSelectRuling,
  onSubmitDecision,
}) => {
  const isPro = operatorMode === 'pro';
  const selectedRuling =
    incident.rulingOptions.find((r) => r.id === selectedRulingId) ?? null;

  const angleCount = telemetry.camerasVisited.length;
  const totalAngles = incident.cameras.length;
  const multiAngleReady = angleCount >= 2;
  const speedUsed = telemetry.usedSlowMo || telemetry.usedFrameStep;

  const guidedDoneCount = [
    guidedSteps.step1Scrubbed,
    guidedSteps.step2AngleChecked,
    guidedSteps.step3VerifiedTool,
    guidedSteps.step4RulingSelected,
  ].filter(Boolean).length;

  const hasDisabledReason = Boolean(disabledReason);
  const canSubmit = Boolean(selectedRuling) && !hasDisabledReason;

  return (
    <section className="w-full flex-1 min-h-0 bg-[#0d121c] border border-[#1f2b3e] rounded-sm p-2 flex flex-col gap-1.5 select-none">
      {/* Top Box: ON-FIELD DECISION Summary Card */}
      <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm px-2 py-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <span className="font-mono text-[9px] font-bold tracking-widest text-amber-300 uppercase flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            ON-FIELD DECISION
          </span>
          <span
            className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold flex items-center gap-1 ${getFlagBadgeClasses(
              incident.onFieldCall.flagStatus
            )}`}
          >
            <Flag className="w-2.5 h-2.5" />
            {incident.onFieldCall.flagStatus}
          </span>
        </div>

        <div className="font-display text-base font-bold tracking-wide uppercase text-white leading-tight">
          {incident.onFieldCall.decision}
        </div>
        <p className="font-sans text-[11px] text-slate-300 leading-snug mt-0.5">
          {incident.onFieldCall.detail}
        </p>

        {incident.appPhases && incident.appPhases.length > 0 && (
          <div className="mt-1.5 pt-1 border-t border-violet-500/30 flex items-start gap-1.5">
            <Layers className="w-3.5 h-3.5 text-violet-300 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-mono text-[9px] font-bold tracking-wider text-violet-200 uppercase">
                {isPro
                  ? `APP 2-PHASE CHECK REQUIRED (${incident.appPhases.length} STAGES)`
                  : '2-PHASE BUILDUP CHECK REQUIRED'}
              </div>
              <div className="font-sans text-[10px] text-slate-300 leading-snug">
                {incident.appPhases.map((p) => `P${p.phase}: ${p.label}`).join(' → ')}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Middle: Selectable Official Ruling Options */}
      <div className="flex items-center justify-between shrink-0">
        <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-slate-400">
          {isPro ? 'SELECT VAR RULING PROTOCOL' : 'CHOOSE FINAL VAR CALL'}
        </span>
        {isPro ? (
          <span className="font-mono text-[9px] text-slate-500">
            {incident.rulingOptions.length} OPTIONS
          </span>
        ) : (
          <span
            className={`px-1.5 py-[1px] rounded-[2px] border font-mono text-[9px] font-bold ${
              guidedDoneCount >= 4
                ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                : 'bg-[#06080d] border-[#1f2b3e] text-slate-400'
            }`}
          >
            {guidedDoneCount}/4 STEPS READY
          </span>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label={isPro ? 'Official VAR ruling options' : 'Choose final VAR call'}
        className="flex-1 min-h-0 overflow-y-auto pr-0.5 flex flex-col gap-1"
      >
        {incident.rulingOptions.map((option) => {
          const isSelected = option.id === selectedRulingId;
          const badge = getActionBadge(option.actionType, isPro);

          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectRuling(option.id)}
              className={`w-full text-left px-2 py-1.5 rounded-sm border transition-all flex items-start gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                isSelected
                  ? 'bg-cyan-500/15 border-[#00e5ff] shadow-[0_0_12px_rgba(0,229,255,0.18)]'
                  : 'bg-[#06080d] border-[#1f2b3e] hover:bg-[#141c2b] hover:border-slate-500'
              }`}
            >
              {/* Radio Indicator */}
              <div
                className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                  isSelected
                    ? 'border-[#00e5ff] bg-[#00e5ff]/20'
                    : 'border-slate-600 bg-transparent'
                }`}
              >
                {isSelected && (
                  <div className="w-2 h-2 rounded-full bg-[#00e5ff]" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                  <span
                    className={`px-1.5 py-[1px] border rounded-[2px] font-mono text-[9px] font-bold tracking-wider ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                  <span className="font-mono text-[9px] text-slate-400">
                    {option.lawReference}
                  </span>
                </div>

                <div className="font-display text-sm font-bold tracking-wide uppercase text-slate-100 leading-snug">
                  {option.label}
                </div>
                <div className="font-sans text-[11px] text-slate-400 leading-snug mt-0.5">
                  {option.sublabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom: Disabled Reason Banner + Pro Telemetry Checklist + Transmit CTA */}
      <div className="pt-1.5 border-t border-[#1f2b3e] flex flex-col gap-1.5 shrink-0">
        {disabledReason && (
          <div
            role="status"
            className="px-2.5 py-1.5 bg-rose-500/15 border border-rose-400/60 rounded-sm flex items-start gap-2"
          >
            <Lock className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5" />
            <span className="font-mono text-[10px] font-bold text-rose-100 leading-snug">
              {disabledReason}
            </span>
          </div>
        )}

        {isPro && (
          <div className="bg-[#06080d] border border-[#1f2b3e] rounded-sm px-2 py-1 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 font-mono text-[9px] font-bold uppercase text-slate-400">
              <ShieldCheck className="w-3 h-3 text-[#00e5ff]" />
              <span>TELEMETRY</span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span
                className={`px-1.5 py-0.5 rounded-[2px] border font-mono text-[9px] font-bold flex items-center gap-1 ${
                  multiAngleReady
                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                    : 'bg-[#141c2b] border-[#1f2b3e] text-slate-400'
                }`}
              >
                {multiAngleReady && <CheckCircle2 className="w-2.5 h-2.5" />}
                ANGLES {angleCount}/{totalAngles}
              </span>

              <span
                className={`px-1.5 py-0.5 rounded-[2px] border font-mono text-[9px] font-bold ${
                  telemetry.usedRealTime
                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300'
                    : 'bg-[#141c2b] border-[#1f2b3e] text-slate-500'
                }`}
              >
                1.0x
              </span>

              <span
                className={`px-1.5 py-0.5 rounded-[2px] border font-mono text-[9px] font-bold ${
                  speedUsed
                    ? 'bg-cyan-500/15 border-cyan-500/45 text-cyan-300'
                    : 'bg-[#141c2b] border-[#1f2b3e] text-slate-500'
                }`}
              >
                SLO-MO
              </span>

              <span
                className={`px-1.5 py-0.5 rounded-[2px] border font-mono text-[9px] font-bold ${
                  telemetry.usedZoom
                    ? 'bg-cyan-500/15 border-cyan-500/45 text-cyan-300'
                    : 'bg-[#141c2b] border-[#1f2b3e] text-slate-500'
                }`}
              >
                ZOOM
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => {
            if (canSubmit && selectedRuling) {
              onSubmitDecision(selectedRuling);
            }
          }}
          className={`w-full py-2 px-3 rounded-sm border font-display text-base font-extrabold tracking-widest uppercase flex items-center justify-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${
            canSubmit
              ? 'bg-gradient-to-r from-cyan-500 to-[#00e5ff] hover:from-cyan-400 hover:to-cyan-300 border-cyan-200 text-slate-950 shadow-[0_0_20px_rgba(0,229,255,0.35)] cursor-pointer'
              : 'bg-[#141c2b] border-[#1f2b3e] text-slate-500 cursor-not-allowed'
          }`}
        >
          {hasDisabledReason ? (
            <>
              <Lock className="w-4 h-4 text-rose-400/70" />
              <span>STOP PLAY TO SUBMIT VERDICT</span>
            </>
          ) : selectedRuling ? (
            <>
              <Send className="w-4 h-4" />
              <span>
                {isPro ? 'TRANSMIT OFFICIAL VAR VERDICT' : 'SUBMIT VAR DECISION'}
              </span>
            </>
          ) : (
            <>
              <Radio className="w-4 h-4 opacity-50" />
              <span>
                {isPro ? 'SELECT RULING TO TRANSMIT' : 'SELECT A CALL ABOVE'}
              </span>
            </>
          )}
        </button>
      </div>
    </section>
  );
};

export default DecisionConsole;
