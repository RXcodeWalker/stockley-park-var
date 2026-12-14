import { generateProceduralIncident } from '../engine/incidentGenerator';
import { AcademyDrillDefinition, AcademyDrillId, VarIncident } from '../types/var';

export const ACADEMY_DRILLS: AcademyDrillDefinition[] = [
  {
    id: 'parallax_trap',
    title: 'Parallax Trap Drill',
    subtitle: 'Perpendicular Cam 2 Rail vs. Wide TV Illusion',
    description:
      'Three rapid 60-second offside calibrations designed to punish Wide TV angle distortion. Lock the exact kick-point frame and judge body-part planes perpendicular to touchline.',
    category: 'offside',
    durationSec: 60,
    roundCount: 3,
    keySkillHint:
      'Ignore Wide TV diagonal parallax—switch straight to perpendicular Cam 2 Offside Rail (or Cam 6 Spider), mark the kick frame, and align 3D lines or SAOT.',
    recommendedRuleFocus: 'IFAB Law 11 · Factual Offside',
  },
  {
    id: 'force_audit',
    title: '1.0x vs 0.1x Force Audit',
    subtitle: 'Real-Time Closing Speed vs. Slow-Mo Distortion',
    description:
      'Three rapid disciplinary tackle evaluations. A 0.1x freeze-frame makes every challenge look severe—audit real-time velocity at 1.0x before inspecting stud height and knee bend.',
    category: 'red_card',
    durationSec: 60,
    roundCount: 3,
    keySkillHint:
      'Watch 1.0x real-time speed before slow-mo to judge true closing intensity on Cam 4 Low Reverse & Cam 5 Touchline; Serious Foul Play requires OFR, never Factual Overturn.',
    recommendedRuleFocus: 'IFAB Law 12 · Serious Foul Play vs Reckless',
  },
  {
    id: 'box_boundary',
    title: '18-Yard Box Boundary',
    subtitle: 'Initial Contact Location vs. Forward Momentum',
    description:
      'Three rapid penalty-area boundary checks where momentum carries an attacker inside the box after an ankle clip near X=36.00m. Pinpoint first contact against the 18-yard line.',
    category: 'penalty',
    durationSec: 60,
    roundCount: 3,
    keySkillHint:
      'Separate initial contact from where the attacker lands: engage the 18-yard laser on Cam 7 Boundary Rail & Cam 6 Spider at the first-contact frame.',
    recommendedRuleFocus: 'IFAB Law 1 & 12 · Factual Boundary Location',
  },
  {
    id: 'handball_silhouette',
    title: 'Handball Silhouette',
    subtitle: 'Natural Tucked Profile vs. Unnatural Raised Barrier',
    description:
      'Three rapid box handball audits contrasting close-range blasts hitting rib-pinned sleeves against outstretched arms making the body silhouette unnaturally bigger.',
    category: 'handball',
    durationSec: 60,
    roundCount: 3,
    keySkillHint:
      'Inspect natural tucked silhouette vs. unnatural raised barrier on Cam 2 Side Profile & Cam 6 Spider alongside 1.0x reaction proximity; subjective handball penalties require OFR.',
    recommendedRuleFocus: 'IFAB Law 12.1 · Handball Silhouette',
  },
];

const DRILL_SEED_SALT: Record<AcademyDrillId, number> = {
  parallax_trap: 0x243f6a88,
  force_audit: 0x85a308d3,
  box_boundary: 0x13198a2e,
  handball_silhouette: 0x03707344,
};

function deriveAcademySeed(
  drillId: AcademyDrillId,
  roundIndex: number,
  sessionNonce: number
): number {
  let h = DRILL_SEED_SALT[drillId] >>> 0;
  const roundPart = (Math.floor(roundIndex) + 1) >>> 0;
  const noncePart = Math.floor(sessionNonce) >>> 0;

  h = Math.imul(h ^ roundPart, 0x9e3779b1) >>> 0;
  h = Math.imul(h ^ noncePart, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;

  return h >>> 0 || 1;
}

export function getIncidentForAcademyDrill(
  drillId: AcademyDrillId,
  roundIndex: number,
  sessionNonce: number
): VarIncident {
  const drill = ACADEMY_DRILLS.find((d) => d.id === drillId) ?? ACADEMY_DRILLS[0];
  const safeRound = Math.max(0, Math.floor(roundIndex));
  const seed = deriveAcademySeed(drill.id, safeRound, sessionNonce);
  const generated = generateProceduralIncident(drill.category, seed);
  const cleanTitle = generated.title.replace(/^BLITZ\s*·\s*/i, '');

  return {
    ...generated,
    id: `academy-${drill.id}-r${safeRound + 1}-${seed}`,
    title: `ACADEMY R${safeRound + 1} · ${cleanTitle}`,
    competition: `VAR Academy · ${drill.title}`,
  };
}
