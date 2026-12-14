import { BlitzCategoryFilter } from '../types/ui';
import {
  ActorConfig,
  BallKeyframe,
  CameraPreset,
  HairStyleName,
  KitStyle,
  PITCH,
  RulingOption,
  TimelineEvent,
  VarCategory,
  VarIncident,
  WeatherCondition,
} from '../types/var';
import { BodyLandmarkPart, getActorLandmarkAtTime } from './poseInterpolator';

// ---------------------------------------------------------------------------
// Deterministic Seeded PRNG (mulberry32)
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function (): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface ClubPlayerProfile {
  name: string;
  number: number;
  skinTone: string;
  hairColor: string;
  hairStyle: HairStyleName;
  bootColor: string;
  isCaptain?: boolean;
}

interface ClubPreset {
  name: string;
  code: string;
  stadium: string;
  colorGroup: string;
  fanHandle: string;
  fanDisplay: string;
  kit: KitStyle;
  st: ClubPlayerProfile;
  am: ClubPlayerProfile;
  wg: ClubPlayerProfile;
  cb: ClubPlayerProfile;
  fb: ClubPlayerProfile;
  dm: ClubPlayerProfile;
  gk: ClubPlayerProfile & { glovesColor: string };
}

const CLUB_POOL: readonly ClubPreset[] = [
  {
    name: 'Arsenal',
    code: 'ARS',
    stadium: 'Emirates Stadium, London',
    colorGroup: 'red',
    fanHandle: '@NorthBankDaily',
    fanDisplay: 'North Bank Daily',
    kit: {
      primary: '#dc2626',
      secondary: '#ffffff',
      shorts: '#ffffff',
      socks: '#dc2626',
      accent: '#facc15',
      pattern: 'sleeves',
    },
    st: { name: 'Havertz', number: 29, skinTone: '#ecc4a5', hairColor: '#48382b', hairStyle: 'short', bootColor: '#facc15' },
    am: { name: 'Odegaard', number: 8, skinTone: '#f1c6a8', hairColor: '#d4a359', hairStyle: 'slick', bootColor: '#f8fafc', isCaptain: true },
    wg: { name: 'Saka', number: 7, skinTone: '#6f4632', hairColor: '#18181b', hairStyle: 'fade', bootColor: '#38bdf8' },
    cb: { name: 'Saliba', number: 2, skinTone: '#8d5524', hairColor: '#18181b', hairStyle: 'buzz', bootColor: '#ffffff' },
    fb: { name: 'Timber', number: 12, skinTone: '#9e6b4f', hairColor: '#161616', hairStyle: 'fade', bootColor: '#f43f5e' },
    dm: { name: 'Rice', number: 41, skinTone: '#f1ccb0', hairColor: '#3a2a1d', hairStyle: 'short', bootColor: '#f8fafc' },
    gk: { name: 'Raya', number: 22, skinTone: '#e8c1a3', hairColor: '#27272a', hairStyle: 'short', bootColor: '#38bdf8', glovesColor: '#facc15' },
  },
  {
    name: 'Chelsea',
    code: 'CHE',
    stadium: 'Stamford Bridge, London',
    colorGroup: 'blue',
    fanHandle: '@ShedEndBlue',
    fanDisplay: 'Shed End Blue',
    kit: {
      primary: '#1d4ed8',
      secondary: '#ffffff',
      shorts: '#1d4ed8',
      socks: '#ffffff',
      accent: '#facc15',
      pattern: 'solid',
    },
    st: { name: 'Jackson', number: 15, skinTone: '#6b4226', hairColor: '#18181b', hairStyle: 'curly', bootColor: '#facc15' },
    am: { name: 'Palmer', number: 20, skinTone: '#deb494', hairColor: '#3f3f46', hairStyle: 'fade', bootColor: '#ffffff' },
    wg: { name: 'Neto', number: 7, skinTone: '#c68d68', hairColor: '#1f1b18', hairStyle: 'short', bootColor: '#f43f5e' },
    cb: { name: 'Colwill', number: 6, skinTone: '#b47b56', hairColor: '#18181b', hairStyle: 'fade', bootColor: '#111827' },
    fb: { name: 'James', number: 24, skinTone: '#8d5524', hairColor: '#18181b', hairStyle: 'buzz', bootColor: '#38bdf8', isCaptain: true },
    dm: { name: 'Caicedo', number: 25, skinTone: '#7c4d30', hairColor: '#161616', hairStyle: 'curly', bootColor: '#f97316' },
    gk: { name: 'Sanchez', number: 1, skinTone: '#b47b56', hairColor: '#18181b', hairStyle: 'buzz', bootColor: '#f97316', glovesColor: '#a3e635' },
  },
  {
    name: 'Man City',
    code: 'MCI',
    stadium: 'Etihad Stadium, Manchester',
    colorGroup: 'sky',
    fanHandle: '@BlueMoonMCFC',
    fanDisplay: 'Blue Moon Rising',
    kit: {
      primary: '#38bdf8',
      secondary: '#ffffff',
      shorts: '#ffffff',
      socks: '#38bdf8',
      accent: '#0f172a',
      pattern: 'solid',
    },
    st: { name: 'Haaland', number: 9, skinTone: '#fde0c8', hairColor: '#eab308', hairStyle: 'ponytail', bootColor: '#38bdf8' },
    am: { name: 'Foden', number: 47, skinTone: '#f1c6a8', hairColor: '#27272a', hairStyle: 'fade', bootColor: '#ffffff' },
    wg: { name: 'Doku', number: 11, skinTone: '#6b4226', hairColor: '#18181b', hairStyle: 'curly', bootColor: '#facc15' },
    cb: { name: 'Dias', number: 3, skinTone: '#deb494', hairColor: '#1f1b18', hairStyle: 'short', bootColor: '#22d3ee', isCaptain: true },
    fb: { name: 'Gvardiol', number: 24, skinTone: '#e6c0a2', hairColor: '#2b221b', hairStyle: 'short', bootColor: '#f97316' },
    dm: { name: 'Rodri', number: 16, skinTone: '#ecc4a5', hairColor: '#27272a', hairStyle: 'short', bootColor: '#ffffff' },
    gk: { name: 'Ederson', number: 31, skinTone: '#d3a581', hairColor: '#191919', hairStyle: 'buzz', bootColor: '#a3e635', glovesColor: '#f97316' },
  },
  {
    name: 'Tottenham',
    code: 'TOT',
    stadium: 'Tottenham Hotspur Stadium',
    colorGroup: 'white',
    fanHandle: '@LilywhiteLane',
    fanDisplay: 'Lilywhite Lane',
    kit: {
      primary: '#f8fafc',
      secondary: '#0f172a',
      shorts: '#0f172a',
      socks: '#f8fafc',
      accent: '#38bdf8',
      pattern: 'solid',
    },
    st: { name: 'Solanke', number: 19, skinTone: '#7c4d30', hairColor: '#18181b', hairStyle: 'curly', bootColor: '#facc15' },
    am: { name: 'Maddison', number: 10, skinTone: '#f1c6a8', hairColor: '#52525b', hairStyle: 'fade', bootColor: '#ffffff' },
    wg: { name: 'Son', number: 7, skinTone: '#e8c1a0', hairColor: '#161616', hairStyle: 'slick', bootColor: '#f43f5e', isCaptain: true },
    cb: { name: 'Romero', number: 17, skinTone: '#d9a78b', hairColor: '#27272a', hairStyle: 'short', bootColor: '#06b6d4' },
    fb: { name: 'Porro', number: 23, skinTone: '#d9a78b', hairColor: '#27272a', hairStyle: 'slick', bootColor: '#f97316' },
    dm: { name: 'Bentancur', number: 30, skinTone: '#d9a78b', hairColor: '#1f1b18', hairStyle: 'curly', bootColor: '#ffffff' },
    gk: { name: 'Vicario', number: 1, skinTone: '#f1c6a8', hairColor: '#27272a', hairStyle: 'short', bootColor: '#38bdf8', glovesColor: '#facc15' },
  },
  {
    name: 'Liverpool',
    code: 'LIV',
    stadium: 'Anfield, Liverpool',
    colorGroup: 'red',
    fanHandle: '@KopEndCentral',
    fanDisplay: 'Kopite Central',
    kit: {
      primary: '#b91c1c',
      secondary: '#ffffff',
      shorts: '#b91c1c',
      socks: '#b91c1c',
      accent: '#facc15',
      pattern: 'solid',
    },
    st: { name: 'Nunez', number: 9, skinTone: '#d9b18f', hairColor: '#1c1c1c', hairStyle: 'ponytail', bootColor: '#ffffff' },
    am: { name: 'Szoboszlai', number: 8, skinTone: '#ecc4a5', hairColor: '#3a2a1d', hairStyle: 'slick', bootColor: '#f43f5e' },
    wg: { name: 'Salah', number: 11, skinTone: '#a16b47', hairColor: '#18181b', hairStyle: 'curly', bootColor: '#facc15' },
    cb: { name: 'Van Dijk', number: 4, skinTone: '#b47b56', hairColor: '#18181b', hairStyle: 'ponytail', bootColor: '#38bdf8', isCaptain: true },
    fb: { name: 'Alexander-Arnold', number: 66, skinTone: '#9e6b4f', hairColor: '#161616', hairStyle: 'short', bootColor: '#ef4444' },
    dm: { name: 'Gravenberch', number: 38, skinTone: '#8d5524', hairColor: '#18181b', hairStyle: 'fade', bootColor: '#f8fafc' },
    gk: { name: 'Alisson', number: 1, skinTone: '#d9a78b', hairColor: '#27272a', hairStyle: 'short', bootColor: '#22d3ee', glovesColor: '#f97316' },
  },
  {
    name: 'Aston Villa',
    code: 'AVL',
    stadium: 'Villa Park, Birmingham',
    colorGroup: 'claret',
    fanHandle: '@HolteEndVoice',
    fanDisplay: 'Holte End Voice',
    kit: {
      primary: '#670e36',
      secondary: '#95bfe5',
      shorts: '#f4f6fa',
      socks: '#95bfe5',
      accent: '#95bfe5',
      pattern: 'sleeves',
    },
    st: { name: 'Watkins', number: 11, skinTone: '#9e6b4f', hairColor: '#161616', hairStyle: 'buzz', bootColor: '#facc15' },
    am: { name: 'Rogers', number: 27, skinTone: '#b47b56', hairColor: '#18181b', hairStyle: 'fade', bootColor: '#38bdf8' },
    wg: { name: 'Bailey', number: 31, skinTone: '#7c4d30', hairColor: '#18181b', hairStyle: 'curly', bootColor: '#f43f5e' },
    cb: { name: 'Konsa', number: 4, skinTone: '#6f4632', hairColor: '#161616', hairStyle: 'fade', bootColor: '#f59e0b' },
    fb: { name: 'Cash', number: 2, skinTone: '#f1ccb0', hairColor: '#48382b', hairStyle: 'slick', bootColor: '#ffffff' },
    dm: { name: 'McGinn', number: 7, skinTone: '#f1c6a8', hairColor: '#52525b', hairStyle: 'short', bootColor: '#38bdf8', isCaptain: true },
    gk: { name: 'Martinez', number: 23, skinTone: '#d8ad8a', hairColor: '#1b1b1b', hairStyle: 'slick', bootColor: '#38bdf8', glovesColor: '#a3e635' },
  },
  {
    name: 'Newcastle',
    code: 'NEW',
    stadium: "St James' Park, Newcastle",
    colorGroup: 'bw',
    fanHandle: '@ToonArmyGlobal',
    fanDisplay: 'Geordie Faithfuls',
    kit: {
      primary: '#141414',
      secondary: '#f5f5f5',
      shorts: '#111111',
      socks: '#111111',
      accent: '#d4af37',
      pattern: 'stripes',
    },
    st: { name: 'Isak', number: 14, skinTone: '#9e6b4f', hairColor: '#181818', hairStyle: 'curly', bootColor: '#f43f5e' },
    am: { name: 'Guimaraes', number: 39, skinTone: '#d9a78b', hairColor: '#27272a', hairStyle: 'short', bootColor: '#facc15', isCaptain: true },
    wg: { name: 'Gordon', number: 10, skinTone: '#f1ccb0', hairColor: '#b58958', hairStyle: 'slick', bootColor: '#e11d48' },
    cb: { name: 'Botman', number: 4, skinTone: '#f1c6a8', hairColor: '#695240', hairStyle: 'short', bootColor: '#ffffff' },
    fb: { name: 'Livramento', number: 21, skinTone: '#d9a78b', hairColor: '#1f1b18', hairStyle: 'fade', bootColor: '#22d3ee' },
    dm: { name: 'Tonali', number: 8, skinTone: '#ecc4a5', hairColor: '#1c1c1c', hairStyle: 'slick', bootColor: '#ffffff' },
    gk: { name: 'Pope', number: 22, skinTone: '#f1c6a8', hairColor: '#52525b', hairStyle: 'buzz', bootColor: '#38bdf8', glovesColor: '#facc15' },
  },
  {
    name: 'Brighton',
    code: 'BHA',
    stadium: 'Amex Stadium, Falmer',
    colorGroup: 'blue',
    fanHandle: '@SeagullsHQ',
    fanDisplay: 'Albion Watch',
    kit: {
      primary: '#0057b8',
      secondary: '#ffffff',
      shorts: '#ffffff',
      socks: '#0057b8',
      accent: '#facc15',
      pattern: 'stripes',
    },
    st: { name: 'Welbeck', number: 18, skinTone: '#7c4d30', hairColor: '#161616', hairStyle: 'buzz', bootColor: '#f43f5e' },
    am: { name: 'J. Pedro', number: 10, skinTone: '#b47b56', hairColor: '#18181b', hairStyle: 'fade', bootColor: '#38bdf8' },
    wg: { name: 'Mitoma', number: 22, skinTone: '#e8c1a0', hairColor: '#18181b', hairStyle: 'short', bootColor: '#ffffff' },
    cb: { name: 'Dunk', number: 5, skinTone: '#f1c6a8', hairColor: '#52525b', hairStyle: 'short', bootColor: '#111827', isCaptain: true },
    fb: { name: 'Estupinan', number: 30, skinTone: '#8d5524', hairColor: '#18181b', hairStyle: 'fade', bootColor: '#f97316' },
    dm: { name: 'Baleba', number: 20, skinTone: '#6b4226', hairColor: '#18181b', hairStyle: 'curly', bootColor: '#facc15' },
    gk: { name: 'Verbruggen', number: 1, skinTone: '#f1ccb0', hairColor: '#695240', hairStyle: 'short', bootColor: '#22d3ee', glovesColor: '#facc15' },
  },
  {
    name: 'Wolves',
    code: 'WOL',
    stadium: 'Molineux Stadium, Wolverhampton',
    colorGroup: 'gold',
    fanHandle: '@MolineuxView',
    fanDisplay: 'Molineux View',
    kit: {
      primary: '#f59e0b',
      secondary: '#111827',
      shorts: '#111827',
      socks: '#f59e0b',
      accent: '#111827',
      pattern: 'solid',
    },
    st: { name: 'Strand Larsen', number: 9, skinTone: '#f1c6a8', hairColor: '#854d0e', hairStyle: 'slick', bootColor: '#ffffff' },
    am: { name: 'Cunha', number: 10, skinTone: '#b47b56', hairColor: '#18181b', hairStyle: 'fade', bootColor: '#f43f5e' },
    wg: { name: 'Hwang', number: 11, skinTone: '#e8c1a0', hairColor: '#161616', hairStyle: 'short', bootColor: '#38bdf8' },
    cb: { name: 'Toti', number: 24, skinTone: '#6b4226', hairColor: '#18181b', hairStyle: 'buzz', bootColor: '#ffffff' },
    fb: { name: 'Ait-Nouri', number: 3, skinTone: '#d9a78b', hairColor: '#18181b', hairStyle: 'curly', bootColor: '#facc15' },
    dm: { name: 'Gomes', number: 8, skinTone: '#b47b56', hairColor: '#18181b', hairStyle: 'short', bootColor: '#111827', isCaptain: true },
    gk: { name: 'Sa', number: 1, skinTone: '#e6c0a2', hairColor: '#27272a', hairStyle: 'short', bootColor: '#22d3ee', glovesColor: '#f97316' },
  },
  {
    name: 'Crystal Palace',
    code: 'CRY',
    stadium: 'Selhurst Park, London',
    colorGroup: 'red',
    fanHandle: '@HolmesdaleWatch',
    fanDisplay: 'Holmesdale Watch',
    kit: {
      primary: '#c8102e',
      secondary: '#1b458f',
      shorts: '#1b458f',
      socks: '#1b458f',
      accent: '#facc15',
      pattern: 'stripes',
    },
    st: { name: 'Mateta', number: 14, skinTone: '#6b4226', hairColor: '#18181b', hairStyle: 'buzz', bootColor: '#facc15' },
    am: { name: 'Eze', number: 10, skinTone: '#7c4d30', hairColor: '#18181b', hairStyle: 'curly', bootColor: '#38bdf8' },
    wg: { name: 'Sarr', number: 7, skinTone: '#6f4632', hairColor: '#161616', hairStyle: 'fade', bootColor: '#f43f5e' },
    cb: { name: 'Guehi', number: 6, skinTone: '#8d5524', hairColor: '#18181b', hairStyle: 'buzz', bootColor: '#ffffff', isCaptain: true },
    fb: { name: 'Munoz', number: 12, skinTone: '#c68d68', hairColor: '#18181b', hairStyle: 'slick', bootColor: '#f97316' },
    dm: { name: 'Wharton', number: 20, skinTone: '#f1ccb0', hairColor: '#48382b', hairStyle: 'short', bootColor: '#ffffff' },
    gk: { name: 'Henderson', number: 1, skinTone: '#f1c6a8', hairColor: '#48382b', hairStyle: 'short', bootColor: '#22d3ee', glovesColor: '#a3e635' },
  },
];

const REFEREES = [
  'A. Taylor',
  'M. Oliver',
  'C. Kavanagh',
  'S. Hooper',
  'A. Madley',
  'J. Brooks',
  'R. Jones',
  'C. Pawson',
] as const;

const WEATHERS: readonly WeatherCondition[] = ['clear', 'drizzle', 'mist'];

const LANDMARK_PARTS: readonly BodyLandmarkPart[] = [
  'head',
  'rightShoulder',
  'leftShoulder',
  'rightFoot',
  'leftFoot',
  'pelvis',
];

const PART_LABEL: Record<BodyLandmarkPart, string> = {
  head: 'Forward Head / Brow',
  rightShoulder: 'Right Shoulder',
  leftShoulder: 'Left Shoulder',
  rightFoot: 'Right Boot Toe',
  leftFoot: 'Left Boot Toe',
  pelvis: 'Hip / Pelvis',
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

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

function makeRefereeActor(id: string, name: string, startPos: [number, number, number], endPos: [number, number, number], whistleTime: number): ActorConfig {
  return {
    id,
    name,
    number: 99,
    role: 'referee',
    team: 'official',
    skinTone: '#e8c1a3',
    hairColor: '#52525b',
    hairStyle: 'short',
    bootColor: '#111827',
    keyframes: [
      { t: 0.0, pos: startPos, yaw: 0.08, preset: 'refRun', stridePhase: 0 },
      { t: whistleTime * 0.65, pos: [round2((startPos[0] + endPos[0]) * 0.5), 0, round2((startPos[2] + endPos[2]) * 0.5)], yaw: 0.05, preset: 'refRun', stridePhase: 6 },
      { t: whistleTime, pos: endPos, yaw: 0.0, preset: 'refWhistle' },
      { t: 4.0, pos: [endPos[0] + 0.4, 0, endPos[2]], yaw: -0.1, preset: 'refPointSpot' },
    ],
  };
}

// ---------------------------------------------------------------------------
// Template 1: Procedural Tight Offside
// ---------------------------------------------------------------------------

function buildOffsideBlitz(
  seed: number,
  home: ClubPreset,
  away: ClubPreset,
  weather: WeatherCondition,
  refName: string,
  rng: () => number
): VarIncident {
  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

  const isOffsideTarget = rng() < 0.5;
  const targetMarginCm = Math.round(randRange(2.0, 14.0) * 10) / 10;
  const kickFrame = randInt(54, 78);
  const kickTime = kickFrame / 50;
  const defBaseX = round2(randRange(36.8, 42.5));
  const attZ = round2(randRange(-3.2, 3.2));
  const zSign = rng() < 0.5 ? 1 : -1;
  const defZ = round2(Math.max(-6.5, Math.min(6.5, attZ + zSign * randRange(1.5, 2.8))));
  const flagUpOnField = rng() < 0.5;
  const minute = `${randInt(14, 90)}'`;
  const scoreH = randInt(0, 2);
  const scoreA = randInt(0, 2);

  const defYaw = rng() < 0.5 ? 0 : -1.92;
  const defJoints =
    defYaw === 0
      ? {
          torsoPitch: 0.14,
          leftHipPitch: -0.3,
          leftKneePitch: 0.2,
          rightHipPitch: 0.46,
          rightKneePitch: 0.12,
        }
      : {
          torsoPitch: 0.26,
          torsoRoll: -0.05,
          leftHipPitch: 0.35,
          leftKneePitch: 0.44,
          rightHipPitch: -0.56,
          rightKneePitch: 0.08,
        };

  const defActor: ActorConfig = {
    id: `blitz-def-${seed}`,
    name: away.cb.name,
    number: away.cb.number,
    role: 'defender',
    team: 'away',
    skinTone: away.cb.skinTone,
    hairColor: away.cb.hairColor,
    hairStyle: away.cb.hairStyle,
    bootColor: away.cb.bootColor,
    isCaptain: away.cb.isCaptain,
    isKeySubject: true,
    keyframes: [
      { t: 0.0, pos: [round2(defBaseX - 1.2), 0, round2(defZ - 0.2)], yaw: defYaw, preset: 'jog', stridePhase: 0.2 },
      { t: kickTime, pos: [defBaseX, 0, defZ], yaw: defYaw, preset: 'sprint', hipsDrop: 0.05, joints: defJoints },
      { t: round2(kickTime + 0.65), pos: [round2(defBaseX + 2.8), 0, round2(defZ * 0.7)], yaw: 0.05, preset: 'sprint', stridePhase: 6 },
      { t: round2(kickTime + 1.55), pos: [round2(defBaseX + 7.2), 0, round2(defZ * 0.4)], yaw: 0.1, preset: 'stumble' },
      { t: 4.0, pos: [round2(defBaseX + 8.5), 0, round2(defZ * 0.35)], yaw: 0.15, preset: 'armOut' },
    ],
  };

  const defLandmark = findFurthestForwardLandmark(defActor, kickTime);
  const defenderLineX = round4(defLandmark.x);

  const attYaw = round2(randRange(-0.22, 0.22));
  const attTorsoPitch = round2(randRange(0.24, 0.34));
  const attActorRaw: ActorConfig = {
    id: `blitz-att-${seed}`,
    name: home.st.name,
    number: home.st.number,
    role: 'attacker',
    team: 'home',
    skinTone: home.st.skinTone,
    hairColor: home.st.hairColor,
    hairStyle: home.st.hairStyle,
    bootColor: home.st.bootColor,
    isCaptain: home.st.isCaptain,
    isKeySubject: true,
    keyframes: [
      { t: 0.0, pos: [round2(defBaseX - 5.2), 0, round2(attZ + 1.1)], yaw: attYaw, preset: 'jog', stridePhase: 0.4 },
      {
        t: kickTime,
        pos: [defBaseX, 0, attZ],
        yaw: attYaw,
        preset: 'sprint',
        hipsDrop: 0.07,
        joints: {
          torsoPitch: attTorsoPitch,
          leftHipPitch: 0.42,
          leftKneePitch: 0.62,
          rightHipPitch: -0.4,
          rightKneePitch: 0.42,
        },
      },
      { t: round2(kickTime + 0.9), pos: [round2(defBaseX + 5.8), 0, round2(attZ * 0.35)], yaw: -0.1, preset: 'kickWindup' },
      { t: round2(kickTime + 1.05), pos: [round2(defBaseX + 6.4), 0, round2(attZ * 0.25)], yaw: -0.12, preset: 'kickStrike' },
      { t: round2(kickTime + 1.32), pos: [round2(defBaseX + 7.2), 0, round2(attZ * 0.18)], yaw: -0.1, preset: 'kickFollow' },
      { t: 4.0, pos: [round2(defBaseX + 10.2), 0, -2.5], yaw: -0.6, preset: 'celebrate' },
    ],
  };

  const attRawLandmark = findFurthestForwardLandmark(attActorRaw, kickTime);
  const desiredAttLineX = defenderLineX + (isOffsideTarget ? targetMarginCm / 100 : -targetMarginCm / 100);
  const shiftX = desiredAttLineX - attRawLandmark.x;

  const attActor: ActorConfig = {
    ...attActorRaw,
    keyframes: attActorRaw.keyframes.map((kf) => ({
      ...kf,
      pos: [round4(kf.pos[0] + shiftX), kf.pos[1], kf.pos[2]],
    })),
  };

  const attFinalLandmark = findFurthestForwardLandmark(attActor, kickTime);
  const attackerLineX = round4(attFinalLandmark.x);
  const marginCm = Math.round((defenderLineX - attackerLineX) * 1000) / 10;
  const isOffside = attackerLineX > defenderLineX;
  const absMarginStr = Math.abs(marginCm).toFixed(1);

  const passerX = round2(defBaseX - 9.8);
  const passerZ = round2(attZ * 0.5 + 1.2);
  const goalZ = round2(attZ > 0 ? -1.8 : 1.8);
  const shotTime = round2(kickTime + 1.05);
  const goalTime = round2(shotTime + 0.55);

  const actors: ActorConfig[] = [
    attActor,
    defActor,
    {
      id: `blitz-passer-${seed}`,
      name: home.am.name,
      number: home.am.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.am.skinTone,
      hairColor: home.am.hairColor,
      hairStyle: home.am.hairStyle,
      bootColor: home.am.bootColor,
      isCaptain: home.am.isCaptain,
      keyframes: [
        { t: 0.0, pos: [round2(passerX - 3.2), 0, round2(passerZ + 0.8)], yaw: -0.15, preset: 'jog', stridePhase: 0 },
        { t: round2(kickTime - 0.16), pos: [round2(passerX - 0.35), 0, passerZ], yaw: -0.12, preset: 'kickWindup' },
        { t: kickTime, pos: [passerX, 0, passerZ], yaw: -0.12, preset: 'kickStrike' },
        { t: round2(kickTime + 0.28), pos: [round2(passerX + 0.6), 0, passerZ], yaw: -0.1, preset: 'kickFollow' },
        { t: 4.0, pos: [round2(passerX + 5.5), 0, round2(passerZ * 0.5)], yaw: 0, preset: 'celebrate' },
      ],
    },
    {
      id: `blitz-def2-${seed}`,
      name: away.fb.name,
      number: away.fb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.fb.skinTone,
      hairColor: away.fb.hairColor,
      hairStyle: away.fb.hairStyle,
      bootColor: away.fb.bootColor,
      isCaptain: away.fb.isCaptain,
      keyframes: [
        { t: 0.0, pos: [round2(defenderLineX - 1.5), 0, -5.8], yaw: -2.1, preset: 'jog', stridePhase: 0.5 },
        { t: kickTime, pos: [round2(defenderLineX - 0.95), 0, -5.4], yaw: -1.8, preset: 'jog', stridePhase: 3.5 },
        { t: 4.0, pos: [46.5, 0, -3.2], yaw: 0.1, preset: 'idle' },
      ],
    },
    {
      id: `blitz-gk-${seed}`,
      name: away.gk.name,
      number: away.gk.number,
      role: 'goalkeeper',
      team: 'away',
      skinTone: away.gk.skinTone,
      hairColor: away.gk.hairColor,
      hairStyle: away.gk.hairStyle,
      bootColor: away.gk.bootColor,
      glovesColor: away.gk.glovesColor,
      keyframes: [
        { t: 0.0, pos: [51.0, 0, 0.2], yaw: Math.PI, preset: 'idle' },
        { t: kickTime, pos: [50.4, 0, 0.1], yaw: Math.PI, preset: 'idle' },
        { t: shotTime, pos: [49.4, 0, 0.0], yaw: 3.1, preset: 'shield' },
        { t: round2(shotTime + 0.35), pos: [49.8, 0, -goalZ * 0.55], yaw: 3.0, preset: goalZ > 0 ? 'diveRight' : 'diveLeft', hipsDrop: 0.62 },
        { t: 4.0, pos: [50.0, 0, -goalZ * 0.7], yaw: 2.9, preset: 'fall', hipsDrop: 0.72 },
      ],
    },
    {
      id: `blitz-ar-${seed}`,
      name: 'AR2 Line Official',
      number: 0,
      role: 'assistant',
      team: 'official',
      skinTone: '#ecc4a5',
      hairColor: '#48382b',
      hairStyle: 'short',
      bootColor: '#111111',
      keyframes: [
        { t: 0.0, pos: [round2(defenderLineX - 1.5), 0, -34.4], yaw: 1.57, preset: 'refRun', stridePhase: 0 },
        { t: kickTime, pos: [round2(defenderLineX), 0, -34.4], yaw: 1.57, preset: 'idle' },
        {
          t: round2(kickTime + 0.7),
          pos: [round2(defenderLineX + 1.5), 0, -34.4],
          yaw: 1.57,
          preset: flagUpOnField ? 'refPointSpot' : 'refRun',
          stridePhase: 5,
        },
        { t: 4.0, pos: [round2(defenderLineX + 2.5), 0, -34.4], yaw: 1.57, preset: flagUpOnField ? 'refPointSpot' : 'idle' },
      ],
    },
    makeRefereeActor(`blitz-ref-${seed}`, refName, [26.0, 0, -4.5], [38.5, 0, -3.2], goalTime),
  ];

  const strikePos = attActor.keyframes[3].pos;
  const ballKeyframes: BallKeyframe[] = [
    { t: 0.0, pos: [round2(passerX - 3.0), 0.11, round2(passerZ + 0.7)], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 4 },
    { t: kickTime, pos: [round2(passerX + 0.25), 0.12, round2(passerZ - 0.05)], spinAxis: [0, 1, 0] as [number, number, number], spinRate: 14 },
    { t: shotTime, pos: [round2(strikePos[0] + 0.2), 0.14, round2(strikePos[2])], spinAxis: [0, 1, 0] as [number, number, number], spinRate: 20 },
    { t: goalTime, pos: [53.4, 0.28, goalZ], spinAxis: [0, 1, 0] as [number, number, number], spinRate: 16 },
    { t: 4.0, pos: [53.9, 0.11, goalZ], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 0 },
  ];

  const cameras: CameraPreset[] = [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 32,
      basePos: [round2(defenderLineX - 13.5), 14.5, 32.5],
      targetPos: [defenderLineX, 0.85, 0.0],
      followBall: 0.45,
      lensType: '28mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Offside Rail (Perpendicular)',
      shortLabel: 'Offside Rail',
      fov: 19,
      basePos: [defenderLineX, 3.1, 26.5],
      targetPos: [defenderLineX, 0.95, 0.0],
      followBall: 0,
      lensType: '135mm Calibrated Rail',
      recommended: true,
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Goal Net High',
      shortLabel: 'Behind Goal',
      fov: 36,
      basePos: [56.5, 2.5, 0.0],
      targetPos: [defenderLineX + 2.0, 1.0, 0.0],
      followBall: 0.2,
      lensType: '35mm Goal Net Cam',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Tele',
      shortLabel: 'Low Reverse',
      fov: 28,
      basePos: [round2(defenderLineX + 8.5), 1.45, -16.5],
      targetPos: [defenderLineX, 0.9, 0.0],
      followBall: 0.15,
      handheldSway: 0.1,
      lensType: '85mm Reverse Pitchside',
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Touchline Steadicam',
      shortLabel: 'Touchline',
      fov: 26,
      basePos: [round2(defenderLineX - 5.5), 1.7, 22.5],
      targetPos: [defenderLineX, 0.9, 0.0],
      followBall: 0.3,
      handheldSway: 0.14,
      lensType: '50mm Steadicam',
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Tactical Skycam',
      shortLabel: 'Spider Cam',
      fov: 32,
      basePos: [defenderLineX, 16.0, 1.8],
      targetPos: [defenderLineX, 0.4, 0.0],
      followBall: 0.05,
      lensType: '24mm Overhead Rig',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Far-Side Offside Rail',
      shortLabel: 'Far Rail',
      fov: 21,
      basePos: [defenderLineX, 1.85, -24.0],
      targetPos: [defenderLineX, 0.95, 0.0],
      followBall: 0,
      lensType: '135mm Far Rail',
    },
  ];

  // Determine exact correct ruling from (isOffside, flagUpOnField)
  const needsOverturn = isOffside !== flagUpOnField;
  const preferredActionType = needsOverturn ? 'FACTUAL_OVERTURN' : 'CONFIRM_ON_FIELD';
  const correctId = isOffside
    ? needsOverturn
      ? 'blitz-opt-overturn-offside'
      : 'blitz-opt-confirm-offside'
    : needsOverturn
      ? 'blitz-opt-overturn-onside'
      : 'blitz-opt-confirm-onside';

  const optOverturnGoal: RulingOption = !flagUpOnField
    ? {
        id: isOffside ? 'blitz-opt-overturn-offside' : 'blitz-opt-overturn-offside-wrong',
        label: 'FACTUAL OVERTURN: GOAL DISALLOWED (OFFSIDE)',
        sublabel: isOffside
          ? `Attacker ${home.st.name} (${PART_LABEL[attFinalLandmark.part]}) is ${absMarginStr} cm ahead at Frame ${kickFrame}.`
          : `Overturn on-field goal for offside against ${home.st.name} at Frame ${kickFrame}.`,
        actionType: 'FACTUAL_OVERTURN',
        lawReference: 'IFAB Law 11.1 — Factual Offside Overturn',
      }
    : {
        id: isOffside ? 'blitz-opt-overturn-onside-wrong' : 'blitz-opt-overturn-onside',
        label: 'FACTUAL OVERTURN: GOAL AWARDED (ONSIDE)',
        sublabel: !isOffside
          ? `Defender ${away.cb.name} (${PART_LABEL[defLandmark.part]}) keeps striker onside by +${absMarginStr} cm at Frame ${kickFrame}.`
          : `Overturn assistant offside flag and award goal at Frame ${kickFrame}.`,
        actionType: 'FACTUAL_OVERTURN',
        lawReference: 'IFAB Law 11.1 — Factual Onside Overturn',
      };

  const optConfirm: RulingOption = flagUpOnField
    ? {
        id: isOffside ? 'blitz-opt-confirm-offside' : 'blitz-opt-confirm-offside-wrong',
        label: 'CONFIRM ON-FIELD: NO GOAL (OFFSIDE STANDS)',
        sublabel: 'Assistant flag upheld — attacker ruled ahead of last defender line.',
        actionType: 'CONFIRM_ON_FIELD',
        lawReference: 'IFAB Law 11.1 — Offside Confirmed',
      }
    : {
        id: isOffside ? 'blitz-opt-confirm-onside-wrong' : 'blitz-opt-confirm-onside',
        label: 'CONFIRM ON-FIELD: GOAL STANDS (ONSIDE)',
        sublabel: 'On-field goal confirmed — attacker kept onside at kick-point.',
        actionType: 'CONFIRM_ON_FIELD',
        lawReference: 'IFAB Law 11.1 — Onside Confirmed',
      };

  const optTrapOfr: RulingOption = {
    id: 'blitz-opt-ofr-trap',
    label: 'RECOMMEND OFR: REFEREE MONITOR CHECK',
    sublabel: 'Send referee to pitchside monitor to review tight offside line.',
    actionType: 'RECOMMEND_OFR',
    lawReference: 'VAR Protocol — Factual Offside Bypasses OFR',
  };

  const timelineEvents: TimelineEvent[] = [
    {
      frame: kickFrame,
      type: 'kick',
      label: `Kick-Point Release (${home.am.name})`,
      pos: [passerX + 0.25, 0.12, passerZ],
      intensity: 0.9,
      sound: 'kick',
      fx: weather === 'drizzle' ? 'water_spray' : 'turf_divot',
    },
    {
      frame: Math.round(shotTime * 50),
      type: 'kick',
      label: `Striker Finish (${home.st.name})`,
      pos: [strikePos[0] + 0.2, 0.14, strikePos[2]],
      intensity: 0.95,
      sound: 'kick',
      fx: 'turf_divot',
    },
    {
      frame: Math.round(goalTime * 50),
      type: 'goal',
      label: 'Ball Crosses Goal Line',
      pos: [53.4, 0.28, goalZ],
      intensity: 1.0,
      sound: 'whistle',
      fx: 'shock_ring',
    },
  ];

  const summaryTitle = isOffside
    ? `${needsOverturn ? 'GOAL DISALLOWED' : 'NO GOAL CONFIRMED'} — OFFSIDE BY ${absMarginStr} CM`
    : `${needsOverturn ? 'GOAL AWARDED' : 'GOAL CONFIRMED'} — ONSIDE BY +${absMarginStr} CM`;

  return {
    id: `blitz-offside-${seed}`,
    index: 100 + (seed % 900),
    title: `BLITZ · ${home.code} vs ${away.code} High-Line Call`,
    subtitle: `${absMarginStr} cm ${isOffside ? 'offside' : 'onside'} margin at kick-point Frame ${kickFrame}`,
    category: 'offside',
    difficulty: Number(absMarginStr) <= 5.5 ? 'TIGHT' : 'STANDARD',
    competition: 'VAR Blitz · Premier League',
    stadium: home.stadium,
    minute,
    homeTeam: { name: home.name, code: home.code, score: scoreH, kit: home.kit },
    awayTeam: { name: away.name, code: away.code, score: scoreA, kit: away.kit },
    weather,
    isProcedural: true,
    blitzSeed: seed,
    durationSec: 4.0,
    fps: PITCH.FPS,
    defaultFrame: kickFrame,
    onFieldCall: flagUpOnField
      ? {
          decision: 'NO GOAL — OFFSIDE',
          detail: `AR2 raised flag immediately on ${home.st.name} sprint across high line.`,
          flagStatus: 'FLAG UP (OFFSIDE)',
        }
      : {
          decision: 'GOAL AWARDED',
          detail: `AR2 kept flag down as ${home.st.name} timed diagonal run past ${away.cb.name}.`,
          flagStatus: 'FLAG DOWN',
        },
    commsTranscript: [
      { tLabel: '00:02', speaker: 'REF', text: flagUpOnField ? 'Flag is up for offside — disallowing goal, checking.' : 'Goal awarded live — checking tight offside line.' },
      { tLabel: '00:06', speaker: 'VAR', text: `Rolling to kick-point Frame ${kickFrame} on Cam 2 Offside Rail.` },
      { tLabel: '00:11', speaker: 'AVAR', text: `SAOT tracking ${away.cb.name} ${PART_LABEL[defLandmark.part]} (X=${defenderLineX.toFixed(3)}m) vs ${home.st.name} ${PART_LABEL[attFinalLandmark.part]} (X=${attackerLineX.toFixed(3)}m).` },
      { tLabel: '00:16', speaker: 'VAR', text: `Measured factual margin: ${absMarginStr} cm ${isOffside ? 'OFFSIDE' : 'ONSIDE'}. Confirming factual communication.` },
    ],
    toolsEnabled: {
      offsideLines: true,
      boxLineLaser: false,
      goalBylineLaser: false,
      saotSkeleton: true,
      contactMarker: false,
    },
    lineOverlayType: 'offside_plane',
    focusCenter: [defenderLineX, 0.9, 0.0],
    actors,
    ballKeyframes,
    cameras,
    rulingOptions: [optOverturnGoal, optConfirm, optTrapOfr],
    timelineEvents,
    groundTruth: {
      correctRulingId: correctId,
      preferredActionType,
      summaryTitle,
      technicalExplanation: `At kick-point Frame ${kickFrame} (t=${kickTime.toFixed(2)}s), ${away.cb.name}'s ${PART_LABEL[defLandmark.part]} sets the defensive line at X=${defenderLineX.toFixed(3)}m, while ${home.st.name}'s ${PART_LABEL[attFinalLandmark.part]} reaches X=${attackerLineX.toFixed(3)}m — ${absMarginStr} cm ${isOffside ? 'offside' : 'onside'}. Because offside positioning is strictly factual under VAR Protocol, ${needsOverturn ? 'issue a direct Factual Overturn without OFR.' : 'confirm the correct on-field call.'}`,
      lawArticle: 'IFAB Law 11.1 & VAR Protocol §4 (Factual Offside)',
      kickFrame,
      keyCameraIds: ['cam2_offside', 'cam6_spider'],
      needsRealTimeCheck: false,
      offsideTruth: {
        defenderLineX,
        attackerLineX,
        marginCm,
        isOffside,
        defenderBodyPart: PART_LABEL[defLandmark.part],
        attackerBodyPart: PART_LABEL[attFinalLandmark.part],
        defenderActorId: defActor.id,
        attackerActorId: attActor.id,
      },
    },
    fanReactions: {
      ifCorrect: {
        homeSentiment: isOffside ? 18 : 94,
        awaySentiment: isOffside ? 93 : 19,
        neutralSentiment: 84,
        headline: `BLITZ VERDICT: ${absMarginStr} CM ${isOffside ? 'OFFSIDE' : 'ONSIDE'} CALL NAILED AT ${home.stadium.toUpperCase()}`,
        punditVerdict: `Wide TV angle creates parallax, but Cam 2 and 3D SAOT at Frame ${kickFrame} settle this ${absMarginStr} cm margin cleanly without unnecessary monitor delays.`,
        posts: [
          {
            handle: home.fanHandle,
            displayName: home.fanDisplay,
            badge: 'home',
            text: isOffside
              ? `${absMarginStr} cm offside?! Tough one to swallow on ${home.st.name}'s run, though Cam 2 doesn't lie.`
              : `ONSIDE BY ${absMarginStr} CM!! Brilliant run by ${home.st.name} and crisp factual check from Stockley Park!!`,
            likes: '16.4K',
            reposts: '2.9K',
            timeAgo: 'Just now',
          },
          {
            handle: away.fanHandle,
            displayName: away.fanDisplay,
            badge: 'away',
            text: isOffside
              ? `${away.cb.name} stepped up right on cue — ${absMarginStr} cm offside, textbook high line!`
              : `Frustrating by ${absMarginStr} cm, ${away.cb.name}'s ${PART_LABEL[defLandmark.part].toLowerCase()} just played him on.`,
            likes: '14.2K',
            reposts: '2.4K',
            timeAgo: 'Just now',
          },
          {
            handle: '@PGMOL_KMI',
            displayName: 'PGMOL Match Centre',
            badge: 'pgmol',
            verified: true,
            text: `${minute} ${home.code} ${scoreH}-${scoreA} ${away.code}: Factual offside verified at Frame ${kickFrame} (${absMarginStr} cm ${isOffside ? 'offside' : 'onside'}).`,
            likes: '6.1K',
            reposts: '1.3K',
            timeAgo: 'Just now',
          },
        ],
      },
      ifWrong: {
        homeSentiment: isOffside ? 91 : 5,
        awaySentiment: isOffside ? 7 : 89,
        neutralSentiment: 14,
        headline: `VOR BLITZ ERROR: ${absMarginStr} CM OFFSIDE LINE MISREAD`,
        punditVerdict: `Incorrect decision or protocol failure at Frame ${kickFrame}. Calibrated perpendicular lines on Cam 2 clearly show ${absMarginStr} cm ${isOffside ? 'offside' : 'onside'}.`,
        posts: [
          {
            handle: '@TacticalBoardUK',
            displayName: 'Matchweek Forensics',
            badge: 'pundit',
            verified: true,
            text: `Look at Cam 2 Offside Rail at Frame ${kickFrame} — ${absMarginStr} cm ${isOffside ? 'ahead of the line' : 'inside the defender'}! Costly Blitz miss.`,
            likes: '21.3K',
            reposts: '4.8K',
            timeAgo: 'Just now',
          },
        ],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Template 2: Procedural Box-Edge Foul
// ---------------------------------------------------------------------------

function buildBoxEdgeBlitz(
  seed: number,
  home: ClubPreset,
  away: ClubPreset,
  weather: WeatherCondition,
  refName: string,
  rng: () => number
): VarIncident {
  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

  const isInsideBox = rng() < 0.5;
  const marginCm = randInt(8, 32);
  const contactX = isInsideBox ? round3(36.0 + marginCm / 100) : round3(35.94 - marginCm / 100);
  const contactZ = round2(randRange(-10.5, 10.5));
  const contactFrame = randInt(62, 82);
  const contactTime = contactFrame / 50;
  const onFieldPenalty = rng() < 0.5;
  const minute = `${randInt(18, 89)}'`;
  const scoreH = randInt(0, 2);
  const scoreA = randInt(0, 2);
  const sideSign = contactZ >= 0 ? 1 : -1;

  const attActor: ActorConfig = {
    id: `blitz-box-att-${seed}`,
    name: home.wg.name,
    number: home.wg.number,
    role: 'attacker',
    team: 'home',
    skinTone: home.wg.skinTone,
    hairColor: home.wg.hairColor,
    hairStyle: home.wg.hairStyle,
    bootColor: home.wg.bootColor,
    isCaptain: home.wg.isCaptain,
    isKeySubject: true,
    keyframes: [
      { t: 0.0, pos: [round2(contactX - 7.8), 0, round2(contactZ + 0.8)], yaw: -0.08, preset: 'sprint', stridePhase: 0 },
      { t: round2(contactTime - 0.5), pos: [round2(contactX - 2.9), 0, round2(contactZ + 0.25)], yaw: -0.05, preset: 'sprint', stridePhase: 4 },
      {
        t: contactTime,
        pos: [round2(contactX - 0.14), 0, contactZ],
        yaw: 0,
        preset: 'sprint',
        hipsDrop: 0.06,
        joints: { torsoPitch: 0.24, leftHipPitch: -0.25, leftKneePitch: 0.5, rightHipPitch: 0.28, rightKneePitch: 0.42 },
      },
      { t: round2(contactTime + 0.3), pos: [round2(contactX + 0.95), 0, contactZ], yaw: 0.05, preset: 'stumble', hipsDrop: 0.32 },
      { t: round2(contactTime + 0.68), pos: [round2(contactX + 1.65), 0, round2(contactZ + 0.1)], yaw: 0.12, preset: 'fall', hipsDrop: 0.68 },
      { t: 4.0, pos: [round2(contactX + 1.85), 0, round2(contactZ + 0.15)], yaw: 0.15, preset: 'fall', hipsDrop: 0.72 },
    ],
  };

  const defRaw: ActorConfig = {
    id: `blitz-box-def-${seed}`,
    name: away.fb.name,
    number: away.fb.number,
    role: 'defender',
    team: 'away',
    skinTone: away.fb.skinTone,
    hairColor: away.fb.hairColor,
    hairStyle: away.fb.hairStyle,
    bootColor: away.fb.bootColor,
    isCaptain: away.fb.isCaptain,
    isKeySubject: true,
    keyframes: [
      { t: 0.0, pos: [round2(contactX - 4.2), 0, round2(contactZ - sideSign * 3.2)], yaw: sideSign * 0.55, preset: 'sprint', stridePhase: 0.2 },
      { t: round2(contactTime - 0.45), pos: [round2(contactX - 1.5), 0, round2(contactZ - sideSign * 1.4)], yaw: sideSign * 0.68, preset: 'sprint', stridePhase: 4.2 },
      { t: contactTime, pos: [round2(contactX - 0.48), 0, round2(contactZ - sideSign * 0.52)], yaw: sideSign * 0.78, preset: 'lungeTackle', hipsDrop: 0.38 },
      { t: round2(contactTime + 0.45), pos: [round2(contactX + 0.45), 0, round2(contactZ + sideSign * 0.55)], yaw: sideSign * 0.85, preset: 'stumble', hipsDrop: 0.35 },
      { t: 4.0, pos: [round2(contactX + 0.9), 0, round2(contactZ + sideSign * 0.8)], yaw: 0.1, preset: 'armOut' },
    ],
  };

  const [footX] = getActorLandmarkAtTime(defRaw, contactTime, 'rightFoot');
  const footShift = contactX - footX;
  const defActor: ActorConfig = {
    ...defRaw,
    keyframes: defRaw.keyframes.map((kf, idx) =>
      idx === 2 ? { ...kf, pos: [round3(kf.pos[0] + footShift), kf.pos[1], kf.pos[2]] } : kf
    ),
  };

  const actors: ActorConfig[] = [
    attActor,
    defActor,
    {
      id: `blitz-box-cb-${seed}`,
      name: away.cb.name,
      number: away.cb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.cb.skinTone,
      hairColor: away.cb.hairColor,
      hairStyle: away.cb.hairStyle,
      bootColor: away.cb.bootColor,
      isCaptain: away.cb.isCaptain,
      keyframes: [
        { t: 0.0, pos: [36.5, 0, round2(contactZ * 0.2)], yaw: 0.1, preset: 'jog', stridePhase: 0.5 },
        { t: contactTime, pos: [39.8, 0, round2(contactZ * 0.25)], yaw: 0.2, preset: 'sprint', stridePhase: 5 },
        { t: 4.0, pos: [42.0, 0, round2(contactZ * 0.3)], yaw: 0.9, preset: 'armOut' },
      ],
    },
    {
      id: `blitz-box-gk-${seed}`,
      name: away.gk.name,
      number: away.gk.number,
      role: 'goalkeeper',
      team: 'away',
      skinTone: away.gk.skinTone,
      hairColor: away.gk.hairColor,
      hairStyle: away.gk.hairStyle,
      bootColor: away.gk.bootColor,
      glovesColor: away.gk.glovesColor,
      keyframes: [
        { t: 0.0, pos: [50.6, 0, 0.2], yaw: Math.PI, preset: 'idle' },
        { t: contactTime, pos: [49.8, 0, round2(contactZ * 0.15)], yaw: 2.95, preset: 'idle' },
        { t: 4.0, pos: [49.5, 0, round2(contactZ * 0.15)], yaw: 2.85, preset: 'armOut' },
      ],
    },
    makeRefereeActor(`blitz-box-ref-${seed}`, refName, [24.5, 0, round2(contactZ * 0.4)], [34.2, 0, round2(contactZ * 0.5)], round2(contactTime + 0.7)),
  ];

  const ballKeyframes: BallKeyframe[] = [
    { t: 0.0, pos: [round2(contactX - 7.5), 0.11, round2(contactZ + 0.75)], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 5 },
    { t: contactTime, pos: [round2(contactX + 0.2), 0.11, contactZ], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 9 },
    { t: round2(contactTime + 0.7), pos: [round2(contactX + 3.5), 0.11, round2(contactZ - 0.3)], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 6 },
    { t: 4.0, pos: [round2(contactX + 6.5), 0.11, round2(contactZ - 0.5)], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 1 },
  ];

  const cameras: CameraPreset[] = [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 32,
      basePos: [20.5, 14.0, 32.0],
      targetPos: [36.2, 0.6, contactZ],
      followBall: 0.35,
      lensType: '28mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: '18-Yard Box Rail (Near)',
      shortLabel: 'Box Rail',
      fov: 20,
      basePos: [36.0, 2.8, 25.5],
      targetPos: [36.0, 0.5, contactZ],
      followBall: 0,
      lensType: '135mm Calibrated Rail',
      recommended: true,
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Goal Net High',
      shortLabel: 'Behind Goal',
      fov: 35,
      basePos: [56.5, 2.8, 1.5],
      targetPos: [36.0, 0.6, contactZ],
      followBall: 0.1,
      lensType: '50mm Goal Net Cam',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Corner',
      shortLabel: 'Low Reverse',
      fov: 26,
      basePos: [42.5, 1.4, contactZ + sideSign * 9.5],
      targetPos: [contactX, 0.4, contactZ],
      followBall: 0,
      handheldSway: 0.1,
      lensType: '70mm Pitchside Reverse',
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Touchline Steadicam',
      shortLabel: 'Touchline',
      fov: 26,
      basePos: [31.5, 1.65, 23.0],
      targetPos: [36.0, 0.5, contactZ],
      followBall: 0.2,
      handheldSway: 0.14,
      lensType: '50mm Steadicam',
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Tactical Skycam',
      shortLabel: 'Spider Cam',
      fov: 30,
      basePos: [36.0, 14.5, contactZ],
      targetPos: [36.0, 0.2, contactZ],
      followBall: 0,
      lensType: '24mm Overhead Rig',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: '18-Yard Boundary Laser Rail',
      shortLabel: '18-Yd Rail',
      fov: 18,
      basePos: [36.0, 1.5, contactZ >= 0 ? -18.5 : 18.5],
      targetPos: [36.0, 0.45, contactZ],
      followBall: 0,
      lensType: '180mm Line Telephoto',
      recommended: true,
    },
  ];

  const needsOverturn = isInsideBox !== onFieldPenalty;
  const preferredActionType = needsOverturn ? 'FACTUAL_OVERTURN' : 'CONFIRM_ON_FIELD';
  const correctId = isInsideBox
    ? needsOverturn
      ? 'blitz-box-overturn-pen'
      : 'blitz-box-confirm-pen'
    : needsOverturn
      ? 'blitz-box-overturn-fk'
      : 'blitz-box-confirm-fk';

  const optOverturn: RulingOption = !onFieldPenalty
    ? {
        id: isInsideBox ? 'blitz-box-overturn-pen' : 'blitz-box-overturn-pen-wrong',
        label: 'FACTUAL OVERTURN: PENALTY AWARDED (INSIDE 18-YD LINE)',
        sublabel: isInsideBox
          ? `Initial ankle clip at X=${contactX.toFixed(2)}m is ${marginCm} cm inside the 18-yard line (X=36.00m).`
          : `Upgrade free kick to penalty inside the 18-yard boundary.`,
        actionType: 'FACTUAL_OVERTURN',
        lawReference: 'IFAB Law 1 & Law 14 — Factual Boundary Location',
      }
    : {
        id: isInsideBox ? 'blitz-box-overturn-fk-wrong' : 'blitz-box-overturn-fk',
        label: 'FACTUAL OVERTURN: FREE KICK OUTSIDE BOX',
        sublabel: !isInsideBox
          ? `Initial ankle clip at X=${contactX.toFixed(2)}m is ${marginCm} cm outside the outer white line (X=35.94m).`
          : `Downgrade on-field penalty to free kick outside the 18-yard boundary.`,
        actionType: 'FACTUAL_OVERTURN',
        lawReference: 'IFAB Law 12 & VAR Protocol §4 — Factual Outside Box',
      };

  const optConfirm: RulingOption = onFieldPenalty
    ? {
        id: isInsideBox ? 'blitz-box-confirm-pen' : 'blitz-box-confirm-pen-wrong',
        label: 'CONFIRM ON-FIELD: PENALTY AWARDED',
        sublabel: 'Confirm foul occurred on or inside the 18-yard box boundary.',
        actionType: 'CONFIRM_ON_FIELD',
        lawReference: 'IFAB Law 14 — Penalty Area Foul Confirmed',
      }
    : {
        id: isInsideBox ? 'blitz-box-confirm-fk-wrong' : 'blitz-box-confirm-fk',
        label: 'CONFIRM ON-FIELD: FREE KICK OUTSIDE BOX',
        sublabel: 'Confirm initial contact occurred outside the 18-yard penalty area.',
        actionType: 'CONFIRM_ON_FIELD',
        lawReference: 'IFAB Law 12 — Outside Box Foul Confirmed',
      };

  const optTrap: RulingOption = {
    id: 'blitz-box-ofr-trap',
    label: 'RECOMMEND OFR: REFEREE MONITOR CHECK',
    sublabel: 'Send referee to pitchside monitor to check inside vs. outside boundary.',
    actionType: 'RECOMMEND_OFR',
    lawReference: 'VAR Protocol — Factual Boundary Calls Bypass OFR',
  };

  return {
    id: `blitz-penalty-${seed}`,
    index: 100 + (seed % 900),
    title: `BLITZ · ${home.code} vs ${away.code} 18-Yard Boundary`,
    subtitle: `Ankle contact ${marginCm} cm ${isInsideBox ? 'inside' : 'outside'} the 18-yard line while momentum carries forward`,
    category: 'penalty',
    difficulty: marginCm <= 15 ? 'TIGHT' : 'STANDARD',
    competition: 'VAR Blitz · Premier League',
    stadium: home.stadium,
    minute,
    homeTeam: { name: home.name, code: home.code, score: scoreH, kit: home.kit },
    awayTeam: { name: away.name, code: away.code, score: scoreA, kit: away.kit },
    weather,
    isProcedural: true,
    blitzSeed: seed,
    durationSec: 4.0,
    fps: PITCH.FPS,
    defaultFrame: contactFrame,
    onFieldCall: onFieldPenalty
      ? {
          decision: 'PENALTY AWARDED',
          detail: `Referee judged foul on ${home.wg.name} occurred inside the 18-yard box.`,
          flagStatus: 'NO FLAG',
        }
      : {
          decision: 'FREE KICK OUTSIDE BOX',
          detail: `Referee judged initial contact on ${home.wg.name} occurred just outside the 18-yard line.`,
          flagStatus: 'NO FLAG',
        },
    commsTranscript: [
      { tLabel: '00:02', speaker: 'REF', text: onFieldPenalty ? 'Penalty! Contact inside the line.' : 'Free kick on the edge — outside the box for me!' },
      { tLabel: '00:06', speaker: 'VAR', text: `Foul is clear — checking factual boundary location at Frame ${contactFrame}.` },
      { tLabel: '00:12', speaker: 'RO', text: 'Engaging 18-yard Laser on Cam 7 Boundary Rail and Cam 6 Spider overhead.' },
      { tLabel: '00:18', speaker: 'VAR', text: `Contact verified at X=${contactX.toFixed(2)}m (${marginCm} cm ${isInsideBox ? 'inside' : 'outside'}). Factual confirmation ready.` },
    ],
    toolsEnabled: {
      offsideLines: false,
      boxLineLaser: true,
      goalBylineLaser: false,
      saotSkeleton: false,
      contactMarker: true,
    },
    lineOverlayType: '18_yard',
    focusCenter: [36.0, 0.4, contactZ],
    actors,
    ballKeyframes,
    cameras,
    rulingOptions: [optOverturn, optConfirm, optTrap],
    timelineEvents: [
      {
        frame: contactFrame,
        type: 'tackle',
        label: `Boot-to-Ankle Contact (${marginCm}cm ${isInsideBox ? 'Inside' : 'Outside'})`,
        pos: [contactX, 0.12, contactZ],
        intensity: 0.95,
        sound: 'slide',
        fx: weather === 'drizzle' ? 'water_spray' : 'turf_divot',
      },
      {
        frame: Math.min(198, contactFrame + 35),
        type: 'whistle',
        label: 'Referee Whistle',
        pos: [34.2, 0.1, contactZ * 0.5],
        intensity: 0.75,
        sound: 'whistle',
      },
    ],
    groundTruth: {
      correctRulingId: correctId,
      preferredActionType,
      summaryTitle: isInsideBox
        ? `PENALTY (${marginCm} CM INSIDE 18-YD LINE)`
        : `FREE KICK OUTSIDE BOX (${marginCm} CM OUTSIDE)`,
      technicalExplanation: `Using Cam 7 (18-Yard Boundary Rail) and the 3D Laser at Frame ${contactFrame} (t=${contactTime.toFixed(2)}s), initial ankle contact occurs at X=${contactX.toFixed(2)}m — ${marginCm} cm ${isInsideBox ? 'inside' : 'outside'} the outer edge of the 18-yard line (X=35.94m). Geographic boundary checks are purely factual under VAR Protocol.`,
      lawArticle: 'IFAB Law 1.1 & Law 12.1 · VAR Protocol §4',
      contactFrame,
      keyCameraIds: ['cam7_line_rail', 'cam6_spider', 'cam2_offside'],
      needsRealTimeCheck: false,
      spatialTruth: {
        label: '18-Yard Box Boundary',
        measuredValue: `${marginCm} cm ${isInsideBox ? 'inside' : 'outside'} 18-yd line`,
        detail: `Ankle contact at X=${contactX.toFixed(2)}m vs 18-yard outer paint edge X=35.94m at Frame ${contactFrame}.`,
        focusPoint: [contactX, 0.12, contactZ],
      },
    },
    fanReactions: {
      ifCorrect: {
        homeSentiment: isInsideBox ? 92 : 20,
        awaySentiment: isInsideBox ? 16 : 90,
        neutralSentiment: 85,
        headline: `LASER PRECISION: ${marginCm} CM ${isInsideBox ? 'INSIDE' : 'OUTSIDE'} BOX BOUNDARY VERIFIED`,
        punditVerdict: `Forward momentum always makes box-edge trips look inside, which is why the 18-yard laser on Cam 7 is decisive. Factual boundary call handled cleanly.`,
        posts: [
          {
            handle: home.fanHandle,
            displayName: home.fanDisplay,
            badge: 'home',
            text: isInsideBox
              ? `STONEWALL PENALTY! ${marginCm} cm inside the white paint on Cam 7!`
              : `${marginCm} cm short?! Brutal when ${home.wg.name} lands inside the area, though the laser line doesn't lie.`,
            likes: '15.8K',
            reposts: '2.4K',
            timeAgo: 'Just now',
          },
          {
            handle: '@PGMOL_KMI',
            displayName: 'PGMOL Match Centre',
            badge: 'pgmol',
            verified: true,
            text: `${minute} ${home.code} ${scoreH}-${scoreA} ${away.code}: Factual location check verified contact ${marginCm} cm ${isInsideBox ? 'inside' : 'outside'} 18-yard area.`,
            likes: '6.4K',
            reposts: '1.2K',
            timeAgo: 'Just now',
          },
        ],
      },
      ifWrong: {
        homeSentiment: isInsideBox ? 7 : 88,
        awaySentiment: isInsideBox ? 86 : 8,
        neutralSentiment: 13,
        headline: `BOX-LINE BLUNDER: ${marginCm} CM BOUNDARY CALL MISSED`,
        punditVerdict: `Failing to check Cam 7 18-yard rail or misapplying OFR on a factual geographic call.`,
        posts: [
          {
            handle: '@CarraAnalyst',
            displayName: 'Matchweek Forensics',
            badge: 'pundit',
            verified: true,
            text: `Cam 7 looks straight down X=36.00m! Contact was clearly ${marginCm} cm ${isInsideBox ? 'inside' : 'outside'}.`,
            likes: '19.4K',
            reposts: '4.1K',
            timeAgo: 'Just now',
          },
        ],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Template 3: Procedural Byline Overhang
// ---------------------------------------------------------------------------

function buildBylineBlitz(
  seed: number,
  home: ClubPreset,
  away: ClubPreset,
  weather: WeatherCondition,
  refName: string,
  rng: () => number
): VarIncident {
  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

  const isBallInPlay = rng() < 0.5;
  const cutbackFrame = randInt(70, 84);
  const cutbackTime = cutbackFrame / 50;
  const overhangCm = isBallInPlay
    ? Math.round(randRange(1.8, 5.5) * 10) / 10
    : Math.round(randRange(1.8, 6.5) * 10) / 10;
  const ballCenterX = isBallInPlay
    ? round3(52.5 + 0.11 - overhangCm / 100)
    : round3(52.5 + 0.11 + overhangCm / 100);
  const cutbackZ = round2((rng() < 0.5 ? 1 : -1) * randRange(8.5, 14.5));
  const zDir = cutbackZ >= 0 ? 1 : -1;
  const arFlagUp = rng() < 0.5;
  const minute = `${randInt(22, 90)}'`;
  const scoreH = randInt(0, 2);
  const scoreA = randInt(0, 2);

  const shotTime = round2(cutbackTime + 0.92);
  const goalTime = round2(shotTime + 0.36);

  const actors: ActorConfig[] = [
    {
      id: `blitz-by-wg-${seed}`,
      name: home.wg.name,
      number: home.wg.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.wg.skinTone,
      hairColor: home.wg.hairColor,
      hairStyle: home.wg.hairStyle,
      bootColor: home.wg.bootColor,
      isCaptain: home.wg.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [43.5, 0, round2(cutbackZ + zDir * 1.1)], yaw: -zDir * 0.08, preset: 'sprint', stridePhase: 0 },
        { t: round2(cutbackTime - 0.32), pos: [50.6, 0, round2(cutbackZ + zDir * 0.15)], yaw: -zDir * 0.05, preset: 'slideTackle', hipsDrop: 0.35 },
        { t: cutbackTime, pos: [round2(ballCenterX - 0.88), 0, cutbackZ], yaw: -zDir * 0.05, preset: 'slideTackle', hipsDrop: 0.45 },
        { t: round2(cutbackTime + 0.4), pos: [53.2, 0, round2(cutbackZ - zDir * 0.3)], yaw: 0.15, preset: 'slideTackle', hipsDrop: 0.5 },
        { t: 4.0, pos: [49.8, 0, round2(cutbackZ * 0.5)], yaw: -zDir * 2.4, preset: 'celebrate' },
      ],
    },
    {
      id: `blitz-by-st-${seed}`,
      name: home.st.name,
      number: home.st.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.st.skinTone,
      hairColor: home.st.hairColor,
      hairStyle: home.st.hairStyle,
      bootColor: home.st.bootColor,
      keyframes: [
        { t: 0.0, pos: [41.8, 0, 0.6], yaw: 0.05, preset: 'sprint', stridePhase: 0 },
        { t: cutbackTime, pos: [46.5, 0, 0.8], yaw: 0.05, preset: 'sprint', stridePhase: 10 },
        { t: round2(shotTime - 0.15), pos: [48.2, 0, 0.7], yaw: 0.1, preset: 'kickWindup' },
        { t: shotTime, pos: [48.6, 0, 0.65], yaw: 0.05, preset: 'kickStrike' },
        { t: round2(shotTime + 0.35), pos: [49.4, 0, 0.5], yaw: -0.1, preset: 'kickFollow' },
        { t: 4.0, pos: [50.1, 0, -2.5], yaw: -1.4, preset: 'celebrate' },
      ],
    },
    {
      id: `blitz-by-fb-${seed}`,
      name: away.fb.name,
      number: away.fb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.fb.skinTone,
      hairColor: away.fb.hairColor,
      hairStyle: away.fb.hairStyle,
      bootColor: away.fb.bootColor,
      keyframes: [
        { t: 0.0, pos: [44.5, 0, round2(cutbackZ - zDir * 1.4)], yaw: zDir * 0.1, preset: 'sprint', stridePhase: 0 },
        { t: cutbackTime, pos: [50.7, 0, round2(cutbackZ - zDir * 1.6)], yaw: zDir * 0.2, preset: 'sprint', stridePhase: 10 },
        { t: 4.0, pos: [51.2, 0, round2(cutbackZ - zDir * 2.4)], yaw: -2.2, preset: 'armOut' },
      ],
    },
    {
      id: `blitz-by-gk-${seed}`,
      name: away.gk.name,
      number: away.gk.number,
      role: 'goalkeeper',
      team: 'away',
      skinTone: away.gk.skinTone,
      hairColor: away.gk.hairColor,
      hairStyle: away.gk.hairStyle,
      bootColor: away.gk.bootColor,
      glovesColor: away.gk.glovesColor,
      keyframes: [
        { t: 0.0, pos: [51.4, 0, zDir * 1.8], yaw: 2.5, preset: 'jog', stridePhase: 0 },
        { t: cutbackTime, pos: [51.4, 0, zDir * 3.1], yaw: zDir * 1.9, preset: 'shield' },
        { t: round2(shotTime + 0.15), pos: [51.6, 0, 1.2], yaw: 3.1, preset: 'diveLeft', hipsDrop: 0.55 },
        { t: 4.0, pos: [51.6, 0, 1.0], yaw: 3.0, preset: 'idle' },
      ],
    },
    {
      id: `blitz-by-ar-${seed}`,
      name: 'AR1 Byline Official',
      number: 0,
      role: 'assistant',
      team: 'official',
      skinTone: '#ecc4a5',
      hairColor: '#3a2c22',
      hairStyle: 'short',
      bootColor: '#111111',
      keyframes: [
        { t: 0.0, pos: [49.0, 0, zDir * 34.4], yaw: -zDir * 1.5, preset: 'refRun', stridePhase: 0 },
        { t: cutbackTime, pos: [52.5, 0, zDir * 34.4], yaw: -zDir * 1.57, preset: 'idle' },
        { t: round2(cutbackTime + 0.35), pos: [52.5, 0, zDir * 34.4], yaw: -zDir * 1.57, preset: arFlagUp ? 'refPointSpot' : 'idle' },
        { t: 4.0, pos: [52.5, 0, zDir * 34.4], yaw: -zDir * 1.57, preset: arFlagUp ? 'refPointSpot' : 'idle' },
      ],
    },
    makeRefereeActor(`blitz-by-ref-${seed}`, refName, [38.5, 0, zDir * 4.5], [45.0, 0, zDir * 4.2], goalTime),
  ];

  const ballKeyframes: BallKeyframe[] = [
    { t: 0.0, pos: [43.2, 0.11, round2(cutbackZ + zDir * 1.4)], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 8 },
    { t: round2(cutbackTime - 0.25), pos: [51.3, 0.11, round2(cutbackZ + zDir * 0.2)], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 5 },
    { t: cutbackTime, pos: [ballCenterX, 0.11, cutbackZ], spinAxis: [0, 1, 0] as [number, number, number], spinRate: 12 },
    { t: round2(cutbackTime + 0.45), pos: [49.8, 0.14, round2(cutbackZ * 0.45)], spinAxis: [1, 0, 0] as [number, number, number], spinRate: 14 },
    { t: shotTime, pos: [48.8, 0.11, 0.65], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 12 },
    { t: goalTime, pos: [53.4, 0.3, 0.35], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 18 },
    { t: 4.0, pos: [53.9, 0.11, 0.35], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 0 },
  ];

  const cameras: CameraPreset[] = [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Master Tactical Wide',
      shortLabel: 'Wide TV',
      fov: 40,
      basePos: [42.0, 18.0, zDir * 32.0],
      targetPos: [49.5, 0.8, cutbackZ * 0.5],
      followBall: 0.25,
      lensType: '24mm Broadcast',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Goal Area Tactical',
      shortLabel: 'Box High',
      fov: 32,
      basePos: [40.0, 12.0, zDir * 30.0],
      targetPos: [51.5, 0.3, cutbackZ * 0.5],
      followBall: 0.1,
      lensType: '70mm Telephoto',
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Behind Goal Net Cam',
      shortLabel: 'Behind Goal',
      fov: 34,
      basePos: [56.2, 2.4, -zDir * 1.5],
      targetPos: [50.0, 0.5, cutbackZ * 0.4],
      followBall: 0.15,
      lensType: '35mm Goal-Post',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Byline',
      shortLabel: 'Low Reverse',
      fov: 22,
      basePos: [52.5, 1.1, -zDir * 6.0],
      targetPos: [52.5, 0.15, cutbackZ],
      followBall: 0,
      lensType: '135mm Reverse',
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Corner Flag Iso',
      shortLabel: 'Corner Iso',
      fov: 26,
      basePos: [54.5, 2.2, cutbackZ + zDir * 8.5],
      targetPos: [52.4, 0.15, cutbackZ],
      followBall: 0.05,
      handheldSway: 0.04,
      lensType: '120mm Touchline',
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Overhead Byline',
      shortLabel: 'Spider Cam',
      fov: 18,
      basePos: [52.5, 12.0, cutbackZ],
      targetPos: [52.5, 0.11, cutbackZ],
      followBall: 0,
      lensType: '50mm Vertical Optical',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Byline Fixed Laser Rail',
      shortLabel: 'Byline Rail',
      fov: 14,
      basePos: [52.5, 2.1, zDir * 24.0],
      targetPos: [52.5, 0.15, cutbackZ],
      followBall: 0,
      lensType: '200mm Byline Fixed',
      recommended: true,
    },
  ];

  const needsOverturn = isBallInPlay === arFlagUp;
  const preferredActionType = needsOverturn ? 'FACTUAL_OVERTURN' : 'CONFIRM_ON_FIELD';
  const correctId = isBallInPlay
    ? needsOverturn
      ? 'blitz-by-overturn-in'
      : 'blitz-by-confirm-in'
    : needsOverturn
      ? 'blitz-by-overturn-out'
      : 'blitz-by-confirm-out';

  const optOverturn: RulingOption = arFlagUp
    ? {
        id: isBallInPlay ? 'blitz-by-overturn-in' : 'blitz-by-overturn-in-wrong',
        label: 'FACTUAL OVERTURN: GOAL AWARDED (BALL IN PLAY)',
        sublabel: isBallInPlay
          ? `Inner ball edge sits at X=${round3(ballCenterX - 0.11).toFixed(3)}m — overhangs X=52.50m by ${overhangCm} cm.`
          : `Overturn assistant flag and award goal — ball kept inside byline.`,
        actionType: 'FACTUAL_OVERTURN',
        lawReference: 'IFAB Law 9.1 — Ball In Play (Factual Overhang)',
      }
    : {
        id: isBallInPlay ? 'blitz-by-overturn-out-wrong' : 'blitz-by-overturn-out',
        label: 'FACTUAL OVERTURN: NO GOAL (BALL WHOLLY OUT OF PLAY)',
        sublabel: !isBallInPlay
          ? `Inner ball edge sits at X=${round3(ballCenterX - 0.11).toFixed(3)}m — wholly past X=52.50m by ${overhangCm} cm.`
          : `Disallow on-field goal — whole ball crossed the right byline.`,
        actionType: 'FACTUAL_OVERTURN',
        lawReference: 'IFAB Law 9.1 — Whole Ball Over Whole Line',
      };

  const optConfirm: RulingOption = arFlagUp
    ? {
        id: isBallInPlay ? 'blitz-by-confirm-out-wrong' : 'blitz-by-confirm-out',
        label: 'CONFIRM ON-FIELD: NO GOAL (BALL OUT OF PLAY)',
        sublabel: 'Assistant flag upheld — whole ball crossed byline before cut-back.',
        actionType: 'CONFIRM_ON_FIELD',
        lawReference: 'IFAB Law 9.1 — Ball Out Confirmed',
      }
    : {
        id: isBallInPlay ? 'blitz-by-confirm-in' : 'blitz-by-confirm-in-wrong',
        label: 'CONFIRM ON-FIELD: GOAL STANDS (BALL IN PLAY)',
        sublabel: 'Confirm ball stayed inside play before cut-back tap-in.',
        actionType: 'CONFIRM_ON_FIELD',
        lawReference: 'IFAB Law 9.1 — Ball In Play Confirmed',
      };

  const optTrap: RulingOption = {
    id: 'blitz-by-ofr-trap',
    label: 'RECOMMEND OFR: REFEREE MONITOR CHECK',
    sublabel: 'Send referee to pitchside monitor to judge byline curvature.',
    actionType: 'RECOMMEND_OFR',
    lawReference: 'VAR Protocol — Factual Ball-In-Play Bypasses OFR',
  };

  return {
    id: `blitz-goal_line-${seed}`,
    index: 100 + (seed % 900),
    title: `BLITZ · ${home.code} vs ${away.code} Byline Overhang`,
    subtitle: `${overhangCm} cm ${isBallInPlay ? 'in-play overhang' : 'wholly over byline'} at Frame ${cutbackFrame} cut-back`,
    category: 'goal_line',
    difficulty: overhangCm <= 3.5 ? 'TIGHT' : 'STANDARD',
    competition: 'VAR Blitz · Premier League',
    stadium: home.stadium,
    minute,
    homeTeam: { name: home.name, code: home.code, score: scoreH, kit: home.kit },
    awayTeam: { name: away.name, code: away.code, score: scoreA, kit: away.kit },
    weather,
    isProcedural: true,
    blitzSeed: seed,
    durationSec: 4.0,
    fps: PITCH.FPS,
    defaultFrame: cutbackFrame,
    onFieldCall: arFlagUp
      ? {
          decision: 'BALL OUT OF PLAY — NO GOAL',
          detail: 'Assistant flagged cut-back ball wholly past the right byline before tap-in.',
          flagStatus: 'FLAG UP (OUT OF PLAY)',
        }
      : {
          decision: 'GOAL AWARDED',
          detail: 'Assistant kept flag down on sliding cut-back before tap-in finish.',
          flagStatus: 'FLAG DOWN',
        },
    commsTranscript: [
      { tLabel: '00:02', speaker: 'REF', text: arFlagUp ? 'Assistant raised flag for ball out on the byline.' : 'Goal awarded — checking if the whole ball crossed the byline.' },
      { tLabel: '00:07', speaker: 'AVAR', text: `Pulling up Spider Cam 6 vertical overhead and Cam 7 Byline Rail at Frame ${cutbackFrame}.` },
      { tLabel: '00:13', speaker: 'RO', text: `Ball center X=${ballCenterX.toFixed(3)}m minus 11.0cm radius = ${round3(ballCenterX - 0.11).toFixed(3)}m inner edge.` },
      { tLabel: '00:18', speaker: 'VAR', text: `Factual check: ${overhangCm} cm ${isBallInPlay ? 'inside play' : 'wholly out of play'}. Communicating decision.` },
    ],
    toolsEnabled: {
      offsideLines: false,
      boxLineLaser: false,
      goalBylineLaser: true,
      saotSkeleton: false,
      contactMarker: true,
    },
    lineOverlayType: 'byline',
    focusCenter: [52.5, 0.15, cutbackZ],
    actors,
    ballKeyframes,
    cameras,
    rulingOptions: [optOverturn, optConfirm, optTrap],
    timelineEvents: [
      {
        frame: cutbackFrame,
        type: 'impact',
        label: `Byline Cut-Back Frame (${overhangCm}cm ${isBallInPlay ? 'In Play' : 'Out'})`,
        pos: [ballCenterX, 0.11, cutbackZ],
        intensity: 0.95,
        sound: 'kick',
        fx: 'chalk_dust',
      },
      {
        frame: Math.round(shotTime * 50),
        type: 'kick',
        label: 'Six-Yard Box Tap-In',
        pos: [48.8, 0.11, 0.65],
        intensity: 0.9,
        sound: 'kick',
        fx: 'turf_divot',
      },
      {
        frame: Math.round(goalTime * 50),
        type: 'goal',
        label: 'Ball Crosses Goal Line',
        pos: [53.4, 0.3, 0.35],
        intensity: 1.0,
        sound: 'whistle',
        fx: 'shock_ring',
      },
    ],
    groundTruth: {
      correctRulingId: correctId,
      preferredActionType,
      summaryTitle: isBallInPlay
        ? `GOAL AWARDED (IN PLAY BY ${overhangCm} CM)`
        : `NO GOAL (OUT OF PLAY BY ${overhangCm} CM)`,
      technicalExplanation: `Under IFAB Law 9.1, the ball is out only when the entire sphere crosses X=52.50m. At Frame ${cutbackFrame}, ball center is X=${ballCenterX.toFixed(3)}m; subtracting the 11.0cm radius puts the inner edge at X=${round3(ballCenterX - 0.11).toFixed(3)}m — ${overhangCm} cm ${isBallInPlay ? 'overhanging in play' : 'past the outer byline'}. Factual call bypasses OFR.`,
      lawArticle: 'IFAB Law 9.1 (Ball Out of Play) & VAR Protocol §3',
      contactFrame: cutbackFrame,
      keyCameraIds: ['cam7_line_rail', 'cam6_spider'],
      needsRealTimeCheck: false,
      spatialTruth: {
        label: 'Byline Ball Overhang',
        measuredValue: `${overhangCm} cm ${isBallInPlay ? 'Inside Play' : 'Wholly Out'}`,
        detail: `Ball center X=${ballCenterX.toFixed(3)}m minus 11.0cm radius = ${round3(ballCenterX - 0.11).toFixed(3)}m inner curvature vs X=52.50m.`,
        focusPoint: [52.5, 0.11, cutbackZ],
      },
    },
    fanReactions: {
      ifCorrect: {
        homeSentiment: isBallInPlay ? 95 : 18,
        awaySentiment: isBallInPlay ? 15 : 91,
        neutralSentiment: 88,
        headline: `SPIDER OVERHEAD PROVES ${overhangCm} CM BYLINE CALL!`,
        punditVerdict: `Touchline parallax always tricks the human eye on cut-backs. Cam 6 Spider overhead and Cam 7 Byline Rail settle the spherical overhang mathematically.`,
        posts: [
          {
            handle: home.fanHandle,
            displayName: home.fanDisplay,
            badge: 'home',
            text: isBallInPlay
              ? `${overhangCm} CM OVERHANG!! GOAL STANDS!! Thank goodness for the overhead Spider cam!`
              : `Ugh, ${overhangCm} cm wholly over the chalk — hard to argue with Cam 6 vertical.`,
            likes: '18.2K',
            reposts: '3.1K',
            timeAgo: 'Just now',
          },
          {
            handle: '@PGMOL_KMI',
            displayName: 'PGMOL Match Centre',
            badge: 'pgmol',
            verified: true,
            text: `${minute} ${home.code} ${scoreH}-${scoreA} ${away.code}: Byline optical check (${overhangCm} cm ${isBallInPlay ? 'inside play' : 'out of play'}) confirmed factually.`,
            likes: '6.8K',
            reposts: '1.4K',
            timeAgo: 'Just now',
          },
        ],
      },
      ifWrong: {
        homeSentiment: isBallInPlay ? 5 : 88,
        awaySentiment: isBallInPlay ? 89 : 6,
        neutralSentiment: 11,
        headline: `BYLINE BLUNDER: ${overhangCm} CM SPHERICAL OVERHANG MISSED!`,
        punditVerdict: `Failing to inspect Cam 6 Spider vertical or Cam 7 Byline Rail caused a textbook Law 9.1 error.`,
        posts: [
          {
            handle: '@MatchdayPundit',
            displayName: 'Matchweek Forensics',
            badge: 'pundit',
            verified: true,
            text: `Look straight down the byline on Cam 7 — ${overhangCm} cm ${isBallInPlay ? 'still overhanging' : 'clear green grass past the line'}!`,
            likes: '24.5K',
            reposts: '5.4K',
            timeAgo: 'Just now',
          },
        ],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Template 4A: Procedural Tackle Intensity (Red vs Yellow)
// ---------------------------------------------------------------------------

function buildTackleIntensityBlitz(
  seed: number,
  home: ClubPreset,
  away: ClubPreset,
  weather: WeatherCondition,
  refName: string,
  rng: () => number
): VarIncident {
  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

  const isRedCard = rng() < 0.5;
  const contactFrame = randInt(66, 86);
  const contactTime = contactFrame / 50;
  const tackleX = round2(randRange(17.0, 29.0));
  const tackleZ = round2(randRange(-9.0, 9.0));
  const minute = `${randInt(16, 87)}'`;
  const scoreH = randInt(0, 2);
  const scoreA = randInt(0, 2);

  const tacklerStartOffset = isRedCard ? 6.4 : 4.1;
  const tacklerJoints = isRedCard
    ? { rightKneePitch: 0.04, rightHipPitch: 1.28, rightAnklePitch: -0.46, torsoPitch: 0.48 }
    : { rightKneePitch: 0.94, rightHipPitch: 0.78, rightAnklePitch: 0.14, torsoPitch: 0.28 };

  const actors: ActorConfig[] = [
    {
      id: `blitz-rc-def-${seed}`,
      name: away.dm.name,
      number: away.dm.number,
      role: 'defender',
      team: 'away',
      skinTone: away.dm.skinTone,
      hairColor: away.dm.hairColor,
      hairStyle: away.dm.hairStyle,
      bootColor: away.dm.bootColor,
      isCaptain: away.dm.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [round2(tackleX + tacklerStartOffset), 0, round2(tackleZ - 1.6)], yaw: 2.88, preset: 'sprint', stridePhase: 0 },
        { t: round2(contactTime - 0.45), pos: [round2(tackleX + (isRedCard ? 2.6 : 1.5)), 0, round2(tackleZ - 0.65)], yaw: 2.95, preset: 'sprint', stridePhase: 7 },
        { t: contactTime, pos: [round2(tackleX + 0.72), 0, round2(tackleZ - 0.1)], yaw: 3.04, preset: 'lungeTackle', hipsDrop: isRedCard ? 0.24 : 0.42, joints: tacklerJoints },
        { t: round2(contactTime + 0.35), pos: [round2(tackleX - 0.15), 0, round2(tackleZ + 0.15)], yaw: 2.7, preset: 'lungeTackle', hipsDrop: 0.45 },
        { t: 4.0, pos: [round2(tackleX - 0.3), 0, round2(tackleZ + 0.25)], yaw: 0.8, preset: 'armOut' },
      ],
    },
    {
      id: `blitz-rc-att-${seed}`,
      name: home.am.name,
      number: home.am.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.am.skinTone,
      hairColor: home.am.hairColor,
      hairStyle: home.am.hairStyle,
      bootColor: home.am.bootColor,
      isCaptain: home.am.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [round2(tackleX - 5.6), 0, tackleZ], yaw: 0, preset: 'sprint', stridePhase: 0 },
        { t: round2(contactTime - 0.18), pos: [round2(tackleX - 0.4), 0, tackleZ], yaw: 0.02, preset: 'kickWindup' },
        { t: contactTime, pos: [tackleX, 0, tackleZ], yaw: 0.35, preset: 'stumble' },
        { t: round2(contactTime + 0.35), pos: [round2(tackleX + 0.7), 0, round2(tackleZ + 0.45)], yaw: 1.4, preset: 'stumble', hipsDrop: 0.25 },
        { t: round2(contactTime + 0.78), pos: [round2(tackleX + 1.2), 0, round2(tackleZ + 0.75)], yaw: 1.9, preset: 'fall', hipsDrop: 0.65 },
        { t: 4.0, pos: [round2(tackleX + 1.3), 0, round2(tackleZ + 0.85)], yaw: 2.0, preset: 'fall', hipsDrop: 0.68 },
      ],
    },
    {
      id: `blitz-rc-cb-${seed}`,
      name: away.cb.name,
      number: away.cb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.cb.skinTone,
      hairColor: away.cb.hairColor,
      hairStyle: away.cb.hairStyle,
      bootColor: away.cb.bootColor,
      keyframes: [
        { t: 0.0, pos: [round2(tackleX + 5.5), 0, round2(tackleZ - 4.5)], yaw: 3.0, preset: 'jog', stridePhase: 0 },
        { t: contactTime, pos: [round2(tackleX + 4.2), 0, round2(tackleZ - 3.8)], yaw: 2.6, preset: 'jog', stridePhase: 6 },
        { t: 4.0, pos: [round2(tackleX + 2.5), 0, round2(tackleZ - 2.0)], yaw: 2.1, preset: 'idle' },
      ],
    },
    makeRefereeActor(`blitz-rc-ref-${seed}`, refName, [round2(tackleX - 2.0), 0, round2(tackleZ + 7.2)], [tackleX, 0, round2(tackleZ + 3.2)], round2(contactTime + 0.55)),
  ];

  const ballKeyframes: BallKeyframe[] = [
    { t: 0.0, pos: [round2(tackleX - 5.3), 0.11, tackleZ], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 5 },
    { t: contactTime, pos: [round2(tackleX + 0.15), 0.14, round2(tackleZ + 0.18)], spinAxis: [1, 0, 0] as [number, number, number], spinRate: 12 },
    { t: round2(contactTime + 0.75), pos: [round2(tackleX - 0.8), 0.11, round2(tackleZ + 2.5)], spinAxis: [1, 0, 0] as [number, number, number], spinRate: 8 },
    { t: 4.0, pos: [round2(tackleX - 2.2), 0.11, round2(tackleZ + 4.8)], spinAxis: [1, 0, 0] as [number, number, number], spinRate: 2 },
  ];

  const cameras: CameraPreset[] = [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Master Tactical Wide',
      shortLabel: 'Wide TV',
      fov: 40,
      basePos: [tackleX, 17.5, 31.0],
      targetPos: [tackleX, 0.5, tackleZ],
      followBall: 0.25,
      lensType: '24mm Broadcast',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Midfield High Tactical',
      shortLabel: 'Mid High',
      fov: 28,
      basePos: [tackleX, 11.0, 27.0],
      targetPos: [tackleX, 0.5, tackleZ],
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
      targetPos: [tackleX, 0.4, tackleZ],
      followBall: 0.1,
      lensType: '200mm Telephoto',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Shin-Level',
      shortLabel: 'Low Reverse',
      fov: 20,
      basePos: [round2(tackleX + 4.5), 1.0, round2(tackleZ - 9.0)],
      targetPos: [tackleX, 0.35, tackleZ],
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
      basePos: [tackleX, 1.8, 23.0],
      targetPos: [tackleX, 0.45, tackleZ],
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
      basePos: [tackleX, 14.0, tackleZ],
      targetPos: [tackleX, 0.3, tackleZ],
      followBall: 0.05,
      lensType: '24mm Overhead',
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Far Touchline Rail',
      shortLabel: 'Far Rail',
      fov: 22,
      basePos: [tackleX, 1.6, -23.0],
      targetPos: [tackleX, 0.4, tackleZ],
      followBall: 0,
      lensType: '150mm Far Rail',
    },
  ];

  const rulingOptions: RulingOption[] = [
    {
      id: 'blitz-rc-ofr-red',
      label: 'RECOMMEND OFR: RED CARD (SERIOUS FOUL PLAY)',
      sublabel: 'High-speed straight-leg studs impact above ankle endangers opponent safety.',
      actionType: 'RECOMMEND_OFR',
      lawReference: 'IFAB Law 12.3 — Serious Foul Play (OFR Mandatory)',
    },
    {
      id: 'blitz-rc-confirm-yellow',
      label: 'CONFIRM ON-FIELD: YELLOW CARD ONLY',
      sublabel: '1.0x speed confirms controlled pace, bent knee, and low shin brush (reckless, not SFP).',
      actionType: 'CONFIRM_ON_FIELD',
      lawReference: 'IFAB Law 12.3 — Reckless Caution Confirmed',
    },
    {
      id: 'blitz-rc-factual-red',
      label: 'FACTUAL OVERTURN: DIRECT RED CARD',
      sublabel: 'Issue red card directly from VOR without sending referee to monitor.',
      actionType: 'FACTUAL_OVERTURN',
      lawReference: 'VAR Protocol — Disciplinary Decisions Require OFR',
    },
  ];

  const correctId = isRedCard ? 'blitz-rc-ofr-red' : 'blitz-rc-confirm-yellow';
  const preferredActionType = isRedCard ? 'RECOMMEND_OFR' : 'CONFIRM_ON_FIELD';

  return {
    id: `blitz-red_card-${seed}`,
    index: 100 + (seed % 900),
    title: `BLITZ · ${home.code} vs ${away.code} Tackle Intensity`,
    subtitle: isRedCard
      ? 'High-velocity straight-leg studs lunge vs. 1.0x speed intensity audit'
      : 'Slow-mo freeze-frame looks dramatic, verify 1.0x pace and knee bend',
    category: 'red_card',
    difficulty: 'TIGHT',
    competition: 'VAR Blitz · Premier League',
    stadium: home.stadium,
    minute,
    homeTeam: { name: home.name, code: home.code, score: scoreH, kit: home.kit },
    awayTeam: { name: away.name, code: away.code, score: scoreA, kit: away.kit },
    weather,
    isProcedural: true,
    blitzSeed: seed,
    durationSec: 4.0,
    fps: PITCH.FPS,
    defaultFrame: contactFrame,
    onFieldCall: {
      decision: 'YELLOW CARD (RECKLESS)',
      detail: `Referee cautioned ${away.dm.name} for a late challenge on ${home.am.name}.`,
      flagStatus: 'NO FLAG',
    },
    commsTranscript: [
      { tLabel: '00:02', speaker: 'REF', text: 'Late challenge — showing yellow card for reckless foul.' },
      { tLabel: '00:06', speaker: 'VAR', text: 'Checking potential Serious Foul Play. Roll 1.0x real-time first to assess speed and force.' },
      { tLabel: '00:12', speaker: 'RO', text: `Isolating Frame ${contactFrame} on Low Reverse Cam 4 and Touchline Cam 5.` },
      {
        tLabel: '00:18',
        speaker: 'VAR',
        text: isRedCard
          ? 'Locked straight leg, studs elevated above ankle at high pace — recommending OFR for Red Card!'
          : 'Bent knee, low boot, and moderate 1.0x speed — does not meet Serious Foul Play threshold. Confirm Yellow.',
      },
    ],
    toolsEnabled: {
      offsideLines: false,
      boxLineLaser: false,
      goalBylineLaser: false,
      saotSkeleton: false,
      contactMarker: true,
    },
    focusCenter: [tackleX, 0.45, tackleZ],
    actors,
    ballKeyframes,
    cameras,
    rulingOptions,
    timelineEvents: [
      {
        frame: contactFrame,
        type: 'impact',
        label: isRedCard ? 'High Studs Impact (SFP)' : 'Glancing Shin Contact (Low Force)',
        pos: [tackleX, 0.25, tackleZ],
        intensity: isRedCard ? 1.0 : 0.72,
        sound: 'slide',
        fx: isRedCard ? 'shock_ring' : weather === 'drizzle' ? 'water_spray' : 'turf_divot',
      },
      {
        frame: Math.min(198, contactFrame + 28),
        type: 'whistle',
        label: 'Referee Whistle',
        pos: [tackleX, 0.1, tackleZ + 3.2],
        intensity: 0.75,
        sound: 'whistle',
      },
    ],
    groundTruth: {
      correctRulingId: correctId,
      preferredActionType,
      summaryTitle: isRedCard ? 'RED CARD (SERIOUS FOUL PLAY)' : 'CONFIRM: YELLOW CARD ONLY',
      technicalExplanation: isRedCard
        ? `Real-time 1.0x playback and Cam 4/5 at Frame ${contactFrame} confirm ${away.dm.name} lunges at high velocity with a locked straight right knee (0.04 rad) driving elevated studs into ${home.am.name}'s shin — Serious Foul Play requiring OFR.`
        : `While a freeze-frame at Frame ${contactFrame} looks fierce, 1.0x real-time speed and Cam 4/5 prove ${away.dm.name}'s knee stays bent (0.94 rad) with low heel height and glancing force — confirming the on-field Yellow Card.`,
      lawArticle: 'IFAB Law 12.3 (Serious Foul Play vs. Reckless)',
      contactFrame,
      keyCameraIds: ['cam4_low_reverse', 'cam5_touchline'],
      needsRealTimeCheck: true,
      spatialTruth: {
        label: 'Tackle Biomechanics',
        measuredValue: isRedCard ? 'Locked Knee (0.04 rad) · High Force' : 'Bent Knee (0.94 rad) · Low Force',
        detail: isRedCard
          ? `Straight-leg studs contact ~30cm off turf at high closing speed (Frame ${contactFrame}).`
          : `Low boot contact with bent trailing knee and minimal follow-through (Frame ${contactFrame}).`,
        focusPoint: [tackleX, 0.28, tackleZ],
      },
    },
    fanReactions: {
      ifCorrect: {
        homeSentiment: isRedCard ? 93 : 42,
        awaySentiment: isRedCard ? 15 : 86,
        neutralSentiment: 88,
        headline: isRedCard ? `RED CARD AFTER OFR: STUDS-UP LUNGE PUNISHED` : `COMMON SENSE AT 1.0X: YELLOW CARD CONFIRMED`,
        punditVerdict: isRedCard
          ? `Checking both 1.0x speed and Cam 4 reverse made the locked leg undeniable — textbook SFP OFR.`
          : `Resisting the slow-mo illusion at 1.0x real-time saved the match from an unjust red card.`,
        posts: [
          {
            handle: '@RefWatchWeekly',
            displayName: 'Ref Watch Weekly',
            badge: 'pundit',
            verified: true,
            text: isRedCard
              ? `Speed + straight leg + high studs on Cam 4 = clear OFR for Red Card.`
              : `1.0x playback proved zero excessive force and a clearly bent knee. Yellow card spot on.`,
            likes: '14.2K',
            reposts: '2.1K',
            timeAgo: 'Just now',
          },
        ],
      },
      ifWrong: {
        homeSentiment: isRedCard ? 10 : 84,
        awaySentiment: isRedCard ? 85 : 12,
        neutralSentiment: 12,
        headline: isRedCard ? `HOW WAS THAT NOT A RED CARD?!` : `SLOW-MO ILLUSION CONNS VAR INTO HARSH RED`,
        punditVerdict: isRedCard
          ? `High-speed straight-leg studs contact missed or wrong OFR protocol.`
          : `Evaluating tackle force strictly in slow-mo without 1.0x speed context led to the wrong call.`,
        posts: [
          {
            handle: '@RefWatchWeekly',
            displayName: 'Ref Watch Weekly',
            badge: 'pundit',
            verified: true,
            text: `You MUST evaluate intensity at 1.0x speed alongside Cam 4/5 reverse angles.`,
            likes: '22.0K',
            reposts: '4.6K',
            timeAgo: 'Just now',
          },
        ],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Template 4B: Procedural Handball Silhouette
// ---------------------------------------------------------------------------

function buildHandballBlitz(
  seed: number,
  home: ClubPreset,
  away: ClubPreset,
  weather: WeatherCondition,
  refName: string,
  rng: () => number
): VarIncident {
  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

  const isPenalty = rng() < 0.5;
  const contactFrame = randInt(70, 88);
  const contactTime = contactFrame / 50;
  const defX = round2(randRange(43.2, 46.8));
  const defZ = round2(randRange(-4.0, 4.0));
  const minute = `${randInt(20, 89)}'`;
  const scoreH = randInt(0, 2);
  const scoreA = randInt(0, 2);

  const shooterX = round2(defX - 6.4);
  const shooterZ = round2(defZ - 1.1);
  const shotFrame = contactFrame - 18;
  const shotTime = shotFrame / 50;

  const impactPos: [number, number, number] = isPenalty
    ? [round2(defX + 0.12), 1.65, round2(defZ + 0.52)]
    : [round2(defX - 0.18), 1.05, defZ];

  const actors: ActorConfig[] = [
    {
      id: `blitz-hb-def-${seed}`,
      name: away.cb.name,
      number: away.cb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.cb.skinTone,
      hairColor: away.cb.hairColor,
      hairStyle: away.cb.hairStyle,
      bootColor: away.cb.bootColor,
      isCaptain: away.cb.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [round2(defX + 0.5), 0, round2(defZ - 0.6)], yaw: 2.95, preset: 'jog', stridePhase: 0 },
        {
          t: contactTime,
          pos: [defX, isPenalty ? 0.34 : 0, defZ],
          yaw: 2.95,
          preset: isPenalty ? 'armOut' : 'armTucked',
          hipsDrop: isPenalty ? 0.0 : 0.06,
          joints: isPenalty
            ? { leftShoulderRoll: 1.48, leftShoulderPitch: 0.8, leftElbowPitch: -0.14 }
            : {
                torsoPitch: 0.16,
                leftShoulderPitch: 0.05,
                leftShoulderRoll: 0.04,
                leftElbowPitch: -1.25,
                rightShoulderPitch: 0.05,
                rightShoulderRoll: -0.04,
                rightElbowPitch: -1.25,
              },
        },
        { t: round2(contactTime + 0.45), pos: [defX, 0, defZ], yaw: 2.85, preset: 'armTucked' },
        { t: 4.0, pos: [round2(defX - 0.3), 0, defZ], yaw: 2.8, preset: 'idle' },
      ],
    },
    {
      id: `blitz-hb-att-${seed}`,
      name: home.am.name,
      number: home.am.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.am.skinTone,
      hairColor: home.am.hairColor,
      hairStyle: home.am.hairStyle,
      bootColor: home.am.bootColor,
      isCaptain: home.am.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [round2(shooterX - 2.4), 0, round2(shooterZ - 0.5)], yaw: 0.16, preset: 'sprint', stridePhase: 0 },
        { t: round2(shotTime - 0.12), pos: [round2(shooterX - 0.3), 0, shooterZ], yaw: 0.16, preset: 'kickWindup' },
        { t: shotTime, pos: [shooterX, 0, shooterZ], yaw: 0.16, preset: 'kickStrike' },
        { t: round2(shotTime + 0.3), pos: [round2(shooterX + 0.6), 0, round2(shooterZ + 0.1)], yaw: 0.12, preset: 'kickFollow' },
        { t: 4.0, pos: [round2(shooterX + 3.0), 0, round2(shooterZ + 0.3)], yaw: 0.05, preset: 'armOut' },
      ],
    },
    {
      id: `blitz-hb-gk-${seed}`,
      name: away.gk.name,
      number: away.gk.number,
      role: 'goalkeeper',
      team: 'away',
      skinTone: away.gk.skinTone,
      hairColor: away.gk.hairColor,
      hairStyle: away.gk.hairStyle,
      bootColor: away.gk.bootColor,
      glovesColor: away.gk.glovesColor,
      keyframes: [
        { t: 0.0, pos: [51.2, 0, 0.2], yaw: Math.PI, preset: 'idle' },
        { t: contactTime, pos: [50.8, 0, round2(defZ * 0.4)], yaw: 3.0, preset: 'shield' },
        { t: 4.0, pos: [50.7, 0, round2(defZ * 0.4)], yaw: 2.95, preset: 'idle' },
      ],
    },
    makeRefereeActor(`blitz-hb-ref-${seed}`, refName, [32.5, 0, round2(defZ + 3.5)], [36.5, 0, round2(defZ + 2.5)], round2(contactTime + 0.5)),
  ];

  const ballKeyframes: BallKeyframe[] = [
    { t: 0.0, pos: [round2(shooterX - 2.1), 0.11, round2(shooterZ - 0.4)], spinAxis: [0, 0, 1] as [number, number, number], spinRate: 4 },
    { t: shotTime, pos: [round2(shooterX + 0.2), 0.18, shooterZ], spinAxis: [0, 1, 0] as [number, number, number], spinRate: 18 },
    { t: contactTime, pos: impactPos, spinAxis: [0, 1, 0] as [number, number, number], spinRate: 22 },
    { t: round2(contactTime + 0.7), pos: [round2(defX - 2.8), 0.4, round2(defZ - 3.6)], spinAxis: [1, 0, 1] as [number, number, number], spinRate: 12 },
    { t: 4.0, pos: [round2(defX - 5.2), 0.11, round2(defZ - 5.2)], spinAxis: [1, 0, 1] as [number, number, number], spinRate: 2 },
  ];

  const cameras: CameraPreset[] = [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 32,
      basePos: [31.5, 14.0, 32.0],
      targetPos: [defX, 1.1, defZ],
      followBall: 0.3,
      lensType: '28mm Broadcast',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Side Silhouette Profile',
      shortLabel: 'Side Profile',
      fov: 20,
      basePos: [defX, 2.4, 22.0],
      targetPos: [defX, 1.2, defZ],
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
      targetPos: [defX, 1.2, defZ],
      followBall: 0.1,
      lensType: '50mm Goal Net',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Angle',
      shortLabel: 'Low Reverse',
      fov: 24,
      basePos: [round2(defX - 6.5), 1.4, round2(defZ - 9.5)],
      targetPos: [defX, 1.2, defZ],
      followBall: 0.08,
      lensType: '85mm Reverse',
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Touchline Silhouette Iso',
      shortLabel: 'Touchline',
      fov: 22,
      basePos: [defX, 2.0, -21.0],
      targetPos: [defX, 1.25, defZ],
      followBall: 0,
      handheldSway: 0.04,
      lensType: '150mm Touchline Iso',
      recommended: true,
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Overhead Silhouette',
      shortLabel: 'Spider Cam',
      fov: 28,
      basePos: [defX, 13.5, defZ],
      targetPos: [defX, 1.0, defZ],
      followBall: 0,
      lensType: '24mm Overhead Rig',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Shooter Sightline',
      shortLabel: 'Shooter POV',
      fov: 30,
      basePos: [round2(shooterX - 2.0), 1.7, shooterZ],
      targetPos: [defX, 1.25, defZ],
      followBall: 0,
      lensType: '50mm Sightline',
    },
  ];

  const rulingOptions: RulingOption[] = [
    {
      id: 'blitz-hb-ofr-pen',
      label: 'RECOMMEND OFR: PENALTY AWARDED (HANDBALL)',
      sublabel: 'Defender raises left arm unnaturally away from silhouette above shoulder height.',
      actionType: 'RECOMMEND_OFR',
      lawReference: 'IFAB Law 12.1 — Handball (OFR Required)',
    },
    {
      id: 'blitz-hb-confirm',
      label: 'CONFIRM ON-FIELD: NO PENALTY (NATURAL SILHOUETTE)',
      sublabel: 'Both arms pinned flush against ribcage on close-range blast; natural body profile.',
      actionType: 'CONFIRM_ON_FIELD',
      lawReference: 'IFAB Law 12.1 — Natural Body Silhouette',
    },
    {
      id: 'blitz-hb-factual-pen',
      label: 'FACTUAL OVERTURN: DIRECT PENALTY (HANDBALL)',
      sublabel: 'Award penalty directly from VOR without referee monitor review.',
      actionType: 'FACTUAL_OVERTURN',
      lawReference: 'VAR Protocol — Subjective Handball Requires OFR',
    },
  ];

  const correctId = isPenalty ? 'blitz-hb-ofr-pen' : 'blitz-hb-confirm';
  const preferredActionType = isPenalty ? 'RECOMMEND_OFR' : 'CONFIRM_ON_FIELD';

  return {
    id: `blitz-handball-${seed}`,
    index: 100 + (seed % 900),
    title: `BLITZ · ${home.code} vs ${away.code} Box Handball Check`,
    subtitle: isPenalty
      ? 'Jumping defender extends arm high away from torso to block cross/shot'
      : 'Close-range driven strike hits defender ribcage with arms tucked',
    category: 'handball',
    difficulty: 'STANDARD',
    competition: 'VAR Blitz · Premier League',
    stadium: home.stadium,
    minute,
    homeTeam: { name: home.name, code: home.code, score: scoreH, kit: home.kit },
    awayTeam: { name: away.name, code: away.code, score: scoreA, kit: away.kit },
    weather,
    isProcedural: true,
    blitzSeed: seed,
    durationSec: 4.0,
    fps: PITCH.FPS,
    defaultFrame: contactFrame,
    onFieldCall: {
      decision: 'NO PENALTY — PLAY ON',
      detail: `Referee waved away handball appeals against ${away.cb.name} inside the box.`,
      flagStatus: 'NO FLAG',
    },
    commsTranscript: [
      { tLabel: '00:02', speaker: 'REF', text: 'Corner only — hit his chest/tucked side for me!' },
      { tLabel: '00:06', speaker: 'VAR', text: `Checking handball silhouette at Frame ${contactFrame}. Give me Cam 2 Side Profile and Cam 6 Spider.` },
      {
        tLabel: '00:13',
        speaker: 'VAR',
        text: isPenalty
          ? 'Left arm raised cleanly outside the torso silhouette! Recommending On-Field Review for a penalty.'
          : '1.0x speed confirms 0.36s reaction window and elbows pinned to ribs on Cam 2 & 6. Confirm No Penalty.',
      },
    ],
    toolsEnabled: {
      offsideLines: false,
      boxLineLaser: false,
      goalBylineLaser: false,
      saotSkeleton: false,
      contactMarker: true,
    },
    focusCenter: [defX, 1.2, defZ],
    actors,
    ballKeyframes,
    cameras,
    rulingOptions,
    timelineEvents: [
      {
        frame: shotFrame,
        type: 'kick',
        label: `Driven Strike (${home.am.name})`,
        pos: [shooterX + 0.2, 0.18, shooterZ],
        intensity: 0.85,
        sound: 'kick',
        fx: 'turf_divot',
      },
      {
        frame: contactFrame,
        type: 'handball',
        label: isPenalty ? 'Raised Forearm Barrier' : 'Ribcage / Tucked Sleeve Block',
        pos: impactPos,
        intensity: 0.95,
        sound: 'gasp',
        fx: 'shock_ring',
      },
    ],
    groundTruth: {
      correctRulingId: correctId,
      preferredActionType,
      summaryTitle: isPenalty ? 'PENALTY AWARDED (UNNATURAL HANDBALL)' : 'CONFIRM: NO PENALTY (NATURAL SILHOUETTE)',
      technicalExplanation: isPenalty
        ? `At Frame ${contactFrame}, ${away.cb.name} elevates his left arm well outside his natural silhouette to block the strike. Subjective handball calls require recommending an OFR.`
        : `Side Profile (Cam 2) and Spider Cam (Cam 6) confirm ${away.cb.name} tucked both arms flush against his ribs on a close-range 6.4m blast — zero unnatural silhouette expansion.`,
      lawArticle: 'IFAB Law 12.1 (Handball — Silhouette & Proximity)',
      kickFrame: shotFrame,
      contactFrame,
      keyCameraIds: ['cam2_offside', 'cam5_touchline', 'cam6_spider'],
      needsRealTimeCheck: true,
      spatialTruth: {
        label: 'Law 12 Silhouette Check',
        measuredValue: isPenalty ? 'Unnatural Extended Arm' : 'Natural Tucked Silhouette',
        detail: isPenalty
          ? `Outstretched arm strikes ball at [${impactPos.join(', ')}] away from body.`
          : `Close-range shot deflected off rib-pinned arm inside torso profile.`,
        focusPoint: impactPos,
      },
    },
    fanReactions: {
      ifCorrect: {
        homeSentiment: isPenalty ? 92 : 34,
        awaySentiment: isPenalty ? 14 : 89,
        neutralSentiment: 87,
        headline: isPenalty ? `OFR PENALTY GIVEN FOR RAISED ARM` : `NATURAL SILHOUETTE CONFIRMED ON BLITZ CHECK`,
        punditVerdict: isPenalty
          ? `Clear arm abduction away from torso spotted cleanly on Cam 2 & Cam 5.`
          : `Pinned arms from 6.4 metres away — textbook Law 12 common sense.`,
        posts: [
          {
            handle: '@Law12Podcast',
            displayName: 'Law 12 Breakdown',
            badge: 'pundit',
            verified: true,
            text: isPenalty
              ? `Textbook OFR — arm clearly extends outside the shoulder profile.`
              : `Elbows glued to ribs at 0.36s flight time. Great confirmation.`,
            likes: '11.4K',
            reposts: '1.8K',
            timeAgo: 'Just now',
          },
        ],
      },
      ifWrong: {
        homeSentiment: isPenalty ? 8 : 85,
        awaySentiment: isPenalty ? 87 : 9,
        neutralSentiment: 12,
        headline: isPenalty ? `BLATANT HANDBALL BARRIER MISSED` : `HARSH HANDBALL PENALTY GIVEN ON PINNED ARMS`,
        punditVerdict: `Cam 2 and Cam 6 side/overhead silhouettes clearly demonstrate the Law 12 boundary.`,
        posts: [
          {
            handle: '@Law12Podcast',
            displayName: 'Law 12 Breakdown',
            badge: 'pundit',
            verified: true,
            text: `Cam 2 Side Profile and 1.0x speed make this silhouette decision unmistakable.`,
            likes: '19.8K',
            reposts: '4.1K',
            timeAgo: 'Just now',
          },
        ],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Template 5: Procedural Goal-Line Technology (GLT) Millimeter Save / Goal
// ---------------------------------------------------------------------------

function buildGltBlitz(
  seed: number,
  home: ClubPreset,
  away: ClubPreset,
  weather: WeatherCondition,
  refName: string,
  rng: () => number
): VarIncident {
  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

  const isGoal = rng() < 0.5;
  const absMarginMm = Math.round(randRange(1.2, 4.5) * 10) / 10;
  const marginMm = isGoal ? absMarginMm : -absMarginMm;
  const absMmStr = absMarginMm.toFixed(1);
  const signedMmStr = isGoal ? `+${absMmStr}` : `-${absMmStr}`;

  const apexFrame = randInt(72, 86);
  const apexTime = apexFrame / 50;
  const headTime = round2(apexTime - 0.48);
  const crossTime = round2(apexTime - 1.04);
  const clearTime = round2(apexTime + 0.78);

  const apexY = round2(randRange(0.28, 0.85));
  const apexZ = round2(randRange(-1.45, 1.45));
  const ballCenterX = round4(PITCH.RIGHT_GOAL_LINE_X + PITCH.BALL_RADIUS + marginMm / 1000);
  const trailingEdgeX = round4(ballCenterX - PITCH.BALL_RADIUS);

  const onFieldGoal = rng() < 0.5;
  const minute = `${randInt(24, 90)}'`;
  const scoreH = randInt(0, 2);
  const scoreA = randInt(0, 2);

  const crossSide = apexZ >= 0 ? -1 : 1;
  const crossZ = crossSide * round2(randRange(7.5, 9.5));
  const divePreset = apexZ >= 0 ? 'diveLeft' : 'diveRight';

  const actors: ActorConfig[] = [
    {
      id: `blitz-glt-gk-${seed}`,
      name: away.gk.name,
      number: away.gk.number,
      role: 'goalkeeper',
      team: 'away',
      skinTone: away.gk.skinTone,
      hairColor: away.gk.hairColor,
      hairStyle: away.gk.hairStyle,
      bootColor: away.gk.bootColor,
      glovesColor: away.gk.glovesColor,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [52.1, 0, round2(-apexZ * 0.4)], yaw: Math.PI, preset: 'idle' },
        { t: headTime, pos: [52.15, 0, round2(-apexZ * 0.25)], yaw: Math.PI, preset: 'shield' },
        { t: round2(apexTime - 0.16), pos: [52.26, 0.12, round2(apexZ * 0.25)], yaw: 2.95, preset: divePreset, hipsDrop: 0.44 },
        { t: apexTime, pos: [52.36, 0.24, round2(apexZ * 0.45)], yaw: 2.9, preset: divePreset, hipsDrop: 0.62 },
        { t: round2(apexTime + 0.46), pos: [52.12, 0, round2(apexZ * 0.8)], yaw: 2.75, preset: 'fall', hipsDrop: 0.72 },
        { t: 4.0, pos: [51.3, 0, round2(apexZ * 0.4)], yaw: 3.0, preset: 'idle' },
      ],
    },
    {
      id: `blitz-glt-st-${seed}`,
      name: home.st.name,
      number: home.st.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.st.skinTone,
      hairColor: home.st.hairColor,
      hairStyle: home.st.hairStyle,
      bootColor: home.st.bootColor,
      isCaptain: home.st.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [44.2, 0, round2(-apexZ * 1.4)], yaw: 0.14 * crossSide, preset: 'sprint', stridePhase: 0 },
        { t: headTime, pos: [49.1, 0.42, round2(-apexZ * 0.6)], yaw: 0.1 * crossSide, preset: 'headerJump' },
        { t: round2(headTime + 0.4), pos: [49.7, 0, round2(-apexZ * 0.4)], yaw: 0.05, preset: 'stumble', hipsDrop: 0.2 },
        { t: round2(apexTime + 0.54), pos: [50.2, 0, round2(apexZ * 0.9)], yaw: -0.45, preset: isGoal ? 'celebrate' : 'armOut' },
        { t: 4.0, pos: [50.4, 0, round2(apexZ * 1.4)], yaw: -0.7, preset: isGoal ? 'celebrate' : 'armOut' },
      ],
    },
    {
      id: `blitz-glt-wg-${seed}`,
      name: home.wg.name,
      number: home.wg.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.wg.skinTone,
      hairColor: home.wg.hairColor,
      hairStyle: home.wg.hairStyle,
      bootColor: home.wg.bootColor,
      keyframes: [
        { t: 0.0, pos: [41.2, 0, round2(crossZ + crossSide * 1.4)], yaw: -crossSide * 0.35, preset: 'sprint', stridePhase: 0 },
        { t: round2(crossTime - 0.1), pos: [44.1, 0, round2(crossZ + crossSide * 0.2)], yaw: -crossSide * 0.75, preset: 'kickWindup' },
        { t: crossTime, pos: [44.45, 0, crossZ], yaw: -crossSide * 0.95, preset: 'kickStrike' },
        { t: round2(crossTime + 0.33), pos: [44.9, 0, round2(crossZ - crossSide * 0.4)], yaw: -crossSide * 1.1, preset: 'kickFollow' },
        { t: 4.0, pos: [47.8, 0, round2(crossZ * 0.35)], yaw: -crossSide * 0.3, preset: isGoal ? 'celebrate' : 'idle' },
      ],
    },
    {
      id: `blitz-glt-cb-${seed}`,
      name: away.cb.name,
      number: away.cb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.cb.skinTone,
      hairColor: away.cb.hairColor,
      hairStyle: away.cb.hairStyle,
      bootColor: away.cb.bootColor,
      isCaptain: away.cb.isCaptain,
      keyframes: [
        { t: 0.0, pos: [46.2, 0, round2(-apexZ * 0.3)], yaw: 2.7, preset: 'jog', stridePhase: 0 },
        { t: headTime, pos: [49.4, 0, round2(-apexZ * 0.1)], yaw: 2.9, preset: 'headerJump' },
        { t: round2(clearTime - 0.12), pos: [47.2, 0, round2(apexZ * 1.3 + 0.6)], yaw: 2.5, preset: 'kickWindup' },
        { t: clearTime, pos: [46.8, 0, round2(apexZ * 1.35 + 0.4)], yaw: 2.4, preset: 'kickStrike' },
        { t: 4.0, pos: [46.2, 0, round2(apexZ * 1.1)], yaw: 0.2, preset: 'armOut' },
      ],
    },
    {
      id: `blitz-glt-ar-${seed}`,
      name: 'AR1 Goal-Line Official',
      number: 0,
      role: 'assistant',
      team: 'official',
      skinTone: '#ecc4a5',
      hairColor: '#3a2c22',
      hairStyle: 'short',
      bootColor: '#111111',
      keyframes: [
        { t: 0.0, pos: [48.5, 0, 34.4], yaw: -1.57, preset: 'refRun', stridePhase: 0 },
        { t: apexTime, pos: [52.5, 0, 34.4], yaw: -1.57, preset: 'idle' },
        { t: 4.0, pos: [52.5, 0, 34.4], yaw: -1.57, preset: 'idle' },
      ],
    },
    makeRefereeActor(`blitz-glt-ref-${seed}`, refName, [37.5, 0, 2.5], [43.5, 0, 1.5], round2(apexTime + 1.05)),
  ];

  const ballKeyframes: BallKeyframe[] = [
    { t: 0.0, pos: [43.2, 0.11, round2(crossZ + crossSide * 0.6)], spinAxis: [0, 0, 1], spinRate: 5 },
    { t: crossTime, pos: [44.6, 0.35, crossZ], spinAxis: [1, 0, -0.3 * crossSide], spinRate: 16 },
    { t: headTime, pos: [49.2, 2.1, round2(-apexZ * 0.55)], spinAxis: [0, 1, 0.2], spinRate: 18 },
    { t: round2(apexTime - 0.22), pos: [51.5, round2(apexY + 0.72), round2(apexZ * 0.45)], spinAxis: [0, 0, 1], spinRate: 20 },
    { t: apexTime, pos: [ballCenterX, apexY, apexZ], spinAxis: [0, 1, 0], spinRate: 8 },
    { t: round2(apexTime + 0.28), pos: [50.7, round2(Math.max(0.32, apexY + 0.1)), round2(apexZ * 1.15)], spinAxis: [1, 0, 0], spinRate: 14 },
    { t: clearTime, pos: [46.8, 0.22, round2(apexZ * 1.35 + 0.3)], spinAxis: [0, 0, 1], spinRate: 16 },
    { t: 4.0, pos: [38.5, 0.11, round2(apexZ * 1.5 - 3.6)], spinAxis: [0, 0, 1], spinRate: 4 },
  ];

  const cameras: CameraPreset[] = [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 38,
      basePos: [40.0, 16.5, 30.0],
      targetPos: [50.5, 0.8, 0.0],
      followBall: 0.25,
      lensType: '24mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Six-Yard Box Tactical',
      shortLabel: 'Box High',
      fov: 28,
      basePos: [45.0, 8.5, 22.0],
      targetPos: [52.0, 0.6, apexZ * 0.5],
      followBall: 0.08,
      lensType: '85mm Telephoto',
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Behind Goal Net Cam',
      shortLabel: 'Behind Goal',
      fov: 32,
      basePos: [56.2, 1.75, apexZ],
      targetPos: [52.2, apexY, apexZ],
      followBall: 0.05,
      lensType: '35mm Goal-Net Cam',
      recommended: true,
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Goal Post',
      shortLabel: 'Low Reverse',
      fov: 18,
      basePos: [52.5, 0.95, -7.2],
      targetPos: [52.5, apexY, apexZ],
      followBall: 0,
      lensType: '150mm Post-Line',
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Touchline Steadicam',
      shortLabel: 'Touchline',
      fov: 24,
      basePos: [50.5, 1.8, 17.5],
      targetPos: [52.4, apexY, apexZ],
      followBall: 0.1,
      handheldSway: 0.04,
      lensType: '120mm Steadicam',
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Overhead Goal-Line',
      shortLabel: 'Spider Cam',
      fov: 16,
      basePos: [52.5, 11.5, apexZ],
      targetPos: [52.5, apexY, apexZ],
      followBall: 0,
      lensType: '50mm Vertical Optical',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'GLT Goal-Line Rail (X=52.50)',
      shortLabel: 'Goal Rail',
      fov: 13,
      basePos: [52.5, 1.15, 14.5],
      targetPos: [52.5, apexY, apexZ],
      followBall: 0,
      lensType: '200mm Hawk-Eye Rail',
      recommended: true,
    },
  ];

  const needsOverturn = isGoal !== onFieldGoal;
  const preferredActionType = needsOverturn ? 'FACTUAL_OVERTURN' : 'CONFIRM_ON_FIELD';
  const correctId = isGoal
    ? needsOverturn
      ? 'blitz-glt-overturn-goal'
      : 'blitz-glt-confirm-goal'
    : needsOverturn
      ? 'blitz-glt-overturn-nogoal'
      : 'blitz-glt-confirm-nogoal';

  const optOverturn: RulingOption = !onFieldGoal
    ? {
        id: isGoal ? 'blitz-glt-overturn-goal' : 'blitz-glt-overturn-goal-wrong',
        label: 'FACTUAL OVERTURN: GOAL AWARDED (GLT CONFIRMED)',
        sublabel: isGoal
          ? `GLT Replay confirms trailing edge X=${trailingEdgeX.toFixed(4)}m cleared X=52.5000m by +${absMmStr} mm at Frame ${apexFrame}.`
          : `Overturn clearance and award goal at Frame ${apexFrame}.`,
        actionType: 'FACTUAL_OVERTURN',
        lawReference: 'IFAB Law 10.1 & GLT Protocol — Whole Ball Over Line',
      }
    : {
        id: isGoal ? 'blitz-glt-overturn-nogoal-wrong' : 'blitz-glt-overturn-nogoal',
        label: 'FACTUAL OVERTURN: NO GOAL (SHORT OF CROSSING)',
        sublabel: !isGoal
          ? `GLT Replay proves trailing edge X=${trailingEdgeX.toFixed(4)}m remained ${absMmStr} mm short of X=52.5000m at Frame ${apexFrame}.`
          : `Disallow on-field goal as short of crossing goal line.`,
        actionType: 'FACTUAL_OVERTURN',
        lawReference: 'IFAB Law 10.1 & GLT Protocol — Factual No Goal',
      };

  const optConfirm: RulingOption = onFieldGoal
    ? {
        id: isGoal ? 'blitz-glt-confirm-goal' : 'blitz-glt-confirm-goal-wrong',
        label: 'CONFIRM ON-FIELD: GOAL STANDS (GLT CONFIRMED)',
        sublabel: isGoal
          ? `GLT confirms whole sphere crossed X=52.5000m by +${absMmStr} mm before keeper clawed it back.`
          : `Uphold on-field goal call across X=52.5000m.`,
        actionType: 'CONFIRM_ON_FIELD',
        lawReference: 'IFAB Law 10.1 — Goal Confirmed',
      }
    : {
        id: isGoal ? 'blitz-glt-confirm-nogoal-wrong' : 'blitz-glt-confirm-nogoal',
        label: 'CONFIRM ON-FIELD: NO GOAL (CLEARANCE STANDS)',
        sublabel: !isGoal
          ? `GLT confirms ball remained ${absMmStr} mm short of crossing X=52.5000m.`
          : `Uphold on-field no-goal call despite goal-line scramble.`,
        actionType: 'CONFIRM_ON_FIELD',
        lawReference: 'IFAB Law 10.1 — No Goal Confirmed',
      };

  const optTrapOfr: RulingOption = {
    id: 'blitz-glt-ofr-trap',
    label: 'RECOMMEND OFR: REFEREE MONITOR CHECK ON GOAL LINE',
    sublabel: 'Send referee to pitchside monitor to judge millimeter GLT overhang.',
    actionType: 'RECOMMEND_OFR',
    lawReference: 'VAR Protocol — Factual GLT Calls Bypass OFR',
  };

  return {
    id: `blitz-goal_line-glt-${seed}`,
    index: 100 + (seed % 900),
    title: `BLITZ · ${home.code} vs ${away.code} GLT Millimeter Check`,
    subtitle: `${signedMmStr} mm ${isGoal ? 'across X=52.50m' : 'short of crossing'} at Frame ${apexFrame} scramble`,
    category: 'goal_line',
    difficulty: 'TIGHT',
    competition: 'VAR Blitz · Premier League',
    stadium: home.stadium,
    minute,
    homeTeam: { name: home.name, code: home.code, score: scoreH, kit: home.kit },
    awayTeam: { name: away.name, code: away.code, score: scoreA, kit: away.kit },
    weather,
    isProcedural: true,
    blitzSeed: seed,
    durationSec: 4.0,
    fps: PITCH.FPS,
    defaultFrame: apexFrame,
    onFieldCall: onFieldGoal
      ? {
          decision: 'GOAL AWARDED',
          detail: `Referee signalled goal during the scramble as ${away.gk.name} clawed the header away near the line.`,
          flagStatus: 'NO FLAG',
        }
      : {
          decision: 'NO GOAL — PLAY ON',
          detail: `Referee waved play on after ${away.gk.name} scooped the looping header back from the line.`,
          flagStatus: 'NO FLAG',
        },
    commsTranscript: [
      {
        tLabel: '00:02',
        speaker: 'REF',
        text: onFieldGoal
          ? 'Awarded goal live — wait, check Hawk-Eye watch sync immediately!'
          : 'Keeper clawed it away! Holding restart to check GLT millimeters!',
      },
      {
        tLabel: '00:07',
        speaker: 'RO',
        text: `Locking Frame ${apexFrame} on Cam 7 Goal-Line Rail and Cam 6 Spider. Engaging GLT Virtual Replay.`,
      },
      {
        tLabel: '00:13',
        speaker: 'AVAR',
        text: `Ball center X=${ballCenterX.toFixed(4)}m minus 110.0 mm radius = trailing edge X=${trailingEdgeX.toFixed(4)}m (${signedMmStr} mm vs 52.5000m).`,
      },
      {
        tLabel: '00:18',
        speaker: 'VAR',
        text: `Factual GLT result: ${isGoal ? 'GOAL' : 'NO GOAL'} (${signedMmStr} mm). ${needsOverturn ? 'Overturning on-field decision without OFR.' : 'Confirming on-field decision.'}`,
      },
    ],
    toolsEnabled: {
      offsideLines: false,
      boxLineLaser: false,
      goalBylineLaser: true,
      saotSkeleton: false,
      contactMarker: true,
      gltReplay: true,
    },
    lineOverlayType: 'goal_line',
    focusCenter: [52.5, apexY, apexZ],
    actors,
    ballKeyframes,
    cameras,
    rulingOptions: [optOverturn, optConfirm, optTrapOfr],
    timelineEvents: [
      {
        frame: Math.round(crossTime * 50),
        type: 'kick',
        label: `Right-Flank Cross (${home.wg.name})`,
        pos: [44.6, 0.35, crossZ],
        intensity: 0.85,
        sound: 'kick',
        fx: weather === 'drizzle' ? 'water_spray' : 'turf_divot',
      },
      {
        frame: Math.round(headTime * 50),
        type: 'impact',
        label: `Looping Header (${home.st.name})`,
        pos: [49.2, 2.1, round2(-apexZ * 0.55)],
        intensity: 0.9,
        sound: 'kick',
        fx: 'shock_ring',
      },
      {
        frame: apexFrame,
        type: 'impact',
        label: `GLT Apex (${signedMmStr} mm)`,
        pos: [ballCenterX, apexY, apexZ],
        intensity: 1.0,
        sound: 'chime',
        fx: 'chalk_dust',
      },
      {
        frame: Math.round(clearTime * 50),
        type: 'kick',
        label: `Goal-Line Clearance (${away.cb.name})`,
        pos: [46.8, 0.22, round2(apexZ * 1.35 + 0.3)],
        intensity: 0.82,
        sound: 'kick',
        fx: 'turf_divot',
      },
    ],
    groundTruth: {
      correctRulingId: correctId,
      preferredActionType,
      summaryTitle: isGoal
        ? `GOAL AWARDED (+${absMmStr} MM ACROSS LINE)`
        : `NO GOAL (-${absMmStr} MM SHORT OF CROSSING)`,
      technicalExplanation: `Under IFAB Law 10.1, the ENTIRE ball (radius 110.0 mm) must cross X=52.5000m (center X > 52.6100m). At Frame ${apexFrame} (t=${apexTime.toFixed(2)}s), GLT Virtual Replay places ball center at [${ballCenterX.toFixed(4)}, ${apexY.toFixed(2)}, ${apexZ.toFixed(2)}], putting its trailing edge at X=${trailingEdgeX.toFixed(4)}m — ${absMmStr} mm ${isGoal ? 'over the goal line (Goal)' : 'short of crossing (No Goal)'}. Factual call bypasses OFR.`,
      lawArticle: 'IFAB Law 10.1 (Goal Scored) & GLT Protocol',
      contactFrame: apexFrame,
      keyCameraIds: ['cam7_line_rail', 'cam6_spider', 'cam3_behind_goal'],
      needsRealTimeCheck: false,
      gltTruth: {
        isGoal,
        marginMm,
        goalLineX: PITCH.RIGHT_GOAL_LINE_X,
        ballCenterPos: [ballCenterX, apexY, apexZ],
        keyFrame: apexFrame,
        headline: `${isGoal ? 'GOAL' : 'NO GOAL'} · ${signedMmStr} mm`,
      },
      spatialTruth: {
        label: 'GLT Goal-Line Margin',
        measuredValue: `${signedMmStr} mm (${isGoal ? 'Goal' : 'No Goal'})`,
        detail: `Ball center X=${ballCenterX.toFixed(4)}m minus 0.1100m radius = ${trailingEdgeX.toFixed(4)}m trailing edge vs X=52.5000m at Frame ${apexFrame}.`,
        focusPoint: [ballCenterX, apexY, apexZ],
      },
    },
    fanReactions: {
      ifCorrect: {
        homeSentiment: isGoal ? 96 : 14,
        awaySentiment: isGoal ? 12 : 96,
        neutralSentiment: 91,
        headline: `${absMmStr} MILLIMETRES!! GLT SETTLES DRAMA AT ${home.stadium.toUpperCase()}`,
        punditVerdict: `Cam 7 Goal-Line Rail and GLT Virtual Replay at Frame ${apexFrame} resolve this ${absMmStr} mm margin cleanly without an unnecessary OFR delay.`,
        posts: [
          {
            handle: home.fanHandle,
            displayName: home.fanDisplay,
            badge: 'home',
            text: isGoal
              ? `+${absMmStr} MM!! THE ENTIRE BALL CROSSED BEFORE ${away.gk.name} CLAWED IT OUT!!`
              : `${absMmStr} mm short?! Unbelievable save on the line by ${away.gk.name} — GLT graphic is ruthless.`,
            likes: '28.9K',
            reposts: '5.6K',
            timeAgo: 'Just now',
          },
          {
            handle: away.fanHandle,
            displayName: away.fanDisplay,
            badge: 'away',
            text: isGoal
              ? `Brutal by ${absMmStr} mm! Looked like ${away.gk.name} kept it out in real time, fair play to Hawk-Eye.`
              : `-${absMmStr} MM!! WHAT A SAVE BY ${away.gk.name.toUpperCase()}!!`,
            likes: '26.1K',
            reposts: '4.9K',
            timeAgo: 'Just now',
          },
          {
            handle: '@PGMOL_KMI',
            displayName: 'PGMOL Match Centre',
            badge: 'pgmol',
            verified: true,
            text: `${minute} ${home.code} ${scoreH}-${scoreA} ${away.code}: Factual GLT check confirmed (${signedMmStr} mm at Frame ${apexFrame}).`,
            likes: '9.3K',
            reposts: '1.8K',
            timeAgo: 'Just now',
          },
        ],
      },
      ifWrong: {
        homeSentiment: isGoal ? 6 : 91,
        awaySentiment: isGoal ? 90 : 5,
        neutralSentiment: 9,
        headline: `GLT BLITZ FIASCO: ${absMmStr} MM GOAL-LINE MARGIN MISSED!`,
        punditVerdict: `Engaging GLT Virtual Replay or inspecting Cam 7 Goal-Line Rail immediately reveals the ${signedMmStr} mm sphere position at Frame ${apexFrame}.`,
        posts: [
          {
            handle: '@HawkEyeStats',
            displayName: 'Optical Tracking Feed',
            badge: 'pgmol',
            verified: true,
            text: `GLT tracking at Frame ${apexFrame} clearly placed trailing ball edge at X=${trailingEdgeX.toFixed(4)}m (${signedMmStr} mm)!`,
            likes: '31.4K',
            reposts: '7.2K',
            timeAgo: 'Just now',
          },
        ],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Template 6: Procedural DOGSO vs. Genuine Attempt (Double Jeopardy)
// ---------------------------------------------------------------------------

function buildDogsoBlitz(
  seed: number,
  home: ClubPreset,
  away: ClubPreset,
  weather: WeatherCondition,
  refName: string,
  rng: () => number
): VarIncident {
  const randRange = (min: number, max: number) => min + rng() * (max - min);
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

  const isGenuineAttempt = rng() < 0.5;
  const contactFrame = randInt(64, 80);
  const contactTime = contactFrame / 50;
  const touchTime = round2(contactTime - 0.48);
  const contactX = round2(randRange(41.8, 45.2));
  const contactZ = round2(randRange(-2.4, 2.4));
  const missCm = randInt(8, 16);
  const minute = `${randInt(19, 88)}'`;
  const scoreH = randInt(0, 2);
  const scoreA = randInt(0, 2);

  const actors: ActorConfig[] = [
    {
      id: `blitz-dogso-att-${seed}`,
      name: home.st.name,
      number: home.st.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.st.skinTone,
      hairColor: home.st.hairColor,
      hairStyle: home.st.hairStyle,
      bootColor: home.st.bootColor,
      isCaptain: home.st.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [round2(contactX - 7.8), 0, round2(contactZ + 0.5)], yaw: -0.05, preset: 'sprint', stridePhase: 0 },
        { t: touchTime, pos: [round2(contactX - 2.4), 0, round2(contactZ + 0.16)], yaw: -0.05, preset: 'kickStrike' },
        { t: contactTime, pos: [contactX, 0, contactZ], yaw: -0.04, preset: 'sprint', hipsDrop: 0.06, stridePhase: 7 },
        { t: round2(contactTime + 0.34), pos: [round2(contactX + 1.3), 0, contactZ], yaw: 0.08, preset: 'stumble', hipsDrop: 0.32 },
        { t: round2(contactTime + 0.74), pos: [round2(contactX + 2.2), 0, round2(contactZ + 0.08)], yaw: 0.25, preset: 'fall', hipsDrop: 0.68 },
        { t: 4.0, pos: [round2(contactX + 2.4), 0, round2(contactZ + 0.12)], yaw: 0.4, preset: 'fall', hipsDrop: 0.72 },
      ],
    },
    {
      id: `blitz-dogso-def-${seed}`,
      name: away.cb.name,
      number: away.cb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.cb.skinTone,
      hairColor: away.cb.hairColor,
      hairStyle: away.cb.hairStyle,
      bootColor: away.cb.bootColor,
      isCaptain: away.cb.isCaptain,
      isKeySubject: true,
      keyframes: isGenuineAttempt
        ? [
            { t: 0.0, pos: [round2(contactX - 7.2), 0, round2(contactZ - 1.15)], yaw: 0.14, preset: 'sprint', stridePhase: 0.3 },
            { t: touchTime, pos: [round2(contactX - 2.8), 0, round2(contactZ - 0.8)], yaw: 0.22, preset: 'sprint', stridePhase: 5.0 },
            {
              t: contactTime,
              pos: [round2(contactX - 0.55), 0, round2(contactZ - 0.56)],
              yaw: 0.48,
              preset: 'lungeTackle',
              hipsDrop: 0.34,
              joints: {
                torsoPitch: 0.34,
                rightHipPitch: 1.08,
                rightKneePitch: 0.34,
                rightAnklePitch: 0.12,
                leftShoulderPitch: -0.35,
                rightShoulderPitch: 0.25,
              },
            },
            { t: round2(contactTime + 0.5), pos: [round2(contactX + 0.55), 0, round2(contactZ - 0.15)], yaw: 0.42, preset: 'stumble', hipsDrop: 0.28 },
            { t: 4.0, pos: [round2(contactX + 0.5), 0, round2(contactZ - 0.9)], yaw: 2.85, preset: 'armOut' },
          ]
        : [
            { t: 0.0, pos: [round2(contactX - 7.5), 0, round2(contactZ - 0.85)], yaw: 0.1, preset: 'sprint', stridePhase: 0.3 },
            { t: touchTime, pos: [round2(contactX - 2.9), 0, round2(contactZ - 0.55)], yaw: 0.12, preset: 'sprint', stridePhase: 4.8 },
            {
              t: contactTime,
              pos: [round2(contactX - 0.58), 0, round2(contactZ - 0.36)],
              yaw: 0.24,
              preset: 'armOut',
              hipsDrop: 0.05,
              joints: {
                torsoPitch: 0.28,
                leftShoulderPitch: 1.38,
                leftShoulderRoll: 0.24,
                leftElbowPitch: -0.32,
                rightShoulderPitch: 1.24,
                rightShoulderRoll: -0.24,
                rightElbowPitch: -0.34,
              },
            },
            { t: round2(contactTime + 0.48), pos: [round2(contactX + 0.35), 0, round2(contactZ - 0.2)], yaw: 0.18, preset: 'stumble', hipsDrop: 0.14 },
            { t: 4.0, pos: [round2(contactX + 0.4), 0, round2(contactZ - 0.7)], yaw: 2.9, preset: 'armOut' },
          ],
    },
    {
      id: `blitz-dogso-cover-${seed}`,
      name: away.fb.name,
      number: away.fb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.fb.skinTone,
      hairColor: away.fb.hairColor,
      hairStyle: away.fb.hairStyle,
      bootColor: away.fb.bootColor,
      keyframes: [
        { t: 0.0, pos: [33.5, 0, round2(contactZ + 6.8)], yaw: -0.22, preset: 'sprint', stridePhase: 0 },
        { t: contactTime, pos: [39.8, 0, round2(contactZ + 5.0)], yaw: -0.32, preset: 'sprint', stridePhase: 7 },
        { t: 4.0, pos: [43.2, 0, round2(contactZ + 2.8)], yaw: -0.8, preset: 'armOut' },
      ],
    },
    {
      id: `blitz-dogso-gk-${seed}`,
      name: away.gk.name,
      number: away.gk.number,
      role: 'goalkeeper',
      team: 'away',
      skinTone: away.gk.skinTone,
      hairColor: away.gk.hairColor,
      hairStyle: away.gk.hairStyle,
      bootColor: away.gk.bootColor,
      glovesColor: away.gk.glovesColor,
      keyframes: [
        { t: 0.0, pos: [50.8, 0, 0.0], yaw: Math.PI, preset: 'idle' },
        { t: contactTime, pos: [48.6, 0, round2(contactZ * 0.4)], yaw: 3.1, preset: 'shield' },
        { t: 4.0, pos: [46.8, 0, round2(contactZ * 0.3)], yaw: 2.95, preset: 'armOut' },
      ],
    },
    {
      id: `blitz-dogso-ref-${seed}`,
      name: refName,
      number: 99,
      role: 'referee',
      team: 'official',
      skinTone: '#f1c6a8',
      hairColor: '#52525b',
      hairStyle: 'buzz',
      bootColor: '#111827',
      keyframes: [
        { t: 0.0, pos: [28.0, 0, round2(contactZ + 3.4)], yaw: 0.05, preset: 'refRun', stridePhase: 0 },
        { t: contactTime, pos: [35.4, 0, round2(contactZ + 3.2)], yaw: -0.1, preset: 'refRun', stridePhase: 7 },
        { t: round2(contactTime + 0.68), pos: [37.5, 0, round2(contactZ + 3.3)], yaw: -0.25, preset: 'refWhistle' },
        { t: round2(contactTime + 1.15), pos: [39.2, 0, round2(contactZ + 2.6)], yaw: -0.45, preset: 'refPointSpot' },
        { t: 3.2, pos: [round2(contactX - 2.0), 0, round2(contactZ + 1.4)], yaw: -2.4, preset: isGenuineAttempt ? 'refRedCard' : 'refYellowCard' },
        { t: 4.0, pos: [round2(contactX - 1.8), 0, round2(contactZ + 1.2)], yaw: -2.5, preset: isGenuineAttempt ? 'refRedCard' : 'refYellowCard' },
      ],
    },
  ];

  const ballKeyframes: BallKeyframe[] = [
    { t: 0.0, pos: [round2(contactX - 7.5), 0.11, round2(contactZ + 0.45)], spinAxis: [0, 0, 1], spinRate: 8 },
    { t: touchTime, pos: [round2(contactX - 2.1), 0.11, round2(contactZ + 0.14)], spinAxis: [0, 0, 1], spinRate: 12 },
    { t: contactTime, pos: [round2(contactX + 0.95), 0.11, round2(contactZ - 0.12)], spinAxis: [0, 0, 1], spinRate: 10 },
    { t: round2(contactTime + 0.95), pos: [48.2, 0.11, round2(contactZ * 0.4)], spinAxis: [0, 0, 1], spinRate: 6 },
    { t: 4.0, pos: [47.2, 0.11, round2(contactZ * 0.3)], spinAxis: [0, 0, 1], spinRate: 0 },
  ];

  const cameras: CameraPreset[] = [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 36,
      basePos: [29.0, 15.5, 31.0],
      targetPos: [contactX, 0.6, contactZ],
      followBall: 0.35,
      lensType: '24mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: 'Penalty Box Side Rail',
      shortLabel: 'Box Side',
      fov: 22,
      basePos: [contactX, 3.2, 23.0],
      targetPos: [contactX, 0.5, contactZ],
      followBall: 0,
      lensType: '135mm Side Rail',
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Behind Goal Net Cam',
      shortLabel: 'Behind Goal',
      fov: 28,
      basePos: [56.5, 2.4, 0.0],
      targetPos: [contactX, 0.6, contactZ],
      followBall: 0.1,
      lensType: '70mm Goal Net',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Contact Iso',
      shortLabel: 'Low Reverse',
      fov: 20,
      basePos: [round2(contactX + 4.6), 1.15, round2(contactZ - 7.8)],
      targetPos: [contactX, 0.55, contactZ],
      followBall: 0,
      handheldSway: 0.05,
      lensType: '135mm Pitchside Reverse',
      recommended: true,
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Touchline Iso Cam',
      shortLabel: 'Touchline',
      fov: 22,
      basePos: [round2(contactX - 1.2), 1.85, 19.5],
      targetPos: [contactX, 0.6, contactZ],
      followBall: 0.05,
      handheldSway: 0.06,
      lensType: '150mm Touchline Iso',
      recommended: true,
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Overhead Penalty',
      shortLabel: 'Spider Cam',
      fov: 28,
      basePos: [contactX, 13.5, contactZ],
      targetPos: [contactX, 0.2, contactZ],
      followBall: 0,
      lensType: '28mm Overhead Rig',
      recommended: true,
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: '18-Yard Line Laser Rail',
      shortLabel: '18-Yd Rail',
      fov: 24,
      basePos: [36.0, 2.2, 22.0],
      targetPos: [41.5, 0.5, contactZ],
      followBall: 0,
      lensType: '105mm Boundary Rail',
    },
  ];

  const rulingOptions: RulingOption[] = isGenuineAttempt
    ? [
        {
          id: 'blitz-dogso-ofr-downgrade',
          label: 'RECOMMEND OFR: PENALTY STANDS — DOWNGRADE TO YELLOW (DOUBLE JEOPARDY)',
          sublabel: `Inside box at X=${contactX.toFixed(1)}m, ${away.cb.name} made a genuine low lunge (~${missCm} cm from ball) with no pull/shove (Law 12.3).`,
          actionType: 'RECOMMEND_OFR',
          lawReference: 'IFAB Law 12.3 — DOGSO Genuine Attempt (Double Jeopardy)',
        },
        {
          id: 'blitz-dogso-confirm-red',
          label: 'CONFIRM ON-FIELD: PENALTY + RED CARD (DOGSO)',
          sublabel: 'Uphold straight Red Card — judge defender made no genuine attempt to play the ball.',
          actionType: 'CONFIRM_ON_FIELD',
          lawReference: 'IFAB Law 12.3 — DOGSO Without Genuine Attempt',
        },
        {
          id: 'blitz-dogso-factual-downgrade',
          label: 'FACTUAL OVERTURN: PENALTY + YELLOW CARD',
          sublabel: 'Downgrade Red Card directly from Stockley Park VOR without sending referee to monitor.',
          actionType: 'FACTUAL_OVERTURN',
          lawReference: 'VAR Protocol — Disciplinary Red Card Downgrades Require OFR',
        },
      ]
    : [
        {
          id: 'blitz-dogso-ofr-upgrade',
          label: 'RECOMMEND OFR: PENALTY + UPGRADE TO RED CARD (DOGSO)',
          sublabel: `Breakaway striker pulled/shoved from behind at X=${contactX.toFixed(1)}m with no attempt to play the ball — Double Jeopardy does not protect.`,
          actionType: 'RECOMMEND_OFR',
          lawReference: 'IFAB Law 12.3 — DOGSO Holding/Pushing (No Genuine Attempt)',
        },
        {
          id: 'blitz-dogso-confirm-yellow',
          label: 'CONFIRM ON-FIELD: PENALTY + YELLOW CARD',
          sublabel: 'Confirm Yellow Card — judge defender made a genuine attempt to play the ball.',
          actionType: 'CONFIRM_ON_FIELD',
          lawReference: 'IFAB Law 12.3 — Double Jeopardy Caution Confirmed',
        },
        {
          id: 'blitz-dogso-factual-upgrade',
          label: 'FACTUAL OVERTURN: PENALTY + RED CARD (DOGSO)',
          sublabel: 'Upgrade Yellow to straight Red Card directly from VOR without referee monitor review.',
          actionType: 'FACTUAL_OVERTURN',
          lawReference: 'VAR Protocol — Disciplinary Red Card Upgrades Require OFR',
        },
      ];

  const correctId = isGenuineAttempt ? 'blitz-dogso-ofr-downgrade' : 'blitz-dogso-ofr-upgrade';

  return {
    id: `blitz-dogso-${seed}`,
    index: 100 + (seed % 900),
    title: `BLITZ · ${home.code} vs ${away.code} DOGSO Audit`,
    subtitle: isGenuineAttempt
      ? `Breakaway box foul (~${missCm} cm genuine lunge) — audit Double Jeopardy Red Card`
      : 'Breakaway shirt pull / off-ball shove inside box — audit Double Jeopardy exception',
    category: 'dogso',
    difficulty: 'CONTROVERSIAL',
    competition: 'VAR Blitz · Premier League',
    stadium: home.stadium,
    minute,
    homeTeam: { name: home.name, code: home.code, score: scoreH, kit: home.kit },
    awayTeam: { name: away.name, code: away.code, score: scoreA, kit: away.kit },
    weather,
    isProcedural: true,
    blitzSeed: seed,
    durationSec: 4.0,
    fps: PITCH.FPS,
    defaultFrame: contactFrame,
    onFieldCall: isGenuineAttempt
      ? {
          decision: 'PENALTY + RED CARD (DOGSO)',
          detail: `Referee awarded penalty and showed straight Red Card to ${away.cb.name} on breakaway.`,
          flagStatus: 'NO FLAG',
        }
      : {
          decision: 'PENALTY + YELLOW CARD',
          detail: `Referee pointed to spot and cautioned ${away.cb.name} with Yellow Card on breakaway.`,
          flagStatus: 'NO FLAG',
        },
    commsTranscript: [
      {
        tLabel: '00:02',
        speaker: 'REF',
        text: isGenuineAttempt
          ? 'Clear breakaway inside the box — penalty and Red Card!'
          : 'Penalty awarded — showing Yellow Card for the challenge in the box.',
      },
      {
        tLabel: '00:07',
        speaker: 'RO',
        text: `Rolling 1.0x real-time first, then isolating Frame ${contactFrame} on Cam 4 Low Reverse and Cam 6 Spider.`,
      },
      {
        tLabel: '00:14',
        speaker: 'VAR',
        text: isGenuineAttempt
          ? `No holding! ${away.cb.name} lunges low toward the ball (~${missCm} cm short). Recommending OFR to downgrade Red to Yellow under Law 12.3.`
          : `Zero play on the ball! ${away.cb.name} pulls/shoves ${home.st.name} upper body from behind. Recommending OFR to upgrade Yellow to Red Card!`,
      },
    ],
    toolsEnabled: {
      offsideLines: false,
      boxLineLaser: true,
      goalBylineLaser: false,
      saotSkeleton: false,
      contactMarker: true,
      gltReplay: false,
    },
    lineOverlayType: '18_yard',
    focusCenter: [contactX, 0.45, contactZ],
    actors,
    ballKeyframes,
    cameras,
    rulingOptions,
    timelineEvents: [
      {
        frame: Math.round(touchTime * 50),
        type: 'kick',
        label: `Breakaway Touch (${home.st.name})`,
        pos: [round2(contactX - 2.1), 0.11, round2(contactZ + 0.14)],
        intensity: 0.8,
        sound: 'kick',
        fx: 'turf_divot',
      },
      {
        frame: contactFrame,
        type: isGenuineAttempt ? 'tackle' : 'impact',
        label: isGenuineAttempt
          ? `Genuine Lunge (~${missCm} cm From Ball)`
          : 'Upper-Body Pull / Shove (No Ball Attempt)',
        pos: [contactX, isGenuineAttempt ? 0.18 : 1.05, contactZ],
        intensity: 0.98,
        sound: 'slide',
        fx: 'shock_ring',
      },
      {
        frame: Math.min(198, contactFrame + 34),
        type: 'whistle',
        label: 'Referee Whistle & Card',
        pos: [37.5, 0.1, round2(contactZ + 3.3)],
        intensity: 0.82,
        sound: 'whistle',
      },
    ],
    groundTruth: {
      correctRulingId: correctId,
      preferredActionType: 'RECOMMEND_OFR',
      summaryTitle: isGenuineAttempt
        ? 'PENALTY STANDS — DOWNGRADE TO YELLOW (DOUBLE JEOPARDY)'
        : 'PENALTY + UPGRADE TO RED CARD (DOGSO)',
      technicalExplanation: isGenuineAttempt
        ? `At Frame ${contactFrame} inside the penalty area (X=${contactX.toFixed(1)}m), 1.0x speed and Cam 4/6 prove ${away.cb.name} makes a genuine low lunge toward the ball (~${missCm} cm short) without holding or pushing. Under IFAB Law 12.3 Double Jeopardy, penalty stands and Red Card downgrades to Yellow via OFR.`
        : `At Frame ${contactFrame} inside the penalty area (X=${contactX.toFixed(1)}m), 1.0x speed and Cam 4/6 show ${away.cb.name} grabbing/shoving ${home.st.name} from behind with zero attempt to play the ball (~0.95m away). Under IFAB Law 12.3, holding/pushing without a genuine attempt remains a straight Red Card via OFR.`,
      lawArticle: 'IFAB Law 12.3 (DOGSO & Double Jeopardy)',
      contactFrame,
      keyCameraIds: ['cam4_low_reverse', 'cam5_touchline', 'cam6_spider'],
      needsRealTimeCheck: true,
      spatialTruth: {
        label: 'Law 12.3 DOGSO Audit',
        measuredValue: isGenuineAttempt
          ? `Genuine Lunge (~${missCm} cm Short) · Downgrade to Yellow`
          : 'Upper-Body Pull / Shove · Upgrade to Red Card',
        detail: isGenuineAttempt
          ? `Low tackle aimed cleanly along ball path inside box at Frame ${contactFrame}.`
          : `Arms extended onto attacker shoulder/shirt with no lower-body challenge at Frame ${contactFrame}.`,
        focusPoint: [contactX, isGenuineAttempt ? 0.22 : 1.05, contactZ],
      },
    },
    fanReactions: {
      ifCorrect: {
        homeSentiment: isGenuineAttempt ? 64 : 93,
        awaySentiment: isGenuineAttempt ? 85 : 14,
        neutralSentiment: 89,
        headline: isGenuineAttempt
          ? 'LAW 12.3 DOUBLE JEOPARDY: RED DOWNGRADED TO YELLOW AFTER OFR!'
          : 'NO GENUINE ATTEMPT: VAR UPGRADES CYNICAL DOGSO FOUL TO RED!',
        punditVerdict: isGenuineAttempt
          ? 'Smart OFR intervention. Genuine lunge for the ball inside the box is protected by Double Jeopardy.'
          : 'Textbooks are clear: shirt pulls and shoves on a breakaway get zero Double Jeopardy protection.',
        posts: [
          {
            handle: '@RefWatchWeekly',
            displayName: 'Ref Watch Weekly',
            badge: 'pundit',
            verified: true,
            text: isGenuineAttempt
              ? `Low lunge toward the ball inside the box = Yellow Card under Law 12.3. Spot-on OFR.`
              : `No attempt to play the ball at all — cynical pull/shove inside the box MUST be Red via OFR.`,
            likes: '16.8K',
            reposts: '3.1K',
            timeAgo: 'Just now',
          },
        ],
      },
      ifWrong: {
        homeSentiment: isGenuineAttempt ? 84 : 8,
        awaySentiment: isGenuineAttempt ? 7 : 86,
        neutralSentiment: 11,
        headline: isGenuineAttempt
          ? 'DOUBLE JEOPARDY BLUNDER: GENUINE TACKLE LEFT AS RED CARD!'
          : 'CYNICAL DOGSO HOLD ESCAPES RED CARD!',
        punditVerdict: 'Check both 1.0x speed and Cam 4/6 body mechanics, and always use OFR for disciplinary Red Card changes.',
        posts: [
          {
            handle: '@RefWatchWeekly',
            displayName: 'Ref Watch Weekly',
            badge: 'pundit',
            verified: true,
            text: `IFAB Law 12.3 draws a sharp line between genuine foot lunges and upper-body holds — and disciplinary changes require OFR!`,
            likes: '23.4K',
            reposts: '5.1K',
            timeAgo: 'Just now',
          },
        ],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Template 7: Procedural Penalty Procedure (Keeper Off Line + Encroachment vs Clean Save)
// ---------------------------------------------------------------------------

function buildPenaltyProcedureBlitz(
  seed: number,
  home: ClubPreset,
  away: ClubPreset,
  weather: WeatherCondition,
  refName: string,
  rng: () => number
): VarIncident {
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));

  const isViolation = rng() < 0.5;
  const kickFrame = randInt(58, 72);
  const kickTime = kickFrame / 50;
  const saveTime = round2(kickTime + 0.32);
  const clearTime = round2(saveTime + 0.52);

  const diveSide = rng() < 0.5 ? 1 : -1;
  const diveZ = diveSide * 1.68;
  const divePreset = diveSide > 0 ? 'diveLeft' : 'diveRight';

  const keeperJumpCm = isViolation ? randInt(16, 30) : 0;
  const encroachCm = isViolation ? randInt(48, 92) : 0;
  const gkPosAtKickX = isViolation ? round3(52.5 - keeperJumpCm / 100) : 52.5;
  const cbPosAtKickX = isViolation ? round3(36.0 + encroachCm / 100) : 35.52;
  const cbPosAtKickZ = isViolation ? 4.8 * diveSide : 7.85 * diveSide;

  const minute = `${randInt(28, 90)}'`;
  const scoreH = randInt(0, 2);
  const scoreA = randInt(0, 2);

  const actors: ActorConfig[] = [
    {
      id: `blitz-pp-taker-${seed}`,
      name: home.st.name,
      number: home.st.number,
      role: 'attacker',
      team: 'home',
      skinTone: home.st.skinTone,
      hairColor: home.st.hairColor,
      hairStyle: home.st.hairStyle,
      bootColor: home.st.bootColor,
      isCaptain: home.st.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [37.4, 0, -0.9], yaw: 0.22, preset: 'jog', stridePhase: 0 },
        { t: round2(kickTime - 0.44), pos: [39.9, 0, -0.35], yaw: 0.16, preset: 'sprint', stridePhase: 5 },
        { t: round2(kickTime - 0.12), pos: [41.05, 0, -0.14], yaw: 0.1, preset: 'kickWindup' },
        { t: kickTime, pos: [41.32, 0, -0.08], yaw: 0.08, preset: 'kickStrike' },
        { t: round2(kickTime + 0.3), pos: [42.1, 0, 0.05], yaw: 0.05, preset: 'kickFollow' },
        { t: 4.0, pos: [44.2, 0, 0.6], yaw: 0.1, preset: isViolation ? 'armOut' : 'idle' },
      ],
    },
    {
      id: `blitz-pp-gk-${seed}`,
      name: away.gk.name,
      number: away.gk.number,
      role: 'goalkeeper',
      team: 'away',
      skinTone: away.gk.skinTone,
      hairColor: away.gk.hairColor,
      hairStyle: away.gk.hairStyle,
      bootColor: away.gk.bootColor,
      glovesColor: away.gk.glovesColor,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [52.5, 0, 0.0], yaw: Math.PI, preset: 'shield' },
        { t: round2(kickTime - 0.24), pos: [isViolation ? 52.45 : 52.5, 0, 0.02], yaw: Math.PI, preset: 'shield' },
        { t: kickTime, pos: [gkPosAtKickX, isViolation ? 0.04 : 0, 0.1 * diveSide], yaw: Math.PI, preset: 'shield' },
        { t: saveTime, pos: [round2(gkPosAtKickX - 0.25), 0.16, round2(diveZ * 0.85)], yaw: Math.PI, preset: divePreset, hipsDrop: 0.56 },
        { t: round2(saveTime + 0.52), pos: [51.75, 0, round2(diveZ * 1.08)], yaw: 2.8, preset: 'fall', hipsDrop: 0.7 },
        { t: 4.0, pos: [51.3, 0, round2(diveZ * 0.7)], yaw: 3.0, preset: 'idle' },
      ],
    },
    {
      id: `blitz-pp-cb-${seed}`,
      name: away.cb.name,
      number: away.cb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.cb.skinTone,
      hairColor: away.cb.hairColor,
      hairStyle: away.cb.hairStyle,
      bootColor: away.cb.bootColor,
      isCaptain: away.cb.isCaptain,
      isKeySubject: true,
      keyframes: [
        { t: 0.0, pos: [35.4, 0, round2(cbPosAtKickZ + 0.4 * diveSide)], yaw: 0.12 * diveSide, preset: 'idle' },
        { t: round2(kickTime - 0.34), pos: [isViolation ? 35.95 : 35.5, 0, round2(cbPosAtKickZ + 0.2 * diveSide)], yaw: 0.12 * diveSide, preset: isViolation ? 'sprint' : 'idle', stridePhase: 2.0 },
        { t: kickTime, pos: [cbPosAtKickX, 0, cbPosAtKickZ], yaw: 0.12 * diveSide, preset: isViolation ? 'sprint' : 'jog', stridePhase: isViolation ? 5.5 : 1.0 },
        { t: round2(clearTime - 0.12), pos: [45.2, 0, round2(diveZ * 1.25)], yaw: -0.15 * diveSide, preset: 'kickWindup' },
        { t: clearTime, pos: [45.8, 0, round2(diveZ * 1.18)], yaw: -0.25 * diveSide, preset: 'kickStrike' },
        { t: 4.0, pos: [46.4, 0, round2(diveZ * 0.9)], yaw: -2.6, preset: 'idle' },
      ],
    },
    {
      id: `blitz-pp-fb-${seed}`,
      name: away.fb.name,
      number: away.fb.number,
      role: 'defender',
      team: 'away',
      skinTone: away.fb.skinTone,
      hairColor: away.fb.hairColor,
      hairStyle: away.fb.hairStyle,
      bootColor: away.fb.bootColor,
      keyframes: [
        { t: 0.0, pos: [35.4, 0, round2(-7.8 * diveSide)], yaw: -0.1 * diveSide, preset: 'idle' },
        { t: kickTime, pos: [35.56, 0, round2(-7.75 * diveSide)], yaw: -0.1 * diveSide, preset: 'idle' },
        { t: clearTime, pos: [41.2, 0, round2(-4.5 * diveSide)], yaw: -0.2 * diveSide, preset: 'sprint', stridePhase: 7.5 },
        { t: 4.0, pos: [43.5, 0, round2(-3.2 * diveSide)], yaw: 0.0, preset: 'idle' },
      ],
    },
    {
      id: `blitz-pp-ar-${seed}`,
      name: 'AR1 Goal-Line Official',
      number: 0,
      role: 'assistant',
      team: 'official',
      skinTone: '#ecc4a5',
      hairColor: '#27272a',
      hairStyle: 'short',
      bootColor: '#111111',
      keyframes: [
        { t: 0.0, pos: [52.5, 0, 34.4], yaw: -1.57, preset: 'idle' },
        { t: kickTime, pos: [52.5, 0, 34.4], yaw: -1.57, preset: 'idle' },
        { t: 4.0, pos: [52.5, 0, 34.4], yaw: -1.57, preset: 'idle' },
      ],
    },
    {
      id: `blitz-pp-ref-${seed}`,
      name: refName,
      number: 99,
      role: 'referee',
      team: 'official',
      skinTone: '#e8c1a3',
      hairColor: '#52525b',
      hairStyle: 'buzz',
      bootColor: '#111827',
      keyframes: [
        { t: 0.0, pos: [38.2, 0, -10.4], yaw: 1.35, preset: 'idle' },
        { t: kickTime, pos: [38.3, 0, -10.2], yaw: 1.25, preset: 'idle' },
        { t: round2(clearTime + 0.18), pos: [41.5, 0, -7.8], yaw: 1.1, preset: 'refWavePlayOn' },
        { t: 4.0, pos: [42.2, 0, -6.5], yaw: 1.2, preset: 'refRun', stridePhase: 5 },
      ],
    },
  ];

  const ballKeyframes: BallKeyframe[] = [
    { t: 0.0, pos: [41.5, 0.11, 0.0], spinAxis: [0, 0, 1], spinRate: 0 },
    { t: kickTime, pos: [41.5, 0.11, 0.0], spinAxis: [0, 1, 0], spinRate: 22 },
    { t: saveTime, pos: [51.9, 0.32, diveZ], spinAxis: [1, 0, 0], spinRate: 18 },
    { t: clearTime, pos: [46.0, 0.14, round2(diveZ * 1.15)], spinAxis: [0, 0, 1], spinRate: 16 },
    { t: round2(clearTime + 0.8), pos: [35.2, 1.65, round2(diveZ * 3.8)], spinAxis: [0, 1, 0], spinRate: 10 },
    { t: 4.0, pos: [28.0, 0.11, round2(diveZ * 5.2)], spinAxis: [0, 0, 1], spinRate: 2 },
  ];

  const cameras: CameraPreset[] = [
    {
      id: 'cam1_wide',
      code: 'CAM 01',
      name: 'Broadcast Main Gantry',
      shortLabel: 'Wide TV',
      fov: 38,
      basePos: [30.0, 16.0, 32.0],
      targetPos: [44.5, 0.8, 0.0],
      followBall: 0.3,
      lensType: '24mm Broadcast Zoom',
    },
    {
      id: 'cam2_offside',
      code: 'CAM 02',
      name: '18-Yard Encroachment Rail',
      shortLabel: '18-Yd Rail',
      fov: 22,
      basePos: [36.0, 3.2, 24.0],
      targetPos: [36.2, 0.7, cbPosAtKickZ * 0.5],
      followBall: 0,
      lensType: '135mm Boundary Rail',
      recommended: true,
    },
    {
      id: 'cam3_behind_goal',
      code: 'CAM 03',
      name: 'Behind Goal Net Cam',
      shortLabel: 'Behind Goal',
      fov: 36,
      basePos: [56.5, 2.4, 0.0],
      targetPos: [44.0, 0.9, 0.0],
      followBall: 0.15,
      lensType: '35mm Goal Net Cam',
    },
    {
      id: 'cam4_low_reverse',
      code: 'CAM 04',
      name: 'Low Reverse Penalty Spot',
      shortLabel: 'Low Reverse',
      fov: 28,
      basePos: [47.5, 1.35, -14.0],
      targetPos: [47.5, 0.55, 0.2],
      followBall: 0.1,
      lensType: '85mm Reverse Pitchside',
    },
    {
      id: 'cam5_touchline',
      code: 'CAM 05',
      name: 'Touchline Steadicam',
      shortLabel: 'Touchline',
      fov: 26,
      basePos: [44.0, 1.8, 22.5],
      targetPos: [47.0, 0.6, 0.5],
      followBall: 0.2,
      handheldSway: 0.06,
      lensType: '70mm Steadicam',
    },
    {
      id: 'cam6_spider',
      code: 'CAM 06',
      name: 'Spider Overhead Penalty Area',
      shortLabel: 'Spider Cam',
      fov: 42,
      basePos: [44.0, 18.0, 0.0],
      targetPos: [44.0, 0.4, 0.0],
      followBall: 0,
      lensType: '20mm Overhead Rig',
    },
    {
      id: 'cam7_line_rail',
      code: 'CAM 07',
      name: 'Goal-Line Fixed Rail (X=52.50)',
      shortLabel: 'Goal Rail',
      fov: 18,
      basePos: [52.5, 1.6, 18.0],
      targetPos: [52.5, 0.4, 0.0],
      followBall: 0,
      lensType: '180mm Goal-Line Rail',
      recommended: true,
    },
  ];

  const correctId = isViolation ? 'blitz-penproc-retake' : 'blitz-penproc-confirm-save';
  const preferredActionType = isViolation ? 'FACTUAL_OVERTURN' : 'CONFIRM_ON_FIELD';

  const rulingOptions: RulingOption[] = [
    {
      id: 'blitz-penproc-retake',
      label: 'FACTUAL OVERTURN: PENALTY RETAKE',
      sublabel: isViolation
        ? `At kick Frame ${kickFrame}, keeper jumped ${keeperJumpCm} cm off X=52.50m AND #${away.cb.number} encroached ${encroachCm} cm inside X=36.00m.`
        : 'Order penalty retake for goalkeeper off goal line or box encroachment.',
      actionType: 'FACTUAL_OVERTURN',
      lawReference: 'IFAB Law 14.1 & 14.2 — Goalkeeper Position & Encroachment (Factual)',
    },
    {
      id: 'blitz-penproc-confirm-save',
      label: 'CONFIRM ON-FIELD: SAVE STANDS',
      sublabel: !isViolation
        ? `At kick Frame ${kickFrame}, keeper held X=52.50m line contact and all defenders stayed behind X=36.00m & penalty arc.`
        : 'Uphold penalty save and clearance — judge keeper and defenders compliant.',
      actionType: 'CONFIRM_ON_FIELD',
      lawReference: 'IFAB Law 14.1 — Compliant Penalty Kick Procedure',
    },
    {
      id: 'blitz-penproc-ofr-trap',
      label: 'RECOMMEND OFR: MONITOR CHECK FOR PENALTY PROCEDURE',
      sublabel: 'Send referee to pitchside monitor to review goalkeeper line position and box encroachment.',
      actionType: 'RECOMMEND_OFR',
      lawReference: 'VAR Protocol — Factual Law 14 Procedure Bypasses OFR',
    },
  ];

  return {
    id: `blitz-penalty_procedure-${seed}`,
    index: 100 + (seed % 900),
    title: `BLITZ · ${home.code} vs ${away.code} Law 14 Penalty Audit`,
    subtitle: isViolation
      ? `Spot-kick saved — audit keeper ${keeperJumpCm} cm off line & ${encroachCm} cm box encroachment`
      : 'Spot-kick saved and cleared — verify keeper line stance & 18-yard discipline',
    category: 'penalty_procedure',
    difficulty: 'TIGHT',
    competition: 'VAR Blitz · Premier League',
    stadium: home.stadium,
    minute,
    homeTeam: { name: home.name, code: home.code, score: scoreH, kit: home.kit },
    awayTeam: { name: away.name, code: away.code, score: scoreA, kit: away.kit },
    weather,
    isProcedural: true,
    blitzSeed: seed,
    durationSec: 4.0,
    fps: PITCH.FPS,
    defaultFrame: kickFrame,
    onFieldCall: {
      decision: 'PENALTY SAVED — PLAY ON',
      detail: `${away.gk.name} parried the penalty and ${away.cb.name} cleared the rebound; referee waved play on.`,
      flagStatus: 'NO FLAG',
    },
    commsTranscript: [
      { tLabel: '00:02', speaker: 'REF', text: 'Great save, rebound cleared — play on!' },
      { tLabel: '00:07', speaker: 'RO', text: `Syncing Cam 7 Goal-Line Rail and Cam 2 18-Yard Rail to kick-point Frame ${kickFrame}.` },
      {
        tLabel: '00:14',
        speaker: 'VAR',
        text: isViolation
          ? `Factual Law 14 breach! ${away.gk.name} is ${keeperJumpCm} cm off X=52.50m AND ${away.cb.name} encroached ${encroachCm} cm inside box. Ordering Penalty Retake!`
          : `All clear at Frame ${kickFrame}: ${away.gk.name} held X=52.50m and all defenders stayed behind 18-yard line & penalty arc. Save stands!`,
      },
    ],
    toolsEnabled: {
      offsideLines: false,
      boxLineLaser: true,
      goalBylineLaser: true,
      saotSkeleton: false,
      contactMarker: true,
      gltReplay: false,
    },
    lineOverlayType: 'goal_line',
    focusCenter: [gkPosAtKickX, 0.45, 0.0],
    actors,
    ballKeyframes,
    cameras,
    rulingOptions,
    timelineEvents: [
      {
        frame: kickFrame,
        type: 'kick',
        label: isViolation
          ? `Kick Strike · Keeper -${keeperJumpCm}cm & #${away.cb.number} +${encroachCm}cm`
          : 'Penalty Kick Strike (Law 14 Compliant)',
        pos: [41.5, 0.11, 0.0],
        intensity: 1.0,
        sound: 'kick',
        fx: 'chalk_dust',
      },
      {
        frame: Math.round(saveTime * 50),
        type: 'impact',
        label: `Keeper Save (${away.gk.name})`,
        pos: [51.9, 0.32, diveZ],
        intensity: 0.92,
        sound: 'chime',
        fx: 'shock_ring',
      },
      {
        frame: Math.round(clearTime * 50),
        type: 'kick',
        label: `Rebound Cleared (${away.cb.name})`,
        pos: [46.0, 0.14, round2(diveZ * 1.15)],
        intensity: 0.85,
        sound: 'kick',
        fx: weather === 'drizzle' ? 'water_spray' : 'turf_divot',
      },
    ],
    groundTruth: {
      correctRulingId: correctId,
      preferredActionType,
      summaryTitle: isViolation
        ? `PENALTY RETAKE (KEEPER -${keeperJumpCm} CM & ENCROACHMENT +${encroachCm} CM)`
        : 'CONFIRM: SAVE STANDS (LAWFUL PROCEDURE)',
      technicalExplanation: isViolation
        ? `At kick-point Frame ${kickFrame} (t=${kickTime.toFixed(2)}s), Cam 7 shows ${away.gk.name} jumped ${keeperJumpCm} cm forward off X=52.50m (to X=${gkPosAtKickX.toFixed(2)}m) before saving the kick, AND Cam 2 shows ${away.cb.name} ${encroachCm} cm inside the box (X=${cbPosAtKickX.toFixed(2)}m) before clearing the rebound. Factual Law 14 overturn orders a Penalty Retake without OFR.`
        : `At kick-point Frame ${kickFrame} (t=${kickTime.toFixed(2)}s), Cam 7 confirms ${away.gk.name} held goal-line contact on X=52.50m until the ball was struck, and Cam 2 confirms all defenders remained outside X=36.00m and the 9.15m arc. Save stands.`,
      lawArticle: 'IFAB Law 14.1 & 14.2 (Penalty Kick Procedure)',
      kickFrame,
      contactFrame: kickFrame,
      keyCameraIds: ['cam7_line_rail', 'cam2_offside'],
      needsRealTimeCheck: false,
      spatialTruth: {
        label: 'Law 14 Kick-Point Audit',
        measuredValue: isViolation
          ? `Keeper -${keeperJumpCm} cm Off Line · Defender +${encroachCm} cm Inside Box`
          : 'Keeper On Line (X=52.50m) · Defenders Behind Box',
        detail: isViolation
          ? `At Frame ${kickFrame}, keeper X=${gkPosAtKickX.toFixed(2)}m and defender X=${cbPosAtKickX.toFixed(2)}m.`
          : `At Frame ${kickFrame}, keeper X=52.50m and nearest defender X=35.52m (legal).`,
        focusPoint: [gkPosAtKickX, 0.2, 0.08],
      },
    },
    fanReactions: {
      ifCorrect: {
        homeSentiment: isViolation ? 94 : 26,
        awaySentiment: isViolation ? 14 : 92,
        neutralSentiment: 89,
        headline: isViolation
          ? `LAW 14 RETAKE ORDERED! KEEPER ${keeperJumpCm} CM OFF LINE & BOX ENCROACHMENT!`
          : 'CLEAN SAVE CONFIRMED! KEEPER ON LINE & ZERO ENCROACHMENT!',
        punditVerdict: isViolation
          ? `Synchronizing kick-point Frame ${kickFrame} on Cam 7 and Cam 2 exposed both the keeper jump and early defender entry.`
          : `Cam 7 and Cam 2 verify textbook Law 14 compliance at Frame ${kickFrame}. Spot-kick save legitimately stands.`,
        posts: [
          {
            handle: '@PGMOL_KMI',
            displayName: 'PGMOL Match Centre',
            badge: 'pgmol',
            verified: true,
            text: isViolation
              ? `${minute} ${home.code} ${scoreH}-${scoreA} ${away.code}: Factual Law 14 retake ordered (keeper off line + defender encroachment at Frame ${kickFrame}).`
              : `${minute} ${home.code} ${scoreH}-${scoreA} ${away.code}: Penalty save confirmed compliant under Law 14 at Frame ${kickFrame}.`,
            likes: '9.8K',
            reposts: '1.9K',
            timeAgo: 'Just now',
          },
        ],
      },
      ifWrong: {
        homeSentiment: isViolation ? 5 : 88,
        awaySentiment: isViolation ? 89 : 7,
        neutralSentiment: 10,
        headline: isViolation
          ? 'HOW WAS THAT RETAKE MISSED?! KEEPER OFF LINE & ENCROACHER CLEARED IT!'
          : 'UNJUST RETAKE ORDERED ON A COMPLETELY LEGAL SAVE!',
        punditVerdict: `Sync kick-point Frame ${kickFrame} across Cam 7 Goal-Line Rail and Cam 2 18-Yard Rail before deciding Law 14 procedure (factual, no OFR).`,
        posts: [
          {
            handle: '@RefWatchWeekly',
            displayName: 'Ref Watch Weekly',
            badge: 'pundit',
            verified: true,
            text: `Check Frame ${kickFrame} on BOTH Cam 7 (goal line) and Cam 2 (18-yard line) — Law 14 is strictly factual!`,
            likes: '20.6K',
            reposts: '4.5K',
            timeAgo: 'Just now',
          },
        ],
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Public Entry Point
// ---------------------------------------------------------------------------

export function generateProceduralIncident(
  categoryFilter: BlitzCategoryFilter = 'mixed',
  customSeed?: number
): VarIncident {
  const seed =
    customSeed !== undefined
      ? (Math.floor(customSeed) >>> 0) || 1
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;

  const rng = mulberry32(seed);

  // Pick non-clashing home and away clubs
  const homeIdx = Math.floor(rng() * CLUB_POOL.length);
  const home = CLUB_POOL[homeIdx];
  const awayCandidates = CLUB_POOL.filter(
    (c) => c.code !== home.code && c.colorGroup !== home.colorGroup
  );
  const away = awayCandidates[Math.floor(rng() * awayCandidates.length)];

  const weather = WEATHERS[Math.floor(rng() * WEATHERS.length)];
  const refName = REFEREES[Math.floor(rng() * REFEREES.length)];

  let category: VarCategory;
  if (categoryFilter === 'mixed') {
    const roll = rng();
    if (roll < 0.16) category = 'offside';
    else if (roll < 0.30) category = 'penalty';
    else if (roll < 0.50) category = 'goal_line';
    else if (roll < 0.64) category = 'red_card';
    else if (roll < 0.78) category = 'handball';
    else if (roll < 0.89) category = 'dogso';
    else category = 'penalty_procedure';
  } else {
    category = categoryFilter;
  }

  switch (category) {
    case 'offside':
      return buildOffsideBlitz(seed, home, away, weather, refName, rng);
    case 'penalty':
      return buildBoxEdgeBlitz(seed, home, away, weather, refName, rng);
    case 'goal_line':
      return rng() < 0.5
        ? buildGltBlitz(seed, home, away, weather, refName, rng)
        : buildBylineBlitz(seed, home, away, weather, refName, rng);
    case 'red_card':
      return buildTackleIntensityBlitz(seed, home, away, weather, refName, rng);
    case 'handball':
      return buildHandballBlitz(seed, home, away, weather, refName, rng);
    case 'dogso':
      return buildDogsoBlitz(seed, home, away, weather, refName, rng);
    case 'penalty_procedure':
      return buildPenaltyProcedureBlitz(seed, home, away, weather, refName, rng);
  }
}
