import { TimelineEvent, VarIncident } from '../types/var';
import { evaluateBallState } from './poseInterpolator';

/**
 * Derives sorted TimelineEvent markers (audio cues + 3D turf/impact FX) for any incident.
 * Uses explicit `incident.timelineEvents` when provided, or synthesizes accurate events
 * from groundTruth frames, actor pose presets, and ball trajectory for curated incidents 1-10.
 */
export function deriveTimelineEvents(incident: VarIncident): TimelineEvent[] {
  if (incident.timelineEvents && incident.timelineEvents.length > 0) {
    return [...incident.timelineEvents].sort((a, b) => a.frame - b.frame);
  }

  const fps = incident.fps || 50;
  const totalFrames = Math.max(1, Math.round(incident.durationSec * fps));
  const events: TimelineEvent[] = [];

  const clampFrame = (frame: number): number =>
    Math.max(0, Math.min(totalFrames, Math.round(frame)));

  const pushEvent = (next: TimelineEvent): void => {
    const frame = clampFrame(next.frame);
    const existingIdx = events.findIndex(
      (ev) => ev.type === next.type && Math.abs(ev.frame - frame) <= 4
    );
    if (existingIdx >= 0) {
      const prev = events[existingIdx];
      if ((next.intensity ?? 0) > (prev.intensity ?? 0)) {
        events[existingIdx] = { ...next, frame };
      }
      return;
    }
    events.push({ ...next, frame });
  };

  // 1. APP Phase annotations if present
  if (incident.appPhases && incident.appPhases.length > 0) {
    for (const phaseInfo of incident.appPhases) {
      pushEvent({
        frame: phaseInfo.frame,
        type: phaseInfo.phase === 1 ? 'phase_1' : 'phase_2',
        label: phaseInfo.label,
        pos: phaseInfo.focusCenter,
        intensity: 0.75,
        sound: 'chime',
        fx: 'shock_ring',
      });
    }
  }

  // 2. Ground-truth kick & contact frames
  const truth = incident.groundTruth;
  if (truth.kickFrame !== undefined) {
    const ballAtKick = evaluateBallState(incident.ballKeyframes, truth.kickFrame / fps);
    pushEvent({
      frame: truth.kickFrame,
      type: 'kick',
      label: 'Kick-Point Release',
      pos: ballAtKick.pos,
      intensity: 0.9,
      sound: 'kick',
      fx: incident.weather === 'drizzle' ? 'water_spray' : 'turf_divot',
    });
  }

  if (truth.contactFrame !== undefined) {
    const cf = truth.contactFrame;
    const ballAtContact = evaluateBallState(incident.ballKeyframes, cf / fps);
    const focusPos = truth.spatialTruth?.focusPoint ?? incident.focusCenter;

    switch (incident.category) {
      case 'handball':
        pushEvent({
          frame: cf,
          type: 'handball',
          label: 'Ball-to-Arm Silhouette Contact',
          pos: ballAtContact.pos,
          intensity: 0.95,
          sound: 'gasp',
          fx: 'shock_ring',
        });
        break;

      case 'red_card':
        pushEvent({
          frame: cf,
          type: 'impact',
          label: 'Challenge Point of Contact',
          pos: focusPos,
          intensity: 1.0,
          sound: 'slide',
          fx: 'shock_ring',
        });
        break;

      case 'goal_line':
        pushEvent({
          frame: cf,
          type: 'impact',
          label:
            incident.lineOverlayType === 'byline'
              ? 'Byline Overhang Cut-Back'
              : 'Goal-Line Margin Frame',
          pos: ballAtContact.pos,
          intensity: 0.95,
          sound: incident.lineOverlayType === 'byline' ? 'kick' : 'chime',
          fx: 'chalk_dust',
        });
        break;

      case 'penalty': {
        const isSimulation =
          incident.id.includes('phantom') ||
          truth.summaryTitle.toLowerCase().includes('simulation');
        pushEvent({
          frame: cf,
          type: isSimulation ? 'impact' : 'tackle',
          label: isSimulation ? 'Glove-to-Boot Separation Apex' : 'Challenge Point of Contact',
          pos: focusPos,
          intensity: 0.95,
          sound: isSimulation ? 'gasp' : 'slide',
          fx: isSimulation
            ? 'shock_ring'
            : incident.weather === 'drizzle'
              ? 'water_spray'
              : 'turf_divot',
        });
        break;
      }

      case 'offside':
        pushEvent({
          frame: cf,
          type: 'impact',
          label: 'Offside Sightline Check',
          pos: focusPos,
          intensity: 0.85,
          sound: 'chime',
          fx: 'shock_ring',
        });
        break;

      case 'dogso': {
        const isHoldOrShove =
          truth.summaryTitle.toLowerCase().includes('upgrade') ||
          truth.technicalExplanation.toLowerCase().includes('pull') ||
          truth.technicalExplanation.toLowerCase().includes('shove');
        pushEvent({
          frame: cf,
          type: isHoldOrShove ? 'impact' : 'tackle',
          label: isHoldOrShove
            ? 'DOGSO Upper-Body Hold / Shove'
            : 'DOGSO Breakaway Challenge Point',
          pos: focusPos,
          intensity: 0.98,
          sound: 'slide',
          fx: 'shock_ring',
        });
        break;
      }

      case 'penalty_procedure': {
        const isSameAsKick =
          truth.kickFrame !== undefined && Math.abs(cf - truth.kickFrame) <= 2;
        pushEvent({
          frame: cf,
          type: truth.kickFrame === undefined ? 'kick' : 'impact',
          label: isSameAsKick
            ? 'Law 14 Kick-Point Line & Encroachment Check'
            : 'Penalty Procedure Infringement Point',
          pos: focusPos,
          intensity: 0.95,
          sound: isSameAsKick ? 'whistle' : 'chime',
          fx: 'chalk_dust',
        });
        break;
      }

      default: {
        const _exhaustive: never = incident.category;
        void _exhaustive;
        break;
      }
    }
  }

  // 3. Scan actor keyframes for strikes, tackles, handballs, and whistles
  for (const actor of incident.actors) {
    for (const kf of actor.keyframes) {
      const frame = clampFrame(kf.t * fps);
      if (kf.preset === 'kickStrike') {
        pushEvent({
          frame,
          type: 'kick',
          label: `${actor.name} Strike`,
          pos: kf.pos,
          intensity: 0.82,
          sound: 'kick',
          fx: incident.weather === 'drizzle' ? 'water_spray' : 'turf_divot',
        });
      } else if (
        (kf.preset === 'slideTackle' || kf.preset === 'lungeTackle') &&
        (incident.category === 'red_card' ||
          incident.category === 'penalty' ||
          incident.category === 'goal_line' ||
          incident.category === 'dogso') &&
        (truth.contactFrame === undefined || Math.abs(frame - truth.contactFrame) > 4)
      ) {
        pushEvent({
          frame,
          type: 'tackle',
          label: `${actor.name} Lunge`,
          pos: kf.pos,
          intensity: 0.78,
          sound: 'slide',
          fx: incident.weather === 'drizzle' ? 'water_spray' : 'turf_divot',
        });
      } else if (
        kf.preset === 'armOut' &&
        actor.isKeySubject &&
        actor.role === 'defender' &&
        incident.category === 'handball' &&
        truth.contactFrame === undefined
      ) {
        pushEvent({
          frame,
          type: 'handball',
          label: `${actor.name} Arm Extension`,
          pos: [kf.pos[0], kf.pos[1] + 1.3, kf.pos[2]],
          intensity: 0.8,
          sound: 'gasp',
          fx: 'shock_ring',
        });
      } else if (kf.preset === 'refWhistle') {
        pushEvent({
          frame,
          type: 'whistle',
          label: 'Referee Whistle',
          pos: kf.pos,
          intensity: 0.72,
          sound: 'whistle',
        });
      }
    }
  }

  // 4. Scan ball trajectory for crossbar bounce and goal-line crossing
  if (incident.ballKeyframes.length > 0) {
    let bestCrossbarFrame = -1;
    let bestCrossbarScore = Infinity;
    let goalCrossFrame = -1;
    let goalCrossPos: [number, number, number] | null = null;
    let netBackFrame = -1;

    let prevBall = evaluateBallState(incident.ballKeyframes, 0);
    for (let f = 1; f <= totalFrames; f++) {
      const currBall = evaluateBallState(incident.ballKeyframes, f / fps);
      const [bx, by, bz] = currBall.pos;

      // Crossbar zone check: right goal x ≈ 52.4..52.6, height ≈ 2.2..2.65, inside posts
      if (bx >= 52.35 && bx <= 52.7 && by >= 2.2 && by <= 2.65 && Math.abs(bz) <= 3.72) {
        const dist = Math.abs(bx - 52.5) + Math.abs(by - 2.44);
        if (dist < bestCrossbarScore) {
          bestCrossbarScore = dist;
          bestCrossbarFrame = f;
        }
      }

      // Goal-line crossing check inside goal posts (|z| < 3.66, y < 2.44)
      if (
        goalCrossFrame < 0 &&
        prevBall.pos[0] <= 52.6 &&
        bx > 52.6 &&
        Math.abs(bz) < 3.66 &&
        by < 2.44
      ) {
        goalCrossFrame = f;
        goalCrossPos = [bx, by, bz];
      }

      // Ball enters back of goal netting (x >= 53.0) inside goal posts
      if (netBackFrame < 0 && bx >= 53.0 && Math.abs(bz) < 3.66 && by < 2.44) {
        netBackFrame = f;
      }

      prevBall = currBall;
    }

    if (bestCrossbarFrame >= 0) {
      const cbBall = evaluateBallState(incident.ballKeyframes, bestCrossbarFrame / fps);
      pushEvent({
        frame: bestCrossbarFrame,
        type: 'crossbar',
        label: 'Crossbar Strike',
        pos: cbBall.pos,
        intensity: 1.0,
        sound: 'clang',
        fx: 'shock_ring',
      });
    }

    if (goalCrossFrame >= 0 && goalCrossPos) {
      const enteredNetBack = goalCrossPos[0] >= 53.0 || netBackFrame >= 0;
      pushEvent({
        frame: goalCrossFrame,
        type: 'goal',
        label: 'Ball Crosses Goal Line',
        pos: goalCrossPos,
        intensity: 0.95,
        sound: enteredNetBack ? 'net' : 'whistle',
        fx: 'shock_ring',
      });
    }
  }

  if (events.length === 0) {
    pushEvent({
      frame: incident.defaultFrame,
      type: 'impact',
      label: 'Primary Review Point',
      pos: incident.focusCenter,
      intensity: 0.8,
      sound: 'chime',
      fx: 'shock_ring',
    });
  }

  return events.sort((a, b) => a.frame - b.frame);
}
