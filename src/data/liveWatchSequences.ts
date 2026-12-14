import { BodyLandmarkPart, getActorLandmarkAtTime } from '../engine/poseInterpolator';
import {
  ActorConfig,
  EvaluatedVerdict,
  LiveWatchEvaluation,
  OffsideTruth,
  PITCH,
  VarIncident,
} from '../types/var';

const LANDMARK_PARTS: readonly BodyLandmarkPart[] = [
  'head',
  'rightShoulder',
  'leftShoulder',
  'rightFoot',
  'leftFoot',
  'pelvis',
];

const LANDMARK_LABEL: Record<BodyLandmarkPart, string> = {
  head: 'Forward Head / Brow',
  rightShoulder: 'Right Shoulder',
  leftShoulder: 'Left Shoulder',
  rightFoot: 'Right Boot Toe',
  leftFoot: 'Left Boot Toe',
  pelvis: 'Hip / Pelvis',
};

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function findFurthestForwardLandmark(
  actor: ActorConfig,
  timeSec: number
): { x: number; part: BodyLandmarkPart } {
  let bestX = -Infinity;
  let bestPart: BodyLandmarkPart = 'head';
  for (const part of LANDMARK_PARTS) {
    const [wx] = getActorLandmarkAtTime(actor, timeSec, part);
    if (wx > bestX) {
      bestX = wx;
      bestPart = part;
    }
  }
  return { x: bestX, part: bestPart };
}

function computeOffsideTruthAtTime(
  attacker: ActorConfig,
  defender: ActorConfig,
  timeSec: number
): OffsideTruth {
  const def = findFurthestForwardLandmark(defender, timeSec);
  const att = findFurthestForwardLandmark(attacker, timeSec);
  const defenderLineX = round4(def.x);
  const attackerLineX = round4(att.x);
  const marginCm = Math.round((defenderLineX - attackerLineX) * 1000) / 10;
  return {
    defenderLineX,
    attackerLineX,
    marginCm,
    isOffside: attackerLineX > defenderLineX,
    defenderBodyPart: LANDMARK_LABEL[def.part],
    attackerBodyPart: LANDMARK_LABEL[att.part],
    defenderActorId: defender.id,
    attackerActorId: attacker.id,
  };
}

// ===========================================================================
// Sequence 1: Continuous Counter-Attack Offside (13.0s)
// ===========================================================================

const LIVE1_ATTACKER: ActorConfig = {
  id: 'live1-att-st',
  name: 'Jackson',
  number: 15,
  role: 'attacker',
  team: 'home',
  skinTone: '#6b4226',
  hairColor: '#18181b',
  hairStyle: 'curly',
  bootColor: '#facc15',
  isKeySubject: true,
  keyframes: [
    { t: 0.0, pos: [14.0, 0, 3.2], yaw: 0.05, preset: 'jog', stridePhase: 0 },
    { t: 2.2, pos: [19.5, 0, 2.8], yaw: -0.1, preset: 'jog', stridePhase: 5 },
    { t: 3.5, pos: [22.8, 0, 2.1], yaw: -0.05, preset: 'kickStrike' },
    { t: 5.5, pos: [27.5, 0, 1.9], yaw: -0.08, preset: 'sprint', stridePhase: 14 },
    { t: 7.4, pos: [34.8, 0, 1.5], yaw: -0.1, preset: 'sprint', stridePhase: 21 },
    {
      t: 8.4,
      pos: [39.28, 0, 1.25],
      yaw: -0.1,
      preset: 'sprint',
      hipsDrop: 0.07,
      joints: {
        torsoPitch: 0.34,
        leftHipPitch: 0.48,
        leftKneePitch: 0.65,
        rightHipPitch: -0.35,
        rightKneePitch: 0.35,
      },
    },
    { t: 9.8, pos: [45.8, 0, 0.55], yaw: -0.12, preset: 'kickWindup' },
    { t: 10.0, pos: [46.4, 0, 0.42], yaw: -0.14, preset: 'kickStrike' },
    { t: 10.4, pos: [47.4, 0, 0.2], yaw: -0.12, preset: 'kickFollow' },
    { t: 11.4, pos: [49.4, 0, -1.8], yaw: -0.5, preset: 'celebrate' },
    { t: 13.0, pos: [50.8, 0, -3.5], yaw: -0.85, preset: 'celebrate' },
  ],
};

const LIVE1_DEFENDER: ActorConfig = {
  id: 'live1-def-cb',
  name: 'Saliba',
  number: 2,
  role: 'defender',
  team: 'away',
  skinTone: '#8d5524',
  hairColor: '#18181b',
  hairStyle: 'buzz',
  bootColor: '#ffffff',
  isKeySubject: true,
  keyframes: [
    { t: 0.0, pos: [26.0, 0, -1.8], yaw: 3.1, preset: 'jog', stridePhase: 0 },
    { t: 3.5, pos: [29.5, 0, -1.7], yaw: 2.9, preset: 'jog', stridePhase: 7 },
    { t: 6.0, pos: [34.5, 0, -1.6], yaw: 0.1, preset: 'jog', stridePhase: 13 },
    { t: 7.4, pos: [37.4, 0, -1.6], yaw: 0.0, preset: 'sprint', stridePhase: 18 },
    {
      t: 8.4,
      pos: [39.0, 0, -1.55],
      yaw: 0.0,
      preset: 'sprint',
      hipsDrop: 0.05,
      joints: {
        torsoPitch: 0.14,
        leftHipPitch: -0.28,
        leftKneePitch: 0.22,
        rightHipPitch: 0.44,
        rightKneePitch: 0.12,
      },
    },
    { t: 9.9, pos: [44.8, 0, -0.8], yaw: 0.12, preset: 'sprint', stridePhase: 26 },
    { t: 11.0, pos: [47.5, 0, -0.5], yaw: 0.2, preset: 'armOut' },
    { t: 13.0, pos: [48.2, 0, -0.4], yaw: 0.2, preset: 'armOut' },
  ],
};

const LIVE1_OFFSIDE_TRUTH = computeOffsideTruthAtTime(LIVE1_ATTACKER, LIVE1_DEFENDER, 8.4);

const LIVE_1_SEQUENCE: VarIncident = {
  id: 'live-1-counter-offside',
  index: 901,
  title: 'Live Watch 01 · Counter-Attack High Line',
  subtitle: '13.0s continuous buildup with decoy switch pass before tight counter through-ball',
  category: 'offside',
  difficulty: 'TIGHT',
  competition: 'Live VOR Watch · Premier League',
  stadium: 'Stamford Bridge, London',
  minute: "67'",
  homeTeam: {
    name: 'Chelsea',
    code: 'CHE',
    score: 1,
    kit: {
      primary: '#1d4ed8',
      secondary: '#ffffff',
      shorts: '#1d4ed8',
      socks: '#ffffff',
      accent: '#facc15',
      pattern: 'solid',
    },
  },
  awayTeam: {
    name: 'Arsenal',
    code: 'ARS',
    score: 1,
    kit: {
      primary: '#dc2626',
      secondary: '#ffffff',
      shorts: '#ffffff',
      socks: '#dc2626',
      accent: '#facc15',
      pattern: 'sleeves',
    },
  },
  weather: 'clear',
  durationSec: 13.0,
  fps: PITCH.FPS,
  defaultFrame: 420,
  onFieldCall: {
    decision: 'GOAL AWARDED',
    detail: 'AR2 kept flag down as #15 latched onto counter through-ball and beat the keeper.',
    flagStatus: 'FLAG DOWN',
  },
  commsTranscript: [
    { tLabel: '66:51', speaker: 'AVAR', text: 'Watching midfield buildup — decoy pass at 3.5s is clearly onside.' },
    { tLabel: '66:58', speaker: 'VAR', text: 'Tempo rising across halfway! Watch the high line on the through-ball!' },
    { tLabel: '67:01', speaker: 'RO', text: 'Kick-point isolated at Frame 420 (t=8.40s) on Cam 2 Offside Rail.' },
    {
      tLabel: '67:06',
      speaker: 'VAR',
      text: `Factual margin ${Math.abs(LIVE1_OFFSIDE_TRUTH.marginCm).toFixed(1)} cm OFFSIDE — issue Factual Overturn to disallow goal.`,
    },
  ],
  toolsEnabled: {
    offsideLines: true,
    boxLineLaser: false,
    goalBylineLaser: false,
    saotSkeleton: true,
    contactMarker: false,
    gltReplay: false,
  },
  lineOverlayType: 'offside_plane',
  focusCenter: [LIVE1_OFFSIDE_TRUTH.defenderLineX, 0.9, 0.0],
  liveWatch: {
    sequenceId: 'live-1-counter-offside',
    offenceWindowStartSec: 8.1,
    offenceWindowEndSec: 11.5,
    optimalStopSec: 8.6,
    hasActionableOffence: true,
    decoyEvents: [{ timeSec: 3.5, label: 'Decoy Switch Pass (Clearly Onside)' }],
    broadcastTicker: "LIVE 67' · CHE 1-1 ARS · High-line trap building from midfield transition...",
  },
  timelineEvents: [
    {
      frame: 175,
      type: 'kick',
      label: 'Midfield Decoy Pass (Onside)',
      pos: [22.8, 0.11, 2.1],
      intensity: 0.72,
      sound: 'kick',
      fx: 'turf_divot',
    },
    {
      frame: 420,
      type: 'kick',
      label: 'Decisive Through-Ball Kick-Point',
      pos: [30.2, 0.12, -0.4],
      intensity: 0.95,
      sound: 'kick',
      fx: 'chalk_dust',
    },
    {
      frame: 500,
      type: 'kick',
      label: 'Striker Box Finish',
      pos: [46.5, 0.14, 0.42],
      intensity: 0.95,
      sound: 'kick',
      fx: 'turf_divot',
    },
    {
      frame: 530,
      type: 'goal',
      label: 'Ball Enters Goal Net',
      pos: [53.4, 0.35, -1.2],
      intensity: 1.0,
      sound: 'net',
      fx: 'shock_ring',
    },
  ],
  actors: [
    LIVE1_ATTACKER,
    LIVE1_DEFENDER,
    {
      id: 'live1-att-am',
      name: 'Palmer',
      number: 20,
      role: 'attacker',
      team: 'home',
      skinTone: '#deb494',
      hairColor: '#3f3f46',
      hairStyle: 'fade',
      bootColor: '#ffffff',
      keyframes: [
        { t: 0.0, pos: [10.0, 0, -2.5], yaw: 0.18, preset: 'jog', stridePhase: 0 },
        { t: 3.5, pos: [20.5, 0, -1.8], yaw: 0.22, preset: 'jog', stridePhase: 8 },
        { t: 5.5, pos: [23.8, 0, -1.1], yaw: 0.15, preset: 'sprint', stridePhase: 13 },
        { t: 8.2, pos: [29.6, 0, -0.55], yaw: 0.16, preset: 'kickWindup' },
        { t: 8.4, pos: [30.1, 0, -0.42], yaw: 0.16, preset: 'kickStrike' },
        { t: 8.8, pos: [31.2, 0, -0.35], yaw: 0.1, preset: 'kickFollow' },
        { t: 11.5, pos: [39.5, 0, -0.8], yaw: 0.05, preset: 'celebrate' },
        { t: 13.0, pos: [42.0, 0, -1.5], yaw: 0.0, preset: 'celebrate' },
      ],
    },
    {
      id: 'live1-def-fb',
      name: 'Timber',
      number: 12,
      role: 'defender',
      team: 'away',
      skinTone: '#9e6b4f',
      hairColor: '#161616',
      hairStyle: 'fade',
      bootColor: '#f43f5e',
      keyframes: [
        { t: 0.0, pos: [25.5, 0, -6.5], yaw: 0.1, preset: 'jog', stridePhase: 0 },
        { t: 5.0, pos: [32.0, 0, -5.8], yaw: 0.05, preset: 'jog', stridePhase: 10 },
        { t: 8.4, pos: [38.2, 0, -5.2], yaw: 0.02, preset: 'sprint', stridePhase: 18 },
        { t: 11.5, pos: [45.0, 0, -3.5], yaw: 0.1, preset: 'armOut' },
        { t: 13.0, pos: [46.5, 0, -2.5], yaw: 0.15, preset: 'idle' },
      ],
    },
    {
      id: 'live1-gk',
      name: 'Raya',
      number: 22,
      role: 'goalkeeper',
      team: 'away',
      skinTone: '#e8c1a3',
      hairColor: '#27272a',
      hairStyle: 'short',
      bootColor: '#38bdf8',
      glovesColor: '#facc15',
      keyframes: [
        { t: 0.0, pos: [49.5, 0, 0.0], yaw: Math.PI, preset: 'idle' },
        { t: 8.4, pos: [50.4, 0, 0.1], yaw: Math.PI, preset: 'idle' },
        { t: 9.8, pos: [49.3, 0, 0.0], yaw: 3.1, preset: 'shield' },
        { t: 10.4, pos: [49.8, 0, -0.9], yaw: 3.0, preset: 'diveRight', hipsDrop: 0.6 },
        { t: 11.4, pos: [50.1, 0, -1.2], yaw: 2.9, preset: 'fall', hipsDrop: 0.72 },
        { t: 13.0, pos: [50.2, 0, -0.9], yaw: 2.9, preset: 'armOut' },
      ],
    },
    {
      id: 'live1-ar',
      name: 'AR2 Official',
      number: 0,
      role: 'assistant',
      team: 'official',
      skinTone: '#ecc4a5',
      hairColor: '#48382b',
      hairStyle: 'short',
      bootColor: '#111111',
      keyframes: [
        { t: 0.0, pos: [26.0, 0, -34.4], yaw: 1.57, preset: 'refRun', stridePhase: 0 },
        { t: 8.4, pos: [39.0, 0, -34.4], yaw: 1.57, preset: 'idle' },
        { t: 11.0, pos: [46.0, 0, -34.4], yaw: 1.57, preset: 'refRun', stridePhase: 6 },
        { t: 13.0, pos: [48.5, 0, -34.4], yaw: 1.57, preset: 'idle' },
      ],
    },
    {
      id: 'live1-ref',
      name: 'M. Oliver',
      number: 99,
      role: 'referee',
      team: 'official',
      skinTone: '#e8c1a3',
      hairColor: '#52525b',
      hairStyle: 'short',
      bootColor: '#111827',
      keyframes: [
        { t: 0.0, pos: [8.0, 0, -3.5], yaw: 0.05, preset: 'refRun', stridePhase: 0 },
        { t: 5.0, pos: [19.0, 0, -3.2], yaw: 0.05, preset: 'refRun', stridePhase: 10 },
        { t: 8.4, pos: [28.0, 0, -3.0], yaw: 0.02, preset: 'refRun', stridePhase: 18 },
        { t: 10.6, pos: [37.5, 0, -2.5], yaw: 0.0, preset: 'refWhistle' },
        { t: 13.0, pos: [39.0, 0, -2.2], yaw: -0.1, preset: 'refPointSpot' },
      ],
    },
  ],
  ballKeyframes: [
    { t: 0.0, pos: [10.4, 0.11, -2.4], spinAxis: [0, 0, 1], spinRate: 4 },
    { t: 2.2, pos: [19.8, 0.11, 2.5], spinAxis: [0, 0, 1], spinRate: 8 },
    { t: 3.5, pos: [22.9, 0.12, 2.05], spinAxis: [0, 1, 0], spinRate: 12 },
    { t: 5.5, pos: [24.0, 0.11, -1.05], spinAxis: [0, 0, 1], spinRate: 8 },
    { t: 8.4, pos: [30.25, 0.12, -0.4], spinAxis: [0, 1, 0], spinRate: 16 },
    { t: 10.0, pos: [46.55, 0.14, 0.42], spinAxis: [0, 1, 0], spinRate: 22 },
    { t: 10.6, pos: [53.4, 0.35, -1.2], spinAxis: [0, 1, 0], spinRate: 16 },
    { t: 11.4, pos: [53.9, 0.11, -1.25], spinAxis: [0, 0, 1], spinRate: 0 },
    { t: 13.0, pos: [53.9, 0.11, -1.25], spinAxis: [0, 0, 1], spinRate: 0 },
  ],
  cameras: [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 38,
      basePos: [26.0, 17.5, 34.0],
      targetPos: [32.0, 0.9, 0.0],
      followBall: 0.72,
      lensType: '24mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Offside Rail (Perpendicular)',
      shortLabel: 'Offside Rail',
      fov: 19,
      basePos: [LIVE1_OFFSIDE_TRUTH.defenderLineX, 3.0, 26.5],
      targetPos: [LIVE1_OFFSIDE_TRUTH.defenderLineX, 0.95, 0.0],
      followBall: 0,
      lensType: '135mm Calibrated Rail',
      recommended: true,
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Behind Goal Net Cam',
      shortLabel: 'Behind Goal',
      fov: 36,
      basePos: [56.5, 2.5, 0.0],
      targetPos: [41.0, 0.9, 0.0],
      followBall: 0.25,
      lensType: '35mm Goal Net Cam',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Tele',
      shortLabel: 'Low Reverse',
      fov: 28,
      basePos: [46.5, 1.45, -16.5],
      targetPos: [LIVE1_OFFSIDE_TRUTH.defenderLineX, 0.9, 0.0],
      followBall: 0.15,
      handheldSway: 0.08,
      lensType: '85mm Pitchside Reverse',
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Touchline Steadicam',
      shortLabel: 'Touchline',
      fov: 28,
      basePos: [33.5, 1.75, 22.5],
      targetPos: [38.0, 0.9, 0.0],
      followBall: 0.45,
      handheldSway: 0.12,
      lensType: '50mm Steadicam',
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Tactical Skycam',
      shortLabel: 'Spider Cam',
      fov: 34,
      basePos: [LIVE1_OFFSIDE_TRUTH.defenderLineX, 16.5, 1.5],
      targetPos: [LIVE1_OFFSIDE_TRUTH.defenderLineX, 0.4, 0.0],
      followBall: 0.2,
      lensType: '24mm Overhead Rig',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Far-Side Offside Rail',
      shortLabel: 'Far Rail',
      fov: 20,
      basePos: [LIVE1_OFFSIDE_TRUTH.defenderLineX, 1.9, -24.0],
      targetPos: [LIVE1_OFFSIDE_TRUTH.defenderLineX, 0.95, 0.0],
      followBall: 0,
      lensType: '135mm Far Rail',
    },
  ],
  rulingOptions: [
    {
      id: 'live1-opt-overturn-offside',
      label: 'FACTUAL OVERTURN: GOAL DISALLOWED (OFFSIDE)',
      sublabel: `At Frame 420 (t=8.40s), striker ${LIVE1_ATTACKER.name} is ${Math.abs(LIVE1_OFFSIDE_TRUTH.marginCm).toFixed(1)} cm ahead of ${LIVE1_DEFENDER.name}.`,
      actionType: 'FACTUAL_OVERTURN',
      lawReference: 'IFAB Law 11.1 — Factual Offside Overturn',
    },
    {
      id: 'live1-opt-confirm-goal',
      label: 'CONFIRM ON-FIELD: GOAL STANDS (ONSIDE)',
      sublabel: 'Striker judged level or behind last defender at kick-point Frame 420.',
      actionType: 'CONFIRM_ON_FIELD',
      lawReference: 'IFAB Law 11.1 — Onside Confirmed',
    },
    {
      id: 'live1-opt-ofr-trap',
      label: 'RECOMMEND OFR: REFEREE MONITOR CHECK',
      sublabel: 'Send referee to pitchside monitor to verify tight counter-attack offside.',
      actionType: 'RECOMMEND_OFR',
      lawReference: 'VAR Protocol — Factual Offside Bypasses OFR',
    },
  ],
  groundTruth: {
    correctRulingId: 'live1-opt-overturn-offside',
    preferredActionType: 'FACTUAL_OVERTURN',
    summaryTitle: `GOAL DISALLOWED — OFFSIDE BY ${Math.abs(LIVE1_OFFSIDE_TRUTH.marginCm).toFixed(1)} CM`,
    technicalExplanation: `After an onside decoy pass at t=3.5s, Chelsea spring forward and play the decisive through-ball at Frame 420 (t=8.40s). Cam 2 Offside Rail and SAOT confirm ${LIVE1_ATTACKER.name} (${LIVE1_OFFSIDE_TRUTH.attackerBodyPart}, X=${LIVE1_OFFSIDE_TRUTH.attackerLineX.toFixed(3)}m) is ${Math.abs(LIVE1_OFFSIDE_TRUTH.marginCm).toFixed(1)} cm ahead of ${LIVE1_DEFENDER.name} (${LIVE1_OFFSIDE_TRUTH.defenderBodyPart}, X=${LIVE1_OFFSIDE_TRUTH.defenderLineX.toFixed(3)}m). Issue a direct Factual Overturn.`,
    lawArticle: 'IFAB Law 11.1 & VAR Protocol §4 (Factual Offside)',
    kickFrame: 420,
    keyCameraIds: ['cam2_offside', 'cam6_spider'],
    needsRealTimeCheck: false,
    offsideTruth: LIVE1_OFFSIDE_TRUTH,
  },
  fanReactions: {
    ifCorrect: {
      homeSentiment: 19,
      awaySentiment: 94,
      neutralSentiment: 89,
      headline: `LIVE VOR REFLEX: COUNTER-ATTACK GOAL CHALKED OFF BY ${Math.abs(LIVE1_OFFSIDE_TRUTH.marginCm).toFixed(1)} CM!`,
      punditVerdict:
        'Crisp live match monitoring — ignored the 3.5s decoy pass, halted restart cleanly at the 8.4s through-ball, and calibrated Cam 2 factually.',
      posts: [
        {
          handle: '@NorthBankDaily',
          displayName: 'North Bank Daily',
          badge: 'away',
          text: `Saliba held the line by ${Math.abs(LIVE1_OFFSIDE_TRUTH.marginCm).toFixed(1)} cm!! Lightning stop from Stockley Park before kickoff!`,
          likes: '22.4K',
          reposts: '4.0K',
          timeAgo: 'Just now',
        },
      ],
    },
    ifWrong: {
      homeSentiment: 93,
      awaySentiment: 6,
      neutralSentiment: 12,
      headline: 'OFFSIDE COUNTER-ATTACK MISSED IN LIVE WATCH!',
      punditVerdict: 'Failed to catch the Frame 420 offside run on Cam 2 Offside Rail.',
      posts: [
        {
          handle: '@NorthBankDaily',
          displayName: 'North Bank Daily',
          badge: 'away',
          text: 'Jackson was clearly ahead of Saliba when Palmer played that ball at 8.4s!!',
          likes: '34.1K',
          reposts: '7.5K',
          timeAgo: 'Just now',
        },
      ],
    },
  },
};

// ===========================================================================
// Sequence 2: Sustained Wide Buildup -> Box Handball (13.0s)
// ===========================================================================

const LIVE_2_SEQUENCE: VarIncident = {
  id: 'live-2-box-handball',
  index: 902,
  title: 'Live Watch 02 · Sustained Siege Box Handball',
  subtitle: '13.0s sequence with clean chest block decoy before raised-arm handball at t=8.8s',
  category: 'handball',
  difficulty: 'STANDARD',
  competition: 'Live VOR Watch · Premier League',
  stadium: 'Etihad Stadium, Manchester',
  minute: "78'",
  homeTeam: {
    name: 'Man City',
    code: 'MCI',
    score: 2,
    kit: {
      primary: '#38bdf8',
      secondary: '#ffffff',
      shorts: '#ffffff',
      socks: '#38bdf8',
      accent: '#0f172a',
      pattern: 'solid',
    },
  },
  awayTeam: {
    name: 'Liverpool',
    code: 'LIV',
    score: 2,
    kit: {
      primary: '#b91c1c',
      secondary: '#ffffff',
      shorts: '#b91c1c',
      socks: '#b91c1c',
      accent: '#facc15',
      pattern: 'solid',
    },
  },
  weather: 'clear',
  durationSec: 13.0,
  fps: PITCH.FPS,
  defaultFrame: 440,
  onFieldCall: {
    decision: 'NO PENALTY — PLAY ON',
    detail: 'Referee waved play on after deflected cross inside the six-yard corridor.',
    flagStatus: 'NO FLAG',
  },
  commsTranscript: [
    { tLabel: '77:50', speaker: 'AVAR', text: 'First shot at 4.4s hits defender square on tucked chest — clean play.' },
    { tLabel: '77:56', speaker: 'VAR', text: 'Ball recycled wide right! Watch the whipped cross into the middle!' },
    { tLabel: '78:01', speaker: 'RO', text: 'Contact isolated at Frame 440 (t=8.80s) on Cam 2 Side Profile and Cam 5 Touchline!' },
    { tLabel: '78:06', speaker: 'VAR', text: 'Blatant raised left arm above shoulder height blocking the cross — recommend OFR for Penalty!' },
  ],
  toolsEnabled: {
    offsideLines: false,
    boxLineLaser: false,
    goalBylineLaser: false,
    saotSkeleton: false,
    contactMarker: true,
    gltReplay: false,
  },
  focusCenter: [44.6, 1.65, 2.8],
  liveWatch: {
    sequenceId: 'live-2-box-handball',
    offenceWindowStartSec: 8.5,
    offenceWindowEndSec: 11.8,
    optimalStopSec: 9.1,
    hasActionableOffence: true,
    decoyEvents: [{ timeSec: 4.4, label: 'Decoy Shot Block (Tucked Ribcage)' }],
    broadcastTicker: "LIVE 78' · MCI 2-2 LIV · Sustained siege around the penalty area...",
  },
  timelineEvents: [
    {
      frame: 220,
      type: 'impact',
      label: 'Decoy Blocked Strike (Clean Chest)',
      pos: [41.8, 1.05, -2.4],
      intensity: 0.72,
      sound: 'kick',
      fx: 'turf_divot',
    },
    {
      frame: 412,
      type: 'kick',
      label: 'Driven Right-Wing Cross',
      pos: [48.2, 0.25, 14.5],
      intensity: 0.88,
      sound: 'kick',
      fx: 'turf_divot',
    },
    {
      frame: 440,
      type: 'handball',
      label: 'Outstretched Arm Blocks Cross Inside Box',
      pos: [44.6, 1.85, 2.8],
      intensity: 1.0,
      sound: 'gasp',
      fx: 'shock_ring',
    },
  ],
  actors: [
    {
      id: 'live2-def-cb',
      name: 'Konate',
      number: 5,
      role: 'defender',
      team: 'away',
      skinTone: '#6b4226',
      hairColor: '#18181b',
      hairStyle: 'buzz',
      bootColor: '#ffffff',
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [42.0, 0, -1.8], yaw: 2.9, preset: 'jog', stridePhase: 0 },
        { t: 4.4, pos: [41.8, 0, -2.3], yaw: 2.95, preset: 'armTucked' },
        { t: 6.5, pos: [43.8, 0, 0.8], yaw: 2.4, preset: 'jog', stridePhase: 10 },
        { t: 8.4, pos: [44.6, 0, 2.6], yaw: 2.35, preset: 'shield' },
        {
          t: 8.8,
          pos: [44.6, 0.36, 2.8],
          yaw: 2.4,
          preset: 'armOut',
          joints: { leftShoulderRoll: 1.8, leftShoulderPitch: 0.85, leftElbowPitch: -0.14 },
        },
        { t: 9.2, pos: [44.5, 0, 2.9], yaw: 2.6, preset: 'armTucked' },
        { t: 13.0, pos: [44.2, 0, 2.5], yaw: 2.8, preset: 'idle' },
      ],
    },
    {
      id: 'live2-att-wg',
      name: 'Doku',
      number: 11,
      role: 'attacker',
      team: 'home',
      skinTone: '#6b4226',
      hairColor: '#18181b',
      hairStyle: 'curly',
      bootColor: '#facc15',
      keyframes: [
        { t: 0.0, pos: [31.0, 0, 14.0], yaw: 0.1, preset: 'sprint', stridePhase: 0 },
        { t: 4.4, pos: [38.5, 0, 16.5], yaw: -0.1, preset: 'jog', stridePhase: 8 },
        { t: 6.8, pos: [43.5, 0, 16.0], yaw: -0.5, preset: 'sprint', stridePhase: 14 },
        { t: 8.1, pos: [47.9, 0, 14.7], yaw: -1.15, preset: 'kickWindup' },
        { t: 8.24, pos: [48.1, 0, 14.5], yaw: -1.25, preset: 'kickStrike' },
        { t: 8.8, pos: [48.2, 0, 13.8], yaw: -1.45, preset: 'armOut' },
        { t: 13.0, pos: [45.0, 0, 10.5], yaw: -1.9, preset: 'armOut' },
      ],
    },
    {
      id: 'live2-att-am',
      name: 'Foden',
      number: 47,
      role: 'attacker',
      team: 'home',
      skinTone: '#f1c6a8',
      hairColor: '#27272a',
      hairStyle: 'fade',
      bootColor: '#ffffff',
      keyframes: [
        { t: 0.0, pos: [28.0, 0, -4.5], yaw: 0.15, preset: 'sprint', stridePhase: 0 },
        { t: 4.25, pos: [35.4, 0, -2.8], yaw: 0.05, preset: 'kickWindup' },
        { t: 4.4, pos: [35.8, 0, -2.7], yaw: 0.04, preset: 'kickStrike' },
        { t: 7.0, pos: [39.5, 0, 1.5], yaw: 0.25, preset: 'jog', stridePhase: 10 },
        { t: 8.8, pos: [41.2, 0, 2.1], yaw: 0.1, preset: 'armOut' },
        { t: 13.0, pos: [42.0, 0, 2.2], yaw: 0.05, preset: 'armOut' },
      ],
    },
    {
      id: 'live2-att-st',
      name: 'Haaland',
      number: 9,
      role: 'attacker',
      team: 'home',
      skinTone: '#fde0c8',
      hairColor: '#eab308',
      hairStyle: 'ponytail',
      bootColor: '#38bdf8',
      keyframes: [
        { t: 0.0, pos: [34.0, 0, 1.0], yaw: 0.05, preset: 'jog', stridePhase: 0 },
        { t: 6.0, pos: [40.5, 0, 0.8], yaw: 0.1, preset: 'jog', stridePhase: 10 },
        { t: 8.8, pos: [44.2, 0, 0.2], yaw: 0.2, preset: 'armOut' },
        { t: 13.0, pos: [44.5, 0, 0.5], yaw: 0.3, preset: 'armOut' },
      ],
    },
    {
      id: 'live2-gk',
      name: 'Alisson',
      number: 1,
      role: 'goalkeeper',
      team: 'away',
      skinTone: '#d9a78b',
      hairColor: '#27272a',
      hairStyle: 'short',
      bootColor: '#22d3ee',
      glovesColor: '#f97316',
      keyframes: [
        { t: 0.0, pos: [51.2, 0, -0.4], yaw: Math.PI, preset: 'idle' },
        { t: 4.4, pos: [51.0, 0, -0.8], yaw: 2.9, preset: 'shield' },
        { t: 8.8, pos: [51.1, 0, 1.2], yaw: 2.7, preset: 'shield' },
        { t: 13.0, pos: [50.8, 0, 0.8], yaw: 2.9, preset: 'idle' },
      ],
    },
    {
      id: 'live2-ref',
      name: 'C. Kavanagh',
      number: 99,
      role: 'referee',
      team: 'official',
      skinTone: '#e8c1a3',
      hairColor: '#48382b',
      hairStyle: 'short',
      bootColor: '#111827',
      keyframes: [
        { t: 0.0, pos: [24.0, 0, 4.5], yaw: -0.05, preset: 'refRun', stridePhase: 0 },
        { t: 4.4, pos: [31.5, 0, 4.2], yaw: -0.05, preset: 'refRun', stridePhase: 8 },
        { t: 8.8, pos: [34.8, 0, 4.2], yaw: -0.04, preset: 'refRun', stridePhase: 14 },
        { t: 9.6, pos: [35.6, 0, 4.0], yaw: 0.0, preset: 'refWavePlayOn' },
        { t: 13.0, pos: [37.0, 0, 4.2], yaw: 0.1, preset: 'idle' },
      ],
    },
  ],
  ballKeyframes: [
    { t: 0.0, pos: [28.3, 0.11, -4.4], spinAxis: [0, 0, 1], spinRate: 5 },
    { t: 4.4, pos: [41.6, 1.05, -2.4], spinAxis: [0, 1, 0], spinRate: 18 },
    { t: 5.8, pos: [40.5, 0.11, 9.2], spinAxis: [0, 0, 1], spinRate: 10 },
    { t: 6.8, pos: [43.8, 0.11, 15.9], spinAxis: [0, 0, 1], spinRate: 8 },
    { t: 8.24, pos: [48.2, 0.25, 14.5], spinAxis: [1, 0, -0.3], spinRate: 20 },
    { t: 8.8, pos: [44.65, 1.88, 3.15], spinAxis: [1, 0, -0.3], spinRate: 22 },
    { t: 9.6, pos: [41.0, 0.45, 5.2], spinAxis: [0, 1, 1], spinRate: 12 },
    { t: 11.2, pos: [36.5, 0.11, 7.8], spinAxis: [0, 0, 1], spinRate: 4 },
    { t: 13.0, pos: [33.5, 0.11, 9.2], spinAxis: [0, 0, 1], spinRate: 1 },
  ],
  cameras: [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 40,
      basePos: [34.0, 17.0, 32.0],
      targetPos: [44.0, 1.2, 3.5],
      followBall: 0.55,
      lensType: '24mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Side Silhouette Profile',
      shortLabel: 'Side Profile',
      fov: 20,
      basePos: [44.6, 2.3, 22.0],
      targetPos: [44.6, 1.35, 2.8],
      followBall: 0,
      lensType: '135mm Profile Rail',
      recommended: true,
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Behind Goal Net Cam',
      shortLabel: 'Behind Goal',
      fov: 30,
      basePos: [56.2, 2.5, 0.0],
      targetPos: [44.6, 1.4, 2.8],
      followBall: 0.1,
      lensType: '50mm Goal Net',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Angle',
      shortLabel: 'Low Reverse',
      fov: 24,
      basePos: [41.5, 1.5, -10.5],
      targetPos: [44.6, 1.35, 2.8],
      followBall: 0.08,
      lensType: '85mm Pitchside Reverse',
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Near Touchline Silhouette Iso',
      shortLabel: 'Touchline',
      fov: 22,
      basePos: [44.6, 2.0, -21.0],
      targetPos: [44.6, 1.4, 2.8],
      followBall: 0,
      handheldSway: 0.04,
      lensType: '150mm Touchline Iso',
      recommended: true,
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Overhead Penalty',
      shortLabel: 'Spider Cam',
      fov: 32,
      basePos: [44.6, 14.5, 2.8],
      targetPos: [44.6, 1.0, 2.8],
      followBall: 0.15,
      lensType: '24mm Overhead Rig',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Referee Sightline Rail',
      shortLabel: 'Ref POV',
      fov: 32,
      basePos: [34.8, 1.7, 4.2],
      targetPos: [44.6, 1.4, 2.8],
      followBall: 0,
      lensType: '50mm Sightline',
    },
  ],
  rulingOptions: [
    {
      id: 'live2-opt-ofr-pen',
      label: 'RECOMMEND OFR: PENALTY AWARDED (HANDBALL)',
      sublabel: 'At Frame 440 (t=8.8s), defender raises left arm unnaturally above shoulder height to block cross.',
      actionType: 'RECOMMEND_OFR',
      lawReference: 'IFAB Law 12.1 — Handball (Mandatory OFR)',
    },
    {
      id: 'live2-opt-confirm',
      label: 'CONFIRM ON-FIELD: NO PENALTY (NATURAL SILHOUETTE)',
      sublabel: 'Arms kept close to ribcage on close-range deflection.',
      actionType: 'CONFIRM_ON_FIELD',
      lawReference: 'IFAB Law 12.1 — Natural Silhouette',
    },
    {
      id: 'live2-opt-factual-trap',
      label: 'FACTUAL OVERTURN: DIRECT PENALTY (HANDBALL)',
      sublabel: 'Award penalty directly from VOR without referee monitor review.',
      actionType: 'FACTUAL_OVERTURN',
      lawReference: 'VAR Protocol — Subjective Handball Requires OFR',
    },
  ],
  groundTruth: {
    correctRulingId: 'live2-opt-ofr-pen',
    preferredActionType: 'RECOMMEND_OFR',
    summaryTitle: 'PENALTY AWARDED (UNNATURAL HANDBALL)',
    technicalExplanation:
      'Ignoring the clean chest-block decoy at t=4.4s, the decisive action arrives at Frame 440 (t=8.80s): Liverpool #5 leaps and throws his left arm high above shoulder level (1.80 rad abduction) to swat the cross inside the box. Subjective handball calls require recommending an OFR.',
    lawArticle: 'IFAB Law 12.1 (Unnatural Silhouette Handball)',
    kickFrame: 412,
    contactFrame: 440,
    keyCameraIds: ['cam2_offside', 'cam5_touchline', 'cam6_spider'],
    needsRealTimeCheck: true,
    spatialTruth: {
      label: 'Law 12 Handball Silhouette',
      measuredValue: 'Left Arm Raised Above Shoulder (t=8.80s)',
      detail: 'Ball strikes outstretched left forearm at [44.65, 1.88, 3.15] away from torso silhouette.',
      focusPoint: [44.65, 1.88, 3.15],
    },
  },
  fanReactions: {
    ifCorrect: {
      homeSentiment: 94,
      awaySentiment: 14,
      neutralSentiment: 88,
      headline: 'LIVE WATCH NAILS 78TH-MINUTE HANDBALL PENALTY VIA OFR!',
      punditVerdict:
        'Patience through the 4.4s decoy paid off — stopped play right as the raised arm blocked the cross at 8.8s.',
      posts: [
        {
          handle: '@BlueMoonMCFC',
          displayName: 'Blue Moon Rising',
          badge: 'home',
          text: 'ARM ABOVE HIS HEAD AT 8.8S!! Brilliant live pickup from Stockley Park!',
          likes: '25.1K',
          reposts: '4.4K',
          timeAgo: 'Just now',
        },
      ],
    },
    ifWrong: {
      homeSentiment: 7,
      awaySentiment: 88,
      neutralSentiment: 11,
      headline: 'BLATANT PENALTY BOX HANDBALL MISSED DURING LIVE WATCH!',
      punditVerdict: 'Missed the Frame 440 raised-arm block or failed to issue OFR.',
      posts: [
        {
          handle: '@BlueMoonMCFC',
          displayName: 'Blue Moon Rising',
          badge: 'home',
          text: 'Konate swatted the cross out of the sky above his own head!!',
          likes: '39.4K',
          reposts: '8.7K',
          timeAgo: 'Just now',
        },
      ],
    },
  },
};

// ===========================================================================
// Sequence 3: Clean Shoulder Decoy -> High-Velocity Studs Red Card (12.5s)
// ===========================================================================

const LIVE_3_SEQUENCE: VarIncident = {
  id: 'live-3-reckless-studs',
  index: 903,
  title: 'Live Watch 03 · High-Speed Studs Challenge',
  subtitle: '12.5s midfield sequence: clean shoulder duel decoy at 4.2s before straight-leg studs lunge at 8.3s',
  category: 'red_card',
  difficulty: 'TIGHT',
  competition: 'Live VOR Watch · Premier League',
  stadium: "St James' Park, Newcastle",
  minute: "54'",
  homeTeam: {
    name: 'Newcastle Utd',
    code: 'NEW',
    score: 0,
    kit: {
      primary: '#141414',
      secondary: '#f5f5f5',
      shorts: '#111111',
      socks: '#111111',
      accent: '#d4af37',
      pattern: 'stripes',
    },
  },
  awayTeam: {
    name: 'Tottenham',
    code: 'TOT',
    score: 0,
    kit: {
      primary: '#f8fafc',
      secondary: '#0f172a',
      shorts: '#0f172a',
      socks: '#f8fafc',
      accent: '#38bdf8',
      pattern: 'solid',
    },
  },
  weather: 'drizzle',
  durationSec: 12.5,
  fps: PITCH.FPS,
  defaultFrame: 415,
  onFieldCall: {
    decision: 'YELLOW CARD (RECKLESS)',
    detail: 'Referee cautioned #30 for a late challenge in midfield after a bruising earlier duel.',
    flagStatus: 'NO FLAG',
  },
  commsTranscript: [
    { tLabel: '53:46', speaker: 'AVAR', text: 'Shoulder-to-shoulder at 4.2s is strong and fair — play on.' },
    { tLabel: '53:53', speaker: 'VAR', text: 'Watch #30 closing in at speed across wet turf! Straight leg, elevated studs at 8.3s!' },
    { tLabel: '53:58', speaker: 'RO', text: 'Isolating Frame 415 (t=8.30s) on Low Reverse Cam 4 and Touchline Cam 5.' },
    { tLabel: '54:04', speaker: 'VAR', text: 'Locked knee, high studs above the ankle at high 1.0x closing velocity — Serious Foul Play! Recommending OFR for Red Card!' },
  ],
  toolsEnabled: {
    offsideLines: false,
    boxLineLaser: false,
    goalBylineLaser: false,
    saotSkeleton: false,
    contactMarker: true,
    gltReplay: false,
  },
  focusCenter: [25.0, 0.35, -1.5],
  liveWatch: {
    sequenceId: 'live-3-reckless-studs',
    offenceWindowStartSec: 8.0,
    offenceWindowEndSec: 11.2,
    optimalStopSec: 8.6,
    hasActionableOffence: true,
    decoyEvents: [{ timeSec: 4.2, label: 'Decoy Shoulder-to-Shoulder Duel (Clean)' }],
    broadcastTicker: "LIVE 54' · NEW 0-0 TOT · Physical midfield battle on rain-slick turf...",
  },
  timelineEvents: [
    {
      frame: 210,
      type: 'tackle',
      label: 'Decoy Clean Shoulder Duel',
      pos: [14.2, 0.5, 1.5],
      intensity: 0.7,
      sound: 'slide',
      fx: 'water_spray',
    },
    {
      frame: 415,
      type: 'impact',
      label: 'High-Velocity Locked-Leg Studs Impact (SFP)',
      pos: [25.0, 0.3, -1.5],
      intensity: 1.0,
      sound: 'slide',
      fx: 'shock_ring',
    },
    {
      frame: 480,
      type: 'whistle',
      label: 'Referee Caution Whistle',
      pos: [24.5, 0.1, 2.2],
      intensity: 0.8,
      sound: 'whistle',
    },
  ],
  actors: [
    {
      id: 'live3-att-am',
      name: 'Guimaraes',
      number: 39,
      role: 'attacker',
      team: 'home',
      skinTone: '#d9a78b',
      hairColor: '#27272a',
      hairStyle: 'short',
      bootColor: '#facc15',
      isCaptain: true,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [8.0, 0, 2.0], yaw: -0.1, preset: 'jog', stridePhase: 0 },
        { t: 4.2, pos: [14.0, 0, 1.5], yaw: -0.2, preset: 'shield' },
        { t: 6.5, pos: [19.2, 0, -0.5], yaw: -0.25, preset: 'sprint', stridePhase: 12 },
        { t: 8.1, pos: [24.5, 0, -1.45], yaw: -0.05, preset: 'kickWindup' },
        { t: 8.3, pos: [25.0, 0, -1.5], yaw: 0.4, preset: 'stumble' },
        { t: 8.7, pos: [25.7, 0, -1.0], yaw: 1.4, preset: 'stumble', hipsDrop: 0.28 },
        { t: 9.2, pos: [26.2, 0, -0.6], yaw: 1.9, preset: 'fall', hipsDrop: 0.68 },
        { t: 12.5, pos: [26.4, 0, -0.5], yaw: 2.0, preset: 'fall', hipsDrop: 0.7 },
      ],
    },
    {
      id: 'live3-def-dm',
      name: 'Bentancur',
      number: 30,
      role: 'defender',
      team: 'away',
      skinTone: '#d9a78b',
      hairColor: '#1f1b18',
      hairStyle: 'curly',
      bootColor: '#ffffff',
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [16.5, 0, 3.0], yaw: 2.9, preset: 'jog', stridePhase: 0 },
        { t: 4.2, pos: [14.4, 0, 2.1], yaw: 3.1, preset: 'shield' },
        { t: 6.6, pos: [24.0, 0, -3.6], yaw: 2.7, preset: 'sprint', stridePhase: 10 },
        { t: 7.8, pos: [27.8, 0, -2.2], yaw: 2.95, preset: 'sprint', stridePhase: 16 },
        {
          t: 8.3,
          pos: [25.72, 0, -1.55],
          yaw: 3.04,
          preset: 'lungeTackle',
          hipsDrop: 0.24,
          joints: { rightKneePitch: 0.04, rightHipPitch: 1.28, rightAnklePitch: -0.46, torsoPitch: 0.48 },
        },
        { t: 8.75, pos: [24.8, 0, -1.2], yaw: 2.6, preset: 'lungeTackle', hipsDrop: 0.46 },
        { t: 10.5, pos: [24.6, 0, -1.0], yaw: 1.1, preset: 'armOut' },
        { t: 12.5, pos: [24.4, 0, -0.9], yaw: 0.9, preset: 'armOut' },
      ],
    },
    {
      id: 'live3-att-st',
      name: 'Isak',
      number: 14,
      role: 'attacker',
      team: 'home',
      skinTone: '#9e6b4f',
      hairColor: '#181818',
      hairStyle: 'curly',
      bootColor: '#f43f5e',
      keyframes: [
        { t: 0.0, pos: [22.0, 0, 4.0], yaw: 0.0, preset: 'jog', stridePhase: 0 },
        { t: 8.3, pos: [33.5, 0, 1.5], yaw: -2.4, preset: 'armOut' },
        { t: 12.5, pos: [28.0, 0, 0.5], yaw: -2.9, preset: 'armOut' },
      ],
    },
    {
      id: 'live3-ref',
      name: 'S. Hooper',
      number: 99,
      role: 'referee',
      team: 'official',
      skinTone: '#f1c6a8',
      hairColor: '#52525b',
      hairStyle: 'buzz',
      bootColor: '#111827',
      keyframes: [
        { t: 0.0, pos: [10.0, 0, 6.2], yaw: 0.05, preset: 'refRun', stridePhase: 0 },
        { t: 4.2, pos: [14.5, 0, 5.5], yaw: 0.02, preset: 'refWavePlayOn' },
        { t: 8.3, pos: [23.8, 0, 4.0], yaw: -0.2, preset: 'refRun', stridePhase: 16 },
        { t: 9.6, pos: [24.5, 0, 2.2], yaw: -1.4, preset: 'refWhistle' },
        { t: 11.2, pos: [24.8, 0, 0.8], yaw: -1.5, preset: 'refYellowCard' },
        { t: 12.5, pos: [24.8, 0, 0.8], yaw: -1.5, preset: 'refYellowCard' },
      ],
    },
  ],
  ballKeyframes: [
    { t: 0.0, pos: [8.3, 0.11, 2.0], spinAxis: [0, 0, 1], spinRate: 5 },
    { t: 4.2, pos: [14.2, 0.11, 1.6], spinAxis: [0, 0, 1], spinRate: 9 },
    { t: 6.5, pos: [19.5, 0.11, -0.45], spinAxis: [0, 0, 1], spinRate: 11 },
    { t: 8.3, pos: [25.15, 0.14, -1.3], spinAxis: [1, 0, 0], spinRate: 14 },
    { t: 9.5, pos: [24.2, 0.11, 1.4], spinAxis: [1, 0, 0], spinRate: 7 },
    { t: 12.5, pos: [22.8, 0.11, 3.8], spinAxis: [1, 0, 0], spinRate: 1 },
  ],
  cameras: [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 40,
      basePos: [21.0, 17.0, 31.0],
      targetPos: [24.5, 0.5, -0.8],
      followBall: 0.65,
      lensType: '24mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Midfield High Tactical',
      shortLabel: 'Mid High',
      fov: 28,
      basePos: [25.0, 11.0, 27.0],
      targetPos: [25.0, 0.45, -1.5],
      followBall: 0.1,
      lensType: '70mm Telephoto',
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Goal-End Telephoto',
      shortLabel: 'End Tele',
      fov: 24,
      basePos: [54.0, 3.0, 0.0],
      targetPos: [25.0, 0.4, -1.5],
      followBall: 0.1,
      lensType: '200mm Telephoto',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Shin-Level',
      shortLabel: 'Low Reverse',
      fov: 20,
      basePos: [29.5, 1.0, -10.5],
      targetPos: [25.0, 0.35, -1.5],
      followBall: 0,
      lensType: '135mm Reverse',
      recommended: true,
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Near Touchline Iso',
      shortLabel: 'Touchline',
      fov: 22,
      basePos: [25.0, 1.8, 22.0],
      targetPos: [25.0, 0.45, -1.5],
      followBall: 0.05,
      handheldSway: 0.04,
      lensType: '150mm Touchline Iso',
      recommended: true,
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Overhead Midfield',
      shortLabel: 'Spider Cam',
      fov: 32,
      basePos: [25.0, 14.0, -1.5],
      targetPos: [25.0, 0.3, -1.5],
      followBall: 0.15,
      lensType: '24mm Overhead Rig',
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Far Touchline Rail',
      shortLabel: 'Far Rail',
      fov: 22,
      basePos: [25.0, 1.6, -23.0],
      targetPos: [25.0, 0.4, -1.5],
      followBall: 0,
      lensType: '150mm Far Rail',
    },
  ],
  rulingOptions: [
    {
      id: 'live3-opt-ofr-red',
      label: 'RECOMMEND OFR: RED CARD (SERIOUS FOUL PLAY)',
      sublabel: 'At 1.0x speed and Frame 415 (t=8.3s), locked straight leg drives studs above ankle at high force.',
      actionType: 'RECOMMEND_OFR',
      lawReference: 'IFAB Law 12.3 — Serious Foul Play (Mandatory OFR)',
    },
    {
      id: 'live3-opt-confirm-yellow',
      label: 'CONFIRM ON-FIELD: YELLOW CARD ONLY',
      sublabel: 'Low glancing shin brush with bent knee — reckless caution sufficient.',
      actionType: 'CONFIRM_ON_FIELD',
      lawReference: 'IFAB Law 12.3 — Reckless Caution',
    },
    {
      id: 'live3-opt-factual-red',
      label: 'FACTUAL OVERTURN: DIRECT RED CARD',
      sublabel: 'Upgrade caution to Red Card directly from VOR without monitor check.',
      actionType: 'FACTUAL_OVERTURN',
      lawReference: 'VAR Protocol — Disciplinary Upgrades Require OFR',
    },
  ],
  groundTruth: {
    correctRulingId: 'live3-opt-ofr-red',
    preferredActionType: 'RECOMMEND_OFR',
    summaryTitle: 'RED CARD (SERIOUS FOUL PLAY)',
    technicalExplanation:
      'Ignoring the clean 4.2s shoulder challenge decoy, Bentancur flies across wet turf at Frame 415 (t=8.30s) with a locked straight right leg (0.04 rad) driving elevated studs above the ankle. Both 1.0x real-time velocity and Low Reverse Cam 4 confirm Serious Foul Play requiring an On-Field Review.',
    lawArticle: 'IFAB Law 12.3 (Serious Foul Play)',
    contactFrame: 415,
    keyCameraIds: ['cam4_low_reverse', 'cam5_touchline'],
    needsRealTimeCheck: true,
    spatialTruth: {
      label: 'Law 12 Force & Stud Height',
      measuredValue: 'Locked Knee (0.04 rad) · Studs Above Ankle',
      detail: 'High-velocity straight-leg lunge at Frame 415 endangers opponent safety.',
      focusPoint: [25.0, 0.3, -1.5],
    },
  },
  fanReactions: {
    ifCorrect: {
      homeSentiment: 93,
      awaySentiment: 15,
      neutralSentiment: 89,
      headline: 'LIVE VOR CATCHES HORROR LUNGE — STRAIGHT RED AFTER OFR!',
      punditVerdict:
        'Didn’t flinch at the 4.2s fair shoulder duel, then nailed the 8.3s straight-leg studs lunge in live time.',
      posts: [
        {
          handle: '@ToonArmyGlobal',
          displayName: 'Geordie Faithfuls',
          badge: 'home',
          text: 'LOCKED STRAIGHT LEG AT FULL SPEED!! Textbook OFR from Stockley Park!',
          likes: '28.5K',
          reposts: '5.2K',
          timeAgo: 'Just now',
        },
      ],
    },
    ifWrong: {
      homeSentiment: 6,
      awaySentiment: 84,
      neutralSentiment: 12,
      headline: 'DANGEROUS STUDS-UP CHALLENGE ESCAPES RED CARD!',
      punditVerdict: 'Missed the Frame 415 straight-leg lunge or wrong OFR protocol.',
      posts: [
        {
          handle: '@ToonArmyGlobal',
          displayName: 'Geordie Faithfuls',
          badge: 'home',
          text: 'How did Bentancur stay on the pitch after that straight-leg lunge at 8.3s?!',
          likes: '41.2K',
          reposts: '9.4K',
          timeAgo: 'Just now',
        },
      ],
    },
  },
};

// ===========================================================================
// Sequence 4: Clean Tackle & Tight Onside Goal — Hold Nerve / Confirm (12.0s)
// ===========================================================================

const LIVE4_ATTACKER: ActorConfig = {
  id: 'live4-att-st',
  name: 'Welbeck',
  number: 18,
  role: 'attacker',
  team: 'home',
  skinTone: '#7c4d30',
  hairColor: '#161616',
  hairStyle: 'buzz',
  bootColor: '#f43f5e',
  isCaptain: true,
  isKeySubject: true,
  keyframes: [
    { t: 0.0, pos: [20.0, 0, 2.5], yaw: -0.05, preset: 'jog', stridePhase: 0 },
    { t: 4.6, pos: [30.5, 0, 1.8], yaw: -0.04, preset: 'jog', stridePhase: 9 },
    { t: 6.8, pos: [35.4, 0, 1.5], yaw: -0.02, preset: 'sprint', stridePhase: 16 },
    {
      t: 7.9,
      pos: [38.92, 0, 1.35],
      yaw: 0.0,
      preset: 'sprint',
      hipsDrop: 0.06,
      joints: {
        torsoPitch: 0.28,
        leftHipPitch: 0.36,
        leftKneePitch: 0.64,
        rightHipPitch: -0.34,
        rightKneePitch: 0.38,
      },
    },
    { t: 9.25, pos: [45.2, 0, 0.3], yaw: -0.1, preset: 'kickWindup' },
    { t: 9.42, pos: [45.8, 0, 0.18], yaw: -0.12, preset: 'kickStrike' },
    { t: 9.75, pos: [46.8, 0, 0.0], yaw: -0.1, preset: 'kickFollow' },
    { t: 10.6, pos: [49.0, 0, -1.8], yaw: -0.5, preset: 'celebrate' },
    { t: 12.0, pos: [50.4, 0, -3.4], yaw: -0.85, preset: 'celebrate' },
  ],
};

const LIVE4_DEFENDER: ActorConfig = {
  id: 'live4-def-cb',
  name: 'Konsa',
  number: 4,
  role: 'defender',
  team: 'away',
  skinTone: '#6f4632',
  hairColor: '#161616',
  hairStyle: 'fade',
  bootColor: '#f59e0b',
  isKeySubject: true,
  keyframes: [
    { t: 0.0, pos: [29.0, 0, -1.6], yaw: 3.1, preset: 'jog', stridePhase: 0 },
    { t: 4.6, pos: [34.0, 0, -1.55], yaw: 0.2, preset: 'jog', stridePhase: 8 },
    { t: 7.0, pos: [37.4, 0, -1.5], yaw: 0.0, preset: 'sprint', stridePhase: 14 },
    {
      t: 7.9,
      pos: [38.94, 0, -1.45],
      yaw: 0.0,
      preset: 'sprint',
      hipsDrop: 0.04,
      joints: {
        torsoPitch: 0.14,
        leftHipPitch: -0.3,
        leftKneePitch: 0.22,
        rightHipPitch: 0.46,
        rightKneePitch: 0.12,
      },
    },
    { t: 9.4, pos: [44.6, 0, -0.7], yaw: 0.15, preset: 'sprint', stridePhase: 24 },
    { t: 10.6, pos: [47.2, 0, -0.5], yaw: 0.2, preset: 'idle' },
    { t: 12.0, pos: [48.0, 0, -0.4], yaw: 0.2, preset: 'idle' },
  ],
};

const LIVE4_OFFSIDE_TRUTH = computeOffsideTruthAtTime(LIVE4_ATTACKER, LIVE4_DEFENDER, 7.9);

const LIVE_4_SEQUENCE: VarIncident = {
  id: 'live-4-clean-goal-hold',
  index: 904,
  title: 'Live Watch 04 · Clean Tackle & Onside Finish',
  subtitle: '12.0s clean buildup with firm ball-winning tackle at 4.6s and tight onside finish — hold nerve!',
  category: 'offside',
  difficulty: 'TIGHT',
  competition: 'Live VOR Watch · Premier League',
  stadium: 'Amex Stadium, Falmer',
  minute: "84'",
  homeTeam: {
    name: 'Brighton',
    code: 'BHA',
    score: 1,
    kit: {
      primary: '#0057b8',
      secondary: '#ffffff',
      shorts: '#ffffff',
      socks: '#0057b8',
      accent: '#facc15',
      pattern: 'stripes',
    },
  },
  awayTeam: {
    name: 'Aston Villa',
    code: 'AVL',
    score: 1,
    kit: {
      primary: '#670e36',
      secondary: '#95bfe5',
      shorts: '#f4f6fa',
      socks: '#95bfe5',
      accent: '#95bfe5',
      pattern: 'sleeves',
    },
  },
  weather: 'clear',
  durationSec: 12.0,
  fps: PITCH.FPS,
  defaultFrame: 395,
  onFieldCall: {
    decision: 'GOAL AWARDED',
    detail: 'Referee waved play on after clean midfield win; AR kept flag down on tight onside finish.',
    flagStatus: 'FLAG DOWN',
  },
  commsTranscript: [
    { tLabel: '83:51', speaker: 'AVAR', text: 'Midfield lunge at 4.6s wins the ball cleanly first — zero foul.' },
    { tLabel: '83:57', speaker: 'VAR', text: 'Tight counter run at 7.9s — checking silent offside line...' },
    {
      tLabel: '84:02',
      speaker: 'VAR',
      text: `Attacker #18 is +${Math.abs(LIVE4_OFFSIDE_TRUTH.marginCm).toFixed(1)} cm ONSIDE! Clean APP, clean goal — confirming Goal Awarded!`,
    },
  ],
  toolsEnabled: {
    offsideLines: true,
    boxLineLaser: false,
    goalBylineLaser: false,
    saotSkeleton: true,
    contactMarker: true,
    gltReplay: false,
  },
  lineOverlayType: 'offside_plane',
  focusCenter: [LIVE4_OFFSIDE_TRUTH.defenderLineX, 0.9, 0.0],
  liveWatch: {
    sequenceId: 'live-4-clean-goal-hold',
    offenceWindowStartSec: 7.6,
    offenceWindowEndSec: 10.6,
    optimalStopSec: 8.1,
    hasActionableOffence: false,
    decoyEvents: [{ timeSec: 4.6, label: 'Committed Ball-Winning Lunge (Clean)' }],
    broadcastTicker: "LIVE 84' · BHA 1-1 AVL · Fast transition accelerating down the right channel...",
  },
  timelineEvents: [
    {
      frame: 230,
      type: 'tackle',
      label: 'Clean Ball-Winning Midfield Lunge',
      pos: [22.8, 0.12, 2.2],
      intensity: 0.85,
      sound: 'slide',
      fx: 'turf_divot',
    },
    {
      frame: 395,
      type: 'kick',
      label: 'Through-Ball Release (+Onside)',
      pos: [31.2, 0.12, 0.5],
      intensity: 0.92,
      sound: 'kick',
      fx: 'chalk_dust',
    },
    {
      frame: 471,
      type: 'kick',
      label: 'Clean Finish Across Keeper',
      pos: [45.9, 0.14, 0.18],
      intensity: 0.95,
      sound: 'kick',
      fx: 'turf_divot',
    },
    {
      frame: 495,
      type: 'goal',
      label: 'Ball Enters Goal Net',
      pos: [53.4, 0.3, -1.4],
      intensity: 1.0,
      sound: 'net',
      fx: 'shock_ring',
    },
  ],
  actors: [
    LIVE4_ATTACKER,
    LIVE4_DEFENDER,
    {
      id: 'live4-att-dm',
      name: 'Baleba',
      number: 20,
      role: 'attacker',
      team: 'home',
      skinTone: '#6b4226',
      hairColor: '#18181b',
      hairStyle: 'curly',
      bootColor: '#facc15',
      keyframes: [
        { t: 0.0, pos: [14.0, 0, 3.8], yaw: -0.25, preset: 'sprint', stridePhase: 0 },
        { t: 4.2, pos: [21.2, 0, 2.8], yaw: -0.3, preset: 'sprint', stridePhase: 9 },
        {
          t: 4.6,
          pos: [22.4, 0, 2.25],
          yaw: -0.25,
          preset: 'lungeTackle',
          hipsDrop: 0.35,
          joints: { rightHipPitch: 1.04, rightKneePitch: 0.36, rightAnklePitch: 0.14 },
        },
        { t: 5.2, pos: [24.2, 0, 1.8], yaw: -0.15, preset: 'jog', stridePhase: 12 },
        { t: 7.72, pos: [30.7, 0, 0.6], yaw: -0.05, preset: 'kickWindup' },
        { t: 7.9, pos: [31.1, 0, 0.5], yaw: -0.05, preset: 'kickStrike' },
        { t: 8.3, pos: [32.1, 0, 0.4], yaw: -0.04, preset: 'kickFollow' },
        { t: 10.6, pos: [38.8, 0, -0.5], yaw: 0.0, preset: 'celebrate' },
        { t: 12.0, pos: [41.0, 0, -1.0], yaw: 0.0, preset: 'celebrate' },
      ],
    },
    {
      id: 'live4-def-cm',
      name: 'McGinn',
      number: 7,
      role: 'defender',
      team: 'away',
      skinTone: '#f1c6a8',
      hairColor: '#52525b',
      hairStyle: 'short',
      bootColor: '#38bdf8',
      isCaptain: true,
      keyframes: [
        { t: 0.0, pos: [26.5, 0, 1.5], yaw: 2.9, preset: 'jog', stridePhase: 0 },
        { t: 4.6, pos: [23.1, 0, 2.0], yaw: 2.85, preset: 'kickWindup' },
        { t: 5.0, pos: [22.9, 0, 2.4], yaw: 2.5, preset: 'stumble', hipsDrop: 0.3 },
        { t: 5.6, pos: [22.6, 0, 2.7], yaw: 2.3, preset: 'fall', hipsDrop: 0.65 },
        { t: 8.5, pos: [24.0, 0, 2.5], yaw: 0.6, preset: 'armOut' },
        { t: 12.0, pos: [28.0, 0, 2.0], yaw: 0.2, preset: 'idle' },
      ],
    },
    {
      id: 'live4-gk',
      name: 'Martinez',
      number: 23,
      role: 'goalkeeper',
      team: 'away',
      skinTone: '#d8ad8a',
      hairColor: '#1b1b1b',
      hairStyle: 'slick',
      bootColor: '#38bdf8',
      glovesColor: '#a3e635',
      keyframes: [
        { t: 0.0, pos: [49.8, 0, 0.0], yaw: Math.PI, preset: 'idle' },
        { t: 7.9, pos: [50.4, 0, 0.1], yaw: Math.PI, preset: 'idle' },
        { t: 9.25, pos: [49.6, 0, 0.0], yaw: 3.1, preset: 'shield' },
        { t: 9.8, pos: [50.0, 0, -1.0], yaw: 3.0, preset: 'diveRight', hipsDrop: 0.56 },
        { t: 10.6, pos: [50.2, 0, -1.3], yaw: 2.9, preset: 'fall', hipsDrop: 0.7 },
        { t: 12.0, pos: [50.3, 0, -1.0], yaw: 2.95, preset: 'idle' },
      ],
    },
    {
      id: 'live4-ar',
      name: 'AR2 Official',
      number: 0,
      role: 'assistant',
      team: 'official',
      skinTone: '#ecc4a5',
      hairColor: '#3a2c22',
      hairStyle: 'short',
      bootColor: '#111111',
      keyframes: [
        { t: 0.0, pos: [29.0, 0, -34.4], yaw: 1.57, preset: 'refRun', stridePhase: 0 },
        { t: 7.9, pos: [38.9, 0, -34.4], yaw: 1.57, preset: 'idle' },
        { t: 10.5, pos: [45.5, 0, -34.4], yaw: 1.57, preset: 'refRun', stridePhase: 6 },
        { t: 12.0, pos: [47.5, 0, -34.4], yaw: 1.57, preset: 'idle' },
      ],
    },
    {
      id: 'live4-ref',
      name: 'C. Pawson',
      number: 99,
      role: 'referee',
      team: 'official',
      skinTone: '#8d5524',
      hairColor: '#18181b',
      hairStyle: 'buzz',
      bootColor: '#111827',
      keyframes: [
        { t: 0.0, pos: [14.0, 0, -2.5], yaw: 0.1, preset: 'refRun', stridePhase: 0 },
        { t: 4.6, pos: [20.5, 0, -1.0], yaw: 0.25, preset: 'refWavePlayOn' },
        { t: 7.9, pos: [28.0, 0, -2.0], yaw: 0.05, preset: 'refRun', stridePhase: 14 },
        { t: 10.2, pos: [38.2, 0, -2.2], yaw: 0.0, preset: 'refWhistle' },
        { t: 12.0, pos: [39.5, 0, -2.0], yaw: -0.1, preset: 'refPointSpot' },
      ],
    },
  ],
  ballKeyframes: [
    { t: 0.0, pos: [25.8, 0.11, 1.5], spinAxis: [0, 0, 1], spinRate: 5 },
    { t: 4.6, pos: [22.8, 0.12, 2.2], spinAxis: [0, 1, 0], spinRate: 14 },
    { t: 6.2, pos: [27.5, 0.11, 1.1], spinAxis: [0, 0, 1], spinRate: 9 },
    { t: 7.9, pos: [31.25, 0.12, 0.5], spinAxis: [0, 1, 0], spinRate: 16 },
    { t: 9.42, pos: [45.95, 0.14, 0.18], spinAxis: [0, 1, 0], spinRate: 22 },
    { t: 9.95, pos: [53.4, 0.3, -1.4], spinAxis: [0, 1, 0], spinRate: 16 },
    { t: 10.6, pos: [53.9, 0.11, -1.5], spinAxis: [0, 0, 1], spinRate: 0 },
    { t: 12.0, pos: [53.9, 0.11, -1.5], spinAxis: [0, 0, 1], spinRate: 0 },
  ],
  cameras: [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 38,
      basePos: [25.0, 17.0, 34.0],
      targetPos: [32.0, 0.9, 0.5],
      followBall: 0.72,
      lensType: '24mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Offside Rail (Perpendicular)',
      shortLabel: 'Offside Rail',
      fov: 19,
      basePos: [LIVE4_OFFSIDE_TRUTH.defenderLineX, 3.0, 26.5],
      targetPos: [LIVE4_OFFSIDE_TRUTH.defenderLineX, 0.95, 0.0],
      followBall: 0,
      lensType: '135mm Calibrated Rail',
      recommended: true,
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Behind Goal Net Cam',
      shortLabel: 'Behind Goal',
      fov: 34,
      basePos: [56.5, 2.5, 0.0],
      targetPos: [42.0, 0.9, 0.0],
      followBall: 0.2,
      lensType: '35mm Goal Net Cam',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse APP Tackle',
      shortLabel: 'Low Reverse',
      fov: 24,
      basePos: [28.0, 1.4, -8.5],
      targetPos: [22.8, 0.35, 2.2],
      followBall: 0.08,
      handheldSway: 0.06,
      lensType: '120mm Pitchside Reverse',
      recommended: true,
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Touchline Steadicam',
      shortLabel: 'Touchline',
      fov: 28,
      basePos: [32.0, 1.8, 22.0],
      targetPos: [36.0, 0.8, 0.5],
      followBall: 0.4,
      handheldSway: 0.1,
      lensType: '50mm Steadicam',
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Tactical Skycam',
      shortLabel: 'Spider Cam',
      fov: 34,
      basePos: [LIVE4_OFFSIDE_TRUTH.defenderLineX, 16.5, 0.5],
      targetPos: [LIVE4_OFFSIDE_TRUTH.defenderLineX, 0.4, 0.0],
      followBall: 0.15,
      lensType: '24mm Overhead Rig',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Far-Side Offside Rail',
      shortLabel: 'Far Rail',
      fov: 20,
      basePos: [LIVE4_OFFSIDE_TRUTH.defenderLineX, 1.9, -24.0],
      targetPos: [LIVE4_OFFSIDE_TRUTH.defenderLineX, 0.95, 0.0],
      followBall: 0,
      lensType: '135mm Far Rail',
    },
  ],
  rulingOptions: [
    {
      id: 'live4-opt-confirm-goal',
      label: 'CONFIRM ON-FIELD: GOAL STANDS (CLEAN APP & ONSIDE)',
      sublabel: `Clean midfield ball win at 4.6s AND striker #18 is +${Math.abs(LIVE4_OFFSIDE_TRUTH.marginCm).toFixed(1)} cm onside at Frame 395.`,
      actionType: 'CONFIRM_ON_FIELD',
      lawReference: 'IFAB Law 11 & Law 12 — Clean Goal Confirmed',
    },
    {
      id: 'live4-opt-ofr-foul',
      label: 'RECOMMEND OFR: GOAL DISALLOWED (APP FOUL)',
      sublabel: 'Send referee to monitor for midfield lunge at t=4.6s.',
      actionType: 'RECOMMEND_OFR',
      lawReference: 'IFAB Law 12 — Clean Ball-Winning Tackle',
    },
    {
      id: 'live4-opt-factual-offside',
      label: 'FACTUAL OVERTURN: GOAL DISALLOWED (OFFSIDE)',
      sublabel: 'Disallow goal for offside at Frame 395 through-ball.',
      actionType: 'FACTUAL_OVERTURN',
      lawReference: 'IFAB Law 11 — Striker Clearly Onside',
    },
  ],
  groundTruth: {
    correctRulingId: 'live4-opt-confirm-goal',
    preferredActionType: 'CONFIRM_ON_FIELD',
    summaryTitle: `GOAL STANDS — CLEAN APP & +${Math.abs(LIVE4_OFFSIDE_TRUTH.marginCm).toFixed(1)} CM ONSIDE`,
    technicalExplanation: `Both potential VAR triggers are completely clean: at t=4.6s, Baleba wins the ball cleanly first in midfield; at Frame 395 (t=7.90s), ${LIVE4_ATTACKER.name} (${LIVE4_OFFSIDE_TRUTH.attackerBodyPart}, X=${LIVE4_OFFSIDE_TRUTH.attackerLineX.toFixed(3)}m) is +${Math.abs(LIVE4_OFFSIDE_TRUTH.marginCm).toFixed(1)} cm ONSIDE behind ${LIVE4_DEFENDER.name} (${LIVE4_OFFSIDE_TRUTH.defenderBodyPart}, X=${LIVE4_OFFSIDE_TRUTH.defenderLineX.toFixed(3)}m). Either holding nerve without stopping play OR confirming the on-field goal cleanly preserves match flow.`,
    lawArticle: 'IFAB Law 11.1 & Law 12 (Clean Goal Confirmation)',
    kickFrame: 395,
    contactFrame: 230,
    keyCameraIds: ['cam2_offside', 'cam4_low_reverse', 'cam6_spider'],
    needsRealTimeCheck: false,
    offsideTruth: LIVE4_OFFSIDE_TRUTH,
  },
  fanReactions: {
    ifCorrect: {
      homeSentiment: 95,
      awaySentiment: 20,
      neutralSentiment: 92,
      headline: 'ELITE VAR RESTRAINT: CLEAN GOAL CONFIRMED WITH ZERO NEEDLESS DELAY!',
      punditVerdict:
        'Resisting the 4.6s tackle illusion and verifying the clean onside run kept the spectacle flowing cleanly.',
      posts: [
        {
          handle: '@SeagullsHQ',
          displayName: 'Albion Watch',
          badge: 'home',
          text: 'Baleba won the ball clean and Welbeck timed his run to perfection! Smooth Stockley Park check!',
          likes: '21.9K',
          reposts: '3.6K',
          timeAgo: 'Just now',
        },
      ],
    },
    ifWrong: {
      homeSentiment: 5,
      awaySentiment: 86,
      neutralSentiment: 10,
      headline: 'NEEDLESS INTERVENTION: LEGAL GOAL CHALKED OFF!',
      punditVerdict: 'Disallowing a clean goal where both tackle and offside line were legal.',
      posts: [
        {
          handle: '@SeagullsHQ',
          displayName: 'Albion Watch',
          badge: 'home',
          text: 'How on earth did VAR chalk off a goal where we won the ball cleanly and stayed onside?!',
          likes: '45.8K',
          reposts: '10.6K',
          timeAgo: 'Just now',
        },
      ],
    },
  },
};

export const LIVE_WATCH_SEQUENCES: VarIncident[] = [
  LIVE_1_SEQUENCE,
  LIVE_2_SEQUENCE,
  LIVE_3_SEQUENCE,
  LIVE_4_SEQUENCE,
];

// ===========================================================================
// Live Watch Reaction Timing & Combined Score Evaluator
// ===========================================================================

export function evaluateLiveWatchTiming(
  incident: VarIncident,
  stoppedPlay: boolean,
  stopTimeSec: number | null,
  verdict: EvaluatedVerdict
): LiveWatchEvaluation {
  const cfg = incident.liveWatch ?? {
    sequenceId: incident.id,
    offenceWindowStartSec: Math.max(0, incident.defaultFrame / (incident.fps || 50) - 0.3),
    offenceWindowEndSec: incident.durationSec,
    optimalStopSec: incident.defaultFrame / (incident.fps || 50),
    hasActionableOffence: true,
    broadcastTicker: incident.title,
  };

  const reactionDeltaSec =
    stopTimeSec !== null
      ? Math.round((stopTimeSec - cfg.optimalStopSec) * 100) / 100
      : null;

  let timingGrade: LiveWatchEvaluation['timingGrade'];
  let timingScore: number;
  let timingNote: string;

  if (!cfg.hasActionableOffence) {
    // Clean goal sequence: holding nerve until end OR stopping cleanly in check window to confirm
    if (!stoppedPlay || stopTimeSec === null) {
      timingGrade = 'CLEAN_HOLD';
      timingScore = 100;
      timingNote =
        'Held nerve through the decoy tackle & tight run — zero unnecessary stoppage on a completely clean goal.';
    } else if (
      stopTimeSec >= cfg.offenceWindowStartSec &&
      stopTimeSec <= cfg.offenceWindowEndSec
    ) {
      timingGrade = 'GOOD';
      timingScore = verdict.isDecisionCorrect ? 88 : 62;
      timingNote = `Triggered a silent verification check at ${stopTimeSec.toFixed(1)}s during the tight finish window and ${
        verdict.isDecisionCorrect ? 'confirmed the legal goal.' : 'misruled the clean play.'
      }`;
    } else if (stopTimeSec < cfg.offenceWindowStartSec) {
      timingGrade = 'EARLY';
      timingScore = 52;
      timingNote = `Stopped play prematurely at ${stopTimeSec.toFixed(1)}s on a clean buildup decoy — let play continue until a clear threshold breach.`;
    } else {
      timingGrade = 'LATE';
      timingScore = 70;
      timingNote = `Triggered late stop at ${stopTimeSec.toFixed(1)}s after the clean finish had already concluded.`;
    }
  } else {
    // Actionable VAR offence sequence
    if (!stoppedPlay || stopTimeSec === null) {
      timingGrade = 'MISSED';
      timingScore = 15;
      timingNote = `Missed the actionable VAR window (${cfg.offenceWindowStartSec.toFixed(1)}s–${cfg.offenceWindowEndSec.toFixed(1)}s) — play continued without intervention.`;
    } else if (stopTimeSec < cfg.offenceWindowStartSec) {
      const earlyDiff = cfg.offenceWindowStartSec - stopTimeSec;
      timingGrade = 'EARLY';
      timingScore = Math.max(25, Math.round(62 - earlyDiff * 10));
      timingNote = `False alarm at ${stopTimeSec.toFixed(1)}s (${earlyDiff.toFixed(1)}s before the ${cfg.offenceWindowStartSec.toFixed(1)}s offence window).`;
    } else if (stopTimeSec > cfg.offenceWindowEndSec) {
      const lateDiff = stopTimeSec - cfg.offenceWindowEndSec;
      timingGrade = 'LATE';
      timingScore = Math.max(40, Math.round(74 - lateDiff * 14));
      timingNote = `Late intervention at ${stopTimeSec.toFixed(1)}s (${lateDiff.toFixed(1)}s past peak window — risk of missed restart delay).`;
    } else {
      const absDelta = Math.abs(stopTimeSec - cfg.optimalStopSec);
      if (absDelta <= 0.65) {
        timingGrade = 'INSTANT';
        timingScore = Math.round(100 - absDelta * 10);
        const signedDelta = stopTimeSec - cfg.optimalStopSec;
        timingNote = `Razor-sharp Stockley Park reflex at ${stopTimeSec.toFixed(1)}s (Δ${signedDelta >= 0 ? '+' : ''}${signedDelta.toFixed(2)}s vs optimal trigger).`;
      } else {
        timingGrade = 'GOOD';
        timingScore = Math.max(78, Math.round(93 - (absDelta - 0.65) * 6));
        timingNote = `Solid live intervention at ${stopTimeSec.toFixed(1)}s inside the active offence window (${cfg.offenceWindowStartSec.toFixed(1)}s–${cfg.offenceWindowEndSec.toFixed(1)}s).`;
      }
    }
  }

  const combinedScore = Math.max(
    0,
    Math.min(100, Math.round(verdict.totalScore * 0.65 + timingScore * 0.35))
  );

  return {
    sequenceId: cfg.sequenceId,
    stoppedPlay,
    stopTimeSec,
    reactionDeltaSec,
    timingGrade,
    timingScore,
    timingNote,
    combinedScore,
  };
}
