export const PITCH = {
  LENGTH: 105,
  WIDTH: 68,
  HALF_LENGTH: 52.5,
  HALF_WIDTH: 34,
  LINE_WIDTH: 0.12,
  RIGHT_GOAL_LINE_X: 52.5,
  LEFT_GOAL_LINE_X: -52.5,
  RIGHT_BOX_LINE_X: 36.0, // 52.5 - 16.5 (18 yards)
  RIGHT_BOX_HALF_Z: 20.16,
  RIGHT_SIX_YARD_X: 47.0, // 52.5 - 5.5
  RIGHT_SIX_YARD_HALF_Z: 9.16,
  RIGHT_PENALTY_SPOT_X: 41.5, // 52.5 - 11.0
  GOAL_HALF_WIDTH: 3.66, // 7.32m / 2
  GOAL_HEIGHT: 2.44,
  BALL_RADIUS: 0.11,
  FPS: 50,
} as const;

export interface JointAngles {
  torsoPitch: number;
  torsoRoll: number;
  torsoYaw: number;
  headPitch: number;
  headYaw: number;
  leftHipPitch: number;
  leftHipRoll: number;
  leftKneePitch: number;
  leftAnklePitch: number;
  rightHipPitch: number;
  rightHipRoll: number;
  rightKneePitch: number;
  rightAnklePitch: number;
  leftShoulderPitch: number;
  leftShoulderRoll: number;
  leftElbowPitch: number;
  rightShoulderPitch: number;
  rightShoulderRoll: number;
  rightElbowPitch: number;
}

export type PosePresetName =
  | 'idle'
  | 'jog'
  | 'sprint'
  | 'kickWindup'
  | 'kickStrike'
  | 'kickFollow'
  | 'slideTackle'
  | 'lungeTackle'
  | 'stumble'
  | 'fall'
  | 'diveLeft'
  | 'diveRight'
  | 'headerJump'
  | 'shield'
  | 'armOut'
  | 'armTucked'
  | 'refRun'
  | 'refWhistle'
  | 'refPointSpot'
  | 'refWavePlayOn'
  | 'refOfrSignal'
  | 'refYellowCard'
  | 'refRedCard'
  | 'celebrate';

export type HairStyleName = 'short' | 'fade' | 'curly' | 'buzz' | 'slick' | 'ponytail';

export interface PlayerKeyframe {
  t: number;
  pos: [number, number, number];
  yaw: number;
  preset?: PosePresetName;
  stridePhase?: number;
  hipsDrop?: number;
  joints?: Partial<JointAngles>;
}

export type ActorRole = 'attacker' | 'defender' | 'goalkeeper' | 'referee' | 'assistant';
export type TeamId = 'home' | 'away' | 'official';

export interface KitStyle {
  primary: string;
  secondary: string;
  shorts: string;
  socks: string;
  accent: string;
  pattern: 'solid' | 'stripes' | 'sash' | 'sleeves' | 'hoops';
}

export interface ActorConfig {
  id: string;
  name: string;
  number: number;
  role: ActorRole;
  team: TeamId;
  skinTone: string;
  hairColor: string;
  hairStyle?: HairStyleName;
  bootColor: string;
  glovesColor?: string;
  isKeySubject?: boolean;
  isCaptain?: boolean;
  hasShinPads?: boolean;
  keyframes: PlayerKeyframe[];
}

export interface BallKeyframe {
  t: number;
  pos: [number, number, number];
  spinAxis?: [number, number, number];
  spinRate?: number;
}

export type CameraId =
  | 'cam1_wide'
  | 'cam2_offside'
  | 'cam3_behind_goal'
  | 'cam4_low_reverse'
  | 'cam5_touchline'
  | 'cam6_spider'
  | 'cam7_line_rail';

export interface CameraPreset {
  id: CameraId;
  code: string;
  name: string;
  shortLabel: string;
  fov: number;
  basePos: [number, number, number];
  targetPos: [number, number, number];
  followBall?: number;
  handheldSway?: number;
  lensType: string;
  recommended?: boolean;
}

export type VarCategory =
  | 'offside'
  | 'penalty'
  | 'red_card'
  | 'goal_line'
  | 'handball'
  | 'dogso'
  | 'penalty_procedure';

export interface OnFieldCall {
  decision: string;
  detail: string;
  flagStatus: 'FLAG DOWN' | 'FLAG UP (OFFSIDE)' | 'FLAG UP (OUT OF PLAY)' | 'NO FLAG';
}

export type VarActionType = 'CONFIRM_ON_FIELD' | 'FACTUAL_OVERTURN' | 'RECOMMEND_OFR';

export interface RulingOption {
  id: string;
  label: string;
  sublabel: string;
  actionType: VarActionType;
  lawReference: string;
}

export interface ToolAvailability {
  offsideLines: boolean;
  boxLineLaser: boolean;
  goalBylineLaser: boolean;
  saotSkeleton: boolean;
  contactMarker: boolean;
  gltReplay?: boolean;
}

export interface OffsideTruth {
  defenderLineX: number;
  attackerLineX: number;
  marginCm: number; // positive = onside, negative = offside (or exact signed difference)
  isOffside: boolean;
  defenderBodyPart: string;
  attackerBodyPart: string;
  defenderActorId: string;
  attackerActorId: string;
}

export interface GltTruth {
  isGoal: boolean;
  marginMm: number; // positive = whole ball crossed goal line by +X mm; negative = short by |X| mm
  goalLineX: number; // typically PITCH.RIGHT_GOAL_LINE_X (52.50)
  ballCenterPos: [number, number, number];
  keyFrame: number;
  headline: string;
}

export interface GroundTruth {
  correctRulingId: string;
  preferredActionType: VarActionType;
  summaryTitle: string;
  technicalExplanation: string;
  lawArticle: string;
  kickFrame?: number;
  contactFrame?: number;
  keyCameraIds: CameraId[];
  needsRealTimeCheck?: boolean;
  offsideTruth?: OffsideTruth;
  gltTruth?: GltTruth;
  spatialTruth?: {
    label: string;
    measuredValue: string;
    detail: string;
    focusPoint: [number, number, number];
  };
}

export interface SocialPostTemplate {
  handle: string;
  displayName: string;
  badge: 'home' | 'away' | 'pundit' | 'neutral' | 'pgmol';
  verified?: boolean;
  text: string;
  likes: string;
  reposts: string;
  timeAgo: string;
}

export interface FanReactionOutcome {
  homeSentiment: number; // 0..100
  awaySentiment: number; // 0..100
  neutralSentiment: number; // 0..100
  headline: string;
  punditVerdict: string;
  posts: SocialPostTemplate[];
}

export type MatchEventType =
  | 'kick'
  | 'impact'
  | 'tackle'
  | 'whistle'
  | 'goal'
  | 'crossbar'
  | 'handball'
  | 'phase_1'
  | 'phase_2';

export interface TimelineEvent {
  frame: number;
  type: MatchEventType;
  label: string;
  pos?: [number, number, number];
  intensity?: number;
  sound?:
    | 'kick'
    | 'slide'
    | 'clang'
    | 'whistle'
    | 'chime'
    | 'gasp'
    | 'net'
    | 'cheer'
    | 'squelch';
  fx?: 'turf_divot' | 'water_spray' | 'shock_ring' | 'chalk_dust';
}

export interface AppPhaseInfo {
  phase: 1 | 2;
  label: string;
  frame: number;
  focusCenter: [number, number, number];
  description: string;
}

export interface LiveMatchWatchConfig {
  sequenceId: string;
  offenceWindowStartSec: number;
  offenceWindowEndSec: number;
  optimalStopSec: number;
  hasActionableOffence: boolean;
  decoyEvents?: { timeSec: number; label: string }[];
  broadcastTicker: string;
}

export type WeatherCondition = 'clear' | 'drizzle' | 'mist';

export interface VarIncident {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  category: VarCategory;
  difficulty: 'STANDARD' | 'TIGHT' | 'CONTROVERSIAL';
  competition: string;
  stadium: string;
  minute: string;
  homeTeam: { name: string; code: string; score: number; kit: KitStyle };
  awayTeam: { name: string; code: string; score: number; kit: KitStyle };
  durationSec: number;
  fps: number;
  defaultFrame: number;
  onFieldCall: OnFieldCall;
  commsTranscript: { tLabel: string; speaker: 'REF' | 'AVAR' | 'RO' | 'VAR'; text: string }[];
  toolsEnabled: ToolAvailability;
  lineOverlayType?: '18_yard' | 'goal_line' | 'byline' | 'offside_plane';
  focusCenter: [number, number, number];
  actors: ActorConfig[];
  ballKeyframes: BallKeyframe[];
  cameras: CameraPreset[];
  rulingOptions: RulingOption[];
  groundTruth: GroundTruth;
  fanReactions: {
    ifCorrect: FanReactionOutcome;
    ifWrong: FanReactionOutcome;
  };
  weather?: WeatherCondition;
  isProcedural?: boolean;
  blitzSeed?: number;
  appPhases?: AppPhaseInfo[];
  timelineEvents?: TimelineEvent[];
  liveWatch?: LiveMatchWatchConfig;
}

export type ActiveVarTool =
  | 'inspect'
  | 'offside_defender'
  | 'offside_attacker'
  | 'line_laser'
  | 'pin_contact';

export interface CalibrationState {
  kickFrame: number | null;
  defenderLineX: number | null;
  defenderPoint: [number, number, number] | null;
  attackerLineX: number | null;
  attackerPoint: [number, number, number] | null;
  saotEnabled: boolean;
  lineLaserEnabled: boolean;
  gltReplayActive?: boolean;
  pinnedContacts: { frame: number; pos: [number, number, number]; label: string }[];
}

export interface InspectionTelemetry {
  camerasVisited: CameraId[];
  usedRealTime: boolean;
  usedSlowMo: boolean;
  usedFrameStep: boolean;
  usedZoom: boolean;
  usedLineOrOffsideTool: boolean;
  elapsedDecisionSec: number;
}

export interface EvaluatedVerdict {
  incidentId: string;
  selectedRuling: RulingOption;
  isDecisionCorrect: boolean;
  isProtocolOptimal: boolean;
  totalScore: number; // 0..100
  processScore: number; // 0..100
  calibrationAccuracyCm: number | null;
  kmiGrade: 'A+' | 'A' | 'B' | 'C' | 'F';
  processChecklist: { label: string; passed: boolean; note: string }[];
  fanOutcome: FanReactionOutcome;
  speedBonusNote: string;
  fanTrustScore?: number;
  checkSec?: number;
}

export interface LiveWatchEvaluation {
  sequenceId: string;
  stoppedPlay: boolean;
  stopTimeSec: number | null;
  reactionDeltaSec: number | null;
  timingGrade: 'INSTANT' | 'GOOD' | 'EARLY' | 'LATE' | 'MISSED' | 'CLEAN_HOLD';
  timingScore: number;
  timingNote: string;
  combinedScore: number;
}

export type AcademyDrillId =
  | 'parallax_trap'
  | 'force_audit'
  | 'box_boundary'
  | 'handball_silhouette';

export interface AcademyDrillResult {
  drillId: AcademyDrillId;
  bestScore: number;
  roundsPassed: number;
  totalRounds: number;
  medal: 'GOLD' | 'SILVER' | 'BRONZE' | 'NONE';
  completedAtIso: string;
}

export interface AcademyDrillDefinition {
  id: AcademyDrillId;
  title: string;
  subtitle: string;
  description: string;
  category: VarCategory;
  durationSec: number;
  roundCount: number;
  keySkillHint: string;
  recommendedRuleFocus: string;
}

export interface MatchdayEntry {
  incidentId: string;
  title: string;
  category: VarCategory;
  isProcedural?: boolean;
  verdict: EvaluatedVerdict;
  checkSec: number;
  fanTrustScore: number;
}

export interface MatchdayWeekendState {
  matchdayNumber: number;
  targetMatches: number;
  entries: MatchdayEntry[];
  completedAtIso: string | null;
}

export interface CareerStats {
  completedIds: string[];
  resultsById: Record<string, EvaluatedVerdict>;
  streak: number;
  bestStreak: number;
  blitzCompleted?: number;
  blitzCorrect?: number;
  matchday?: MatchdayWeekendState;
  academyResults?: Record<string, AcademyDrillResult>;
  liveWatchCompleted?: number;
  liveWatchBestScore?: number;
}

export type JumbotronStatus =
  | 'VAR_CHECKING'
  | 'OFR_REVIEW'
  | 'GOAL_AWARDED'
  | 'GOAL_DISALLOWED'
  | 'PENALTY'
  | 'NO_PENALTY'
  | 'RED_CARD'
  | 'YELLOW_CARD';

export interface StadiumVerdictState {
  status: JumbotronStatus;
  headline: string;
  isPositiveCall: boolean;
  actionType: VarActionType;
  cardToShow?: 'yellow' | 'red' | 'none';
  triggeredAtMs: number;
}
