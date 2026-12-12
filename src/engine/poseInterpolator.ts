import {
  ActorConfig,
  BallKeyframe,
  JointAngles,
  PlayerKeyframe,
  PosePresetName,
} from '../types/var';

export const DEFAULT_JOINTS: JointAngles = {
  torsoPitch: 0.05,
  torsoRoll: 0,
  torsoYaw: 0,
  headPitch: 0,
  headYaw: 0,
  leftHipPitch: 0.08,
  leftHipRoll: 0.04,
  leftKneePitch: 0.14,
  leftAnklePitch: 0,
  rightHipPitch: -0.05,
  rightHipRoll: -0.04,
  rightKneePitch: 0.14,
  rightAnklePitch: 0,
  leftShoulderPitch: 0.08,
  leftShoulderRoll: 0.14,
  leftElbowPitch: -0.32,
  rightShoulderPitch: -0.08,
  rightShoulderRoll: -0.14,
  rightElbowPitch: -0.32,
};

function makePose(overrides: Partial<JointAngles>): JointAngles {
  return { ...DEFAULT_JOINTS, ...overrides };
}

export function getPresetJoints(preset: PosePresetName = 'idle', stridePhase = 0): JointAngles {
  const s = Math.sin(stridePhase);
  const c = Math.cos(stridePhase);

  switch (preset) {
    case 'idle':
      return makePose({
        torsoPitch: 0.06,
        leftHipPitch: 0.05,
        rightHipPitch: -0.04,
        leftKneePitch: 0.16,
        rightKneePitch: 0.16,
      });

    case 'jog':
      return makePose({
        torsoPitch: 0.14,
        torsoYaw: -s * 0.12,
        leftHipPitch: s * 0.55,
        leftKneePitch: Math.max(0.12, -c * 0.72 + 0.35),
        leftAnklePitch: s * 0.18,
        rightHipPitch: -s * 0.55,
        rightKneePitch: Math.max(0.12, c * 0.72 + 0.35),
        rightAnklePitch: -s * 0.18,
        leftShoulderPitch: -s * 0.55,
        leftShoulderRoll: 0.18,
        leftElbowPitch: -0.85,
        rightShoulderPitch: s * 0.55,
        rightShoulderRoll: -0.18,
        rightElbowPitch: -0.85,
      });

    case 'sprint':
      return makePose({
        torsoPitch: 0.28,
        torsoYaw: -s * 0.18,
        leftHipPitch: s * 0.92,
        leftKneePitch: Math.max(0.1, -c * 1.15 + 0.45),
        leftAnklePitch: s * 0.25,
        rightHipPitch: -s * 0.92,
        rightKneePitch: Math.max(0.1, c * 1.15 + 0.45),
        rightAnklePitch: -s * 0.25,
        leftShoulderPitch: -s * 0.9,
        leftShoulderRoll: 0.24,
        leftElbowPitch: -1.15,
        rightShoulderPitch: s * 0.9,
        rightShoulderRoll: -0.24,
        rightElbowPitch: -1.15,
      });

    case 'kickWindup':
      return makePose({
        torsoPitch: -0.05,
        torsoRoll: -0.18,
        torsoYaw: -0.35,
        leftHipPitch: 0.22,
        leftKneePitch: 0.28,
        rightHipPitch: -0.82,
        rightKneePitch: 1.35,
        rightAnklePitch: 0.35,
        leftShoulderPitch: 0.42,
        leftShoulderRoll: 0.52,
        leftElbowPitch: -0.55,
        rightShoulderPitch: -0.35,
        rightShoulderRoll: -0.42,
        rightElbowPitch: -0.65,
      });

    case 'kickStrike':
      return makePose({
        torsoPitch: 0.18,
        torsoRoll: -0.22,
        torsoYaw: 0.22,
        leftHipPitch: -0.12,
        leftKneePitch: 0.34,
        rightHipPitch: 0.72,
        rightKneePitch: 0.16,
        rightAnklePitch: 0.42,
        leftShoulderPitch: -0.35,
        leftShoulderRoll: 0.62,
        leftElbowPitch: -0.45,
        rightShoulderPitch: 0.28,
        rightShoulderRoll: -0.38,
        rightElbowPitch: -0.7,
      });

    case 'kickFollow':
      return makePose({
        torsoPitch: 0.12,
        torsoRoll: -0.12,
        torsoYaw: 0.45,
        leftHipPitch: -0.25,
        leftKneePitch: 0.25,
        rightHipPitch: 1.1,
        rightKneePitch: 0.18,
        rightAnklePitch: 0.35,
        leftShoulderPitch: -0.55,
        leftShoulderRoll: 0.48,
        rightShoulderPitch: 0.45,
        rightShoulderRoll: -0.35,
      });

    case 'slideTackle':
      return makePose({
        torsoPitch: -0.68,
        torsoRoll: 0.22,
        torsoYaw: 0.2,
        leftHipPitch: 0.62,
        leftHipRoll: 0.25,
        leftKneePitch: 1.55,
        rightHipPitch: 1.25,
        rightKneePitch: 0.12,
        rightAnklePitch: -0.28,
        leftShoulderPitch: -0.75,
        leftShoulderRoll: 0.65,
        leftElbowPitch: -0.25,
        rightShoulderPitch: 0.38,
        rightShoulderRoll: -0.55,
        rightElbowPitch: -0.45,
      });

    case 'lungeTackle':
      return makePose({
        torsoPitch: 0.44,
        torsoRoll: -0.12,
        leftHipPitch: -0.42,
        leftKneePitch: 0.48,
        rightHipPitch: 1.15,
        rightKneePitch: 0.08,
        rightAnklePitch: -0.38,
        leftShoulderPitch: -0.48,
        leftShoulderRoll: 0.58,
        rightShoulderPitch: 0.42,
        rightShoulderRoll: -0.45,
      });

    case 'stumble':
      return makePose({
        torsoPitch: 0.62,
        torsoRoll: 0.22,
        leftHipPitch: 0.65,
        leftKneePitch: 0.72,
        rightHipPitch: -0.35,
        rightKneePitch: 0.95,
        leftShoulderPitch: 0.95,
        leftShoulderRoll: 0.75,
        leftElbowPitch: -0.3,
        rightShoulderPitch: 0.85,
        rightShoulderRoll: -0.75,
        rightElbowPitch: -0.3,
      });

    case 'fall':
      return makePose({
        torsoPitch: 1.32,
        torsoRoll: 0.18,
        leftHipPitch: 0.38,
        leftKneePitch: 0.55,
        rightHipPitch: 0.18,
        rightKneePitch: 0.42,
        leftShoulderPitch: 1.15,
        leftShoulderRoll: 0.65,
        leftElbowPitch: -0.25,
        rightShoulderPitch: 1.05,
        rightShoulderRoll: -0.65,
        rightElbowPitch: -0.25,
      });

    case 'diveLeft':
      return makePose({
        torsoPitch: 0.15,
        torsoRoll: -1.32,
        leftHipPitch: 0.18,
        leftKneePitch: 0.35,
        rightHipPitch: 0.08,
        rightKneePitch: 0.24,
        leftShoulderPitch: 2.35,
        leftShoulderRoll: 0.32,
        leftElbowPitch: -0.1,
        rightShoulderPitch: 2.25,
        rightShoulderRoll: -0.18,
        rightElbowPitch: -0.12,
      });

    case 'diveRight':
      return makePose({
        torsoPitch: 0.15,
        torsoRoll: 1.32,
        leftHipPitch: 0.08,
        leftKneePitch: 0.24,
        rightHipPitch: 0.18,
        rightKneePitch: 0.35,
        leftShoulderPitch: 2.25,
        leftShoulderRoll: 0.18,
        leftElbowPitch: -0.12,
        rightShoulderPitch: 2.35,
        rightShoulderRoll: -0.32,
        rightElbowPitch: -0.1,
      });

    case 'headerJump':
      return makePose({
        torsoPitch: -0.22,
        headPitch: -0.25,
        leftHipPitch: 0.35,
        leftKneePitch: 0.85,
        rightHipPitch: 0.22,
        rightKneePitch: 0.72,
        leftShoulderPitch: 0.45,
        leftShoulderRoll: 0.95,
        leftElbowPitch: -0.65,
        rightShoulderPitch: 0.45,
        rightShoulderRoll: -0.95,
        rightElbowPitch: -0.65,
      });

    case 'shield':
      return makePose({
        torsoPitch: 0.24,
        torsoYaw: -0.35,
        leftHipPitch: 0.32,
        leftHipRoll: 0.18,
        leftKneePitch: 0.52,
        rightHipPitch: -0.18,
        rightHipRoll: -0.18,
        rightKneePitch: 0.45,
        leftShoulderPitch: 0.25,
        leftShoulderRoll: 0.62,
        leftElbowPitch: -0.75,
        rightShoulderPitch: 0.25,
        rightShoulderRoll: -0.58,
        rightElbowPitch: -0.75,
      });

    case 'armOut':
      return makePose({
        torsoPitch: 0.12,
        leftHipPitch: 0.22,
        leftKneePitch: 0.35,
        rightHipPitch: -0.1,
        rightKneePitch: 0.28,
        leftShoulderPitch: 0.45,
        leftShoulderRoll: 1.65,
        leftElbowPitch: -0.18,
        rightShoulderPitch: 0.2,
        rightShoulderRoll: -0.45,
        rightElbowPitch: -0.45,
      });

    case 'armTucked':
      return makePose({
        torsoPitch: 0.18,
        torsoRoll: 0.14,
        leftHipPitch: 0.24,
        leftKneePitch: 0.42,
        rightHipPitch: -0.05,
        rightKneePitch: 0.38,
        leftShoulderPitch: 0.08,
        leftShoulderRoll: 0.05,
        leftElbowPitch: -1.15,
        rightShoulderPitch: 0.08,
        rightShoulderRoll: -0.05,
        rightElbowPitch: -1.15,
      });

    case 'refRun':
      return makePose({
        torsoPitch: 0.12,
        leftHipPitch: s * 0.48,
        leftKneePitch: Math.max(0.1, -c * 0.65 + 0.3),
        rightHipPitch: -s * 0.48,
        rightKneePitch: Math.max(0.1, c * 0.65 + 0.3),
        leftShoulderPitch: -s * 0.42,
        leftElbowPitch: -0.95,
        rightShoulderPitch: s * 0.42,
        rightElbowPitch: -0.95,
      });

    case 'refWhistle':
      return makePose({
        torsoPitch: 0.05,
        rightShoulderPitch: 1.35,
        rightShoulderRoll: -0.25,
        rightElbowPitch: -1.85,
        leftShoulderPitch: 0.1,
        leftShoulderRoll: 0.18,
      });

    case 'refPointSpot':
      return makePose({
        torsoPitch: 0.1,
        rightShoulderPitch: 1.32,
        rightShoulderRoll: -0.12,
        rightElbowPitch: -0.08,
        leftShoulderPitch: -0.15,
        leftShoulderRoll: 0.25,
      });

    case 'refWavePlayOn':
      return makePose({
        torsoPitch: 0.1,
        leftShoulderPitch: 1.25,
        leftShoulderRoll: 0.45,
        leftElbowPitch: -0.1,
        rightShoulderPitch: 1.25,
        rightShoulderRoll: -0.45,
        rightElbowPitch: -0.1,
      });

    case 'refOfrSignal':
      return makePose({
        torsoPitch: 0.04,
        headPitch: -0.05,
        leftShoulderPitch: 1.48,
        leftShoulderRoll: 0.08,
        leftElbowPitch: -1.56,
        rightShoulderPitch: 1.48,
        rightShoulderRoll: -0.08,
        rightElbowPitch: -1.56,
      });

    case 'refYellowCard':
      return makePose({
        torsoPitch: -0.04,
        headPitch: -0.08,
        leftShoulderPitch: 0.06,
        leftShoulderRoll: 0.16,
        leftElbowPitch: -0.35,
        rightShoulderPitch: 2.86,
        rightShoulderRoll: -0.1,
        rightElbowPitch: -0.18,
      });

    case 'refRedCard':
      return makePose({
        torsoPitch: -0.07,
        torsoYaw: -0.08,
        headPitch: -0.1,
        leftShoulderPitch: -0.14,
        leftShoulderRoll: 0.22,
        leftElbowPitch: -0.42,
        rightShoulderPitch: 2.98,
        rightShoulderRoll: -0.08,
        rightElbowPitch: -0.1,
      });

    case 'celebrate':
      return makePose({
        torsoPitch: -0.1,
        leftShoulderPitch: 2.45,
        leftShoulderRoll: 0.55,
        leftElbowPitch: -0.25,
        rightShoulderPitch: 2.45,
        rightShoulderRoll: -0.55,
        rightElbowPitch: -0.25,
      });
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function resolveKeyframeJoints(kf: PlayerKeyframe, dynamicStridePhase: number): JointAngles {
  const base = getPresetJoints(kf.preset ?? 'idle', dynamicStridePhase);
  if (!kf.joints) return base;
  return { ...base, ...kf.joints };
}

export interface EvaluatedPose {
  pos: [number, number, number];
  yaw: number;
  hipsDrop: number;
  joints: JointAngles;
}

export function evaluateActorPose(actor: ActorConfig, timeSec: number): EvaluatedPose {
  const kfs = actor.keyframes;
  if (kfs.length === 0) {
    return {
      pos: [0, 0, 0],
      yaw: 0,
      hipsDrop: 0,
      joints: DEFAULT_JOINTS,
    };
  }

  if (timeSec <= kfs[0].t) {
    const k = kfs[0];
    return {
      pos: [...k.pos],
      yaw: k.yaw,
      hipsDrop: k.hipsDrop ?? 0,
      joints: resolveKeyframeJoints(k, k.stridePhase ?? 0),
    };
  }

  const last = kfs[kfs.length - 1];
  if (timeSec >= last.t) {
    return {
      pos: [...last.pos],
      yaw: last.yaw,
      hipsDrop: last.hipsDrop ?? 0,
      joints: resolveKeyframeJoints(last, last.stridePhase ?? 0),
    };
  }

  // Find bracketing keyframes
  let idx = 0;
  for (let i = 0; i < kfs.length - 1; i++) {
    if (timeSec >= kfs[i].t && timeSec <= kfs[i + 1].t) {
      idx = i;
      break;
    }
  }

  const a = kfs[idx];
  const b = kfs[idx + 1];
  const span = Math.max(0.0001, b.t - a.t);
  const rawT = (timeSec - a.t) / span;
  // Blend linear motion for crisp football contact with slight smoothing on pose transitions
  const tPos = rawT;
  const tPose = smoothstep(rawT);

  const stridePhase = lerp(a.stridePhase ?? 0, b.stridePhase ?? 0, rawT);
  const jointsA = resolveKeyframeJoints(a, stridePhase);
  const jointsB = resolveKeyframeJoints(b, stridePhase);

  const joints: JointAngles = {
    torsoPitch: lerp(jointsA.torsoPitch, jointsB.torsoPitch, tPose),
    torsoRoll: lerp(jointsA.torsoRoll, jointsB.torsoRoll, tPose),
    torsoYaw: lerp(jointsA.torsoYaw, jointsB.torsoYaw, tPose),
    headPitch: lerp(jointsA.headPitch, jointsB.headPitch, tPose),
    headYaw: lerp(jointsA.headYaw, jointsB.headYaw, tPose),
    leftHipPitch: lerp(jointsA.leftHipPitch, jointsB.leftHipPitch, tPose),
    leftHipRoll: lerp(jointsA.leftHipRoll, jointsB.leftHipRoll, tPose),
    leftKneePitch: lerp(jointsA.leftKneePitch, jointsB.leftKneePitch, tPose),
    leftAnklePitch: lerp(jointsA.leftAnklePitch, jointsB.leftAnklePitch, tPose),
    rightHipPitch: lerp(jointsA.rightHipPitch, jointsB.rightHipPitch, tPose),
    rightHipRoll: lerp(jointsA.rightHipRoll, jointsB.rightHipRoll, tPose),
    rightKneePitch: lerp(jointsA.rightKneePitch, jointsB.rightKneePitch, tPose),
    rightAnklePitch: lerp(jointsA.rightAnklePitch, jointsB.rightAnklePitch, tPose),
    leftShoulderPitch: lerp(jointsA.leftShoulderPitch, jointsB.leftShoulderPitch, tPose),
    leftShoulderRoll: lerp(jointsA.leftShoulderRoll, jointsB.leftShoulderRoll, tPose),
    leftElbowPitch: lerp(jointsA.leftElbowPitch, jointsB.leftElbowPitch, tPose),
    rightShoulderPitch: lerp(jointsA.rightShoulderPitch, jointsB.rightShoulderPitch, tPose),
    rightShoulderRoll: lerp(jointsA.rightShoulderRoll, jointsB.rightShoulderRoll, tPose),
    rightElbowPitch: lerp(jointsA.rightElbowPitch, jointsB.rightElbowPitch, tPose),
  };

  return {
    pos: [
      lerp(a.pos[0], b.pos[0], tPos),
      lerp(a.pos[1], b.pos[1], tPos),
      lerp(a.pos[2], b.pos[2], tPos),
    ],
    yaw: lerpAngle(a.yaw, b.yaw, tPose),
    hipsDrop: lerp(a.hipsDrop ?? 0, b.hipsDrop ?? 0, tPose),
    joints,
  };
}

export interface EvaluatedBall {
  pos: [number, number, number];
  spinAxis: [number, number, number];
  spinAngle: number;
}

export function evaluateBallState(keyframes: BallKeyframe[], timeSec: number): EvaluatedBall {
  if (keyframes.length === 0) {
    return { pos: [0, 0.11, 0], spinAxis: [0, 0, 1], spinAngle: 0 };
  }
  if (timeSec <= keyframes[0].t) {
    return {
      pos: [...keyframes[0].pos],
      spinAxis: keyframes[0].spinAxis ?? [0, 0, 1],
      spinAngle: 0,
    };
  }
  const last = keyframes[keyframes.length - 1];
  if (timeSec >= last.t) {
    return {
      pos: [...last.pos],
      spinAxis: last.spinAxis ?? [0, 0, 1],
      spinAngle: (last.spinRate ?? 8) * timeSec,
    };
  }

  let idx = 0;
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (timeSec >= keyframes[i].t && timeSec <= keyframes[i + 1].t) {
      idx = i;
      break;
    }
  }
  const a = keyframes[idx];
  const b = keyframes[idx + 1];
  const span = Math.max(0.0001, b.t - a.t);
  const t = (timeSec - a.t) / span;

  const spinRate = lerp(a.spinRate ?? 6, b.spinRate ?? 6, t);
  return {
    pos: [
      lerp(a.pos[0], b.pos[0], t),
      lerp(a.pos[1], b.pos[1], t),
      lerp(a.pos[2], b.pos[2], t),
    ],
    spinAxis: a.spinAxis ?? [0, 0, 1],
    spinAngle: spinRate * timeSec,
  };
}

// Computes exact forward/world coordinates of body landmarks matching PlayerRig dimensions
export function getBodyLandmarkWorldPos(
  pose: EvaluatedPose,
  part: 'head' | 'rightShoulder' | 'leftShoulder' | 'rightFoot' | 'leftFoot' | 'pelvis'
): [number, number, number] {
  const [px, py, pz] = pose.pos;
  const hipY = py + Math.max(0.22, 0.92 - pose.hipsDrop);
  const sinY = Math.sin(pose.yaw);
  const cosY = Math.cos(pose.yaw);

  // Local forward is +X when yaw = 0? Let's define: in Three.js, if facing +X, rotation.y = 0 means local +X is world +X, local +Z is world +Z.
  // Actually let's unify PlayerRig convention: local +X = forward direction player faces, local +Z = player's RIGHT side!
  // Let's verify rotation.y = -yaw or +yaw? In Three.js right-handed coordinates:
  // Rotating around +Y by angle theta sends local (x, 0, z) to:
  // worldX = x * cos(theta) + z * sin(theta)
  // worldZ = -x * sin(theta) + z * cos(theta)
  // So if we define yaw = 0 -> facing +X, and yaw > 0 -> turning toward +Z (Wait: standard math atan2(dz, dx):
  // If we want yaw = atan2(dz, dx) so that yaw = +PI/2 faces +Z, then rotationY = -yaw!
  // Let's check: rotationY = -yaw: worldX = x*cos(-yaw) + z*sin(-yaw) = x*cos(yaw) - z*sin(yaw);
  // worldZ = -x*sin(-yaw) + z*cos(-yaw) = x*sin(yaw) + z*cos(yaw)!
  // Yes!! When yaw = +PI/2, local +X becomes (0, 0, +1) = +Z! That matches standard atan2(dz, dx)!)
  const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    px + lx * cosY - lz * sinY,
    ly,
    pz + lx * sinY + lz * cosY,
  ];

  const j = pose.joints;
  if (part === 'pelvis') return [px, hipY, pz];

  if (part === 'head') {
    const torsoForward = Math.sin(j.torsoPitch) * 0.68;
    const torsoUp = Math.cos(j.torsoPitch) * 0.68;
    return toWorld(torsoForward, hipY + torsoUp, 0);
  }

  if (part === 'rightShoulder' || part === 'leftShoulder') {
    const side = part === 'rightShoulder' ? 0.21 : -0.21;
    const torsoForward = Math.sin(j.torsoPitch) * 0.50;
    const torsoUp = Math.cos(j.torsoPitch) * 0.50;
    return toWorld(torsoForward, hipY + torsoUp, side);
  }

  // Foot projection
  const isRight = part === 'rightFoot';
  const sideZ = isRight ? 0.11 : -0.11;
  const hipP = isRight ? j.rightHipPitch : j.leftHipPitch;
  const kneeP = isRight ? j.rightKneePitch : j.leftKneePitch;
  const thighLen = 0.42;
  const shinLen = 0.42;
  // Positive hipPitch swings thigh forward (+X)
  const kneeX = Math.sin(hipP) * thighLen;
  const kneeY = hipY - Math.cos(hipP) * thighLen;
  // Positive kneePitch bends shin backward (-X relative to thigh)
  const shinAngle = hipP - kneeP;
  const ankleX = kneeX + Math.sin(shinAngle) * shinLen;
  const ankleY = Math.max(0.06, kneeY - Math.cos(shinAngle) * shinLen);
  const toeX = ankleX + 0.14;
  return toWorld(toeX, ankleY, sideZ);
}

export type BodyLandmarkPart =
  | 'head'
  | 'rightShoulder'
  | 'leftShoulder'
  | 'rightFoot'
  | 'leftFoot'
  | 'pelvis';

export function getActorLandmarkAtTime(
  actor: ActorConfig,
  timeSec: number,
  part: BodyLandmarkPart
): [number, number, number] {
  const pose = evaluateActorPose(actor, timeSec);
  return getBodyLandmarkWorldPos(pose, part);
}
