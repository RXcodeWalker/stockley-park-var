import { MutableRefObject } from 'react';
import {
  AcademyDrillDefinition,
  AcademyDrillId,
  AcademyDrillResult,
  ActiveVarTool,
  CalibrationState,
  CameraId,
  CareerStats,
  EvaluatedVerdict,
  InspectionTelemetry,
  LiveWatchEvaluation,
  RulingOption,
  StadiumVerdictState,
  TimelineEvent,
  VarCategory,
  VarIncident,
} from './var';

export type ViewMode = 'single' | 'dual' | 'quad';

export type OperatorMode = 'standard' | 'pro';

export type GamePlayMode = 'review' | 'live_watch' | 'academy';

export type LiveWatchPhase = 'watching' | 'stopped_checking' | 'completed';

export type BlitzCategoryFilter = 'mixed' | VarCategory;

export interface BroadcastOverlaySettings {
  enabled: boolean;
  focusPeaking: boolean;
}

export interface PlaybackRefState {
  frame: number;
  timeSec: number;
  isPlaying: boolean;
  speed: number; // 0.1 | 0.25 | 0.5 | 1.0
}

export interface ViewportZoomState {
  zoom: number; // 1.0 to 6.0
  panX: number; // -0.45 to 0.45 normalized
  panY: number; // -0.45 to 0.45 normalized
}

export interface HoverCalibrationReadout {
  worldPos: [number, number, number];
  screenX: number;
  screenY: number;
  snappedActorLabel?: string;
}

export interface GuidedStepStatus {
  step1Scrubbed: boolean;
  step2AngleChecked: boolean;
  step3VerifiedTool: boolean;
  step4RulingSelected: boolean;
}

export interface LiveWatchSessionState {
  active: boolean;
  phase: LiveWatchPhase;
  stopTimeSec: number | null;
  stopFrame: number | null;
  timingResult: LiveWatchEvaluation | null;
}

export interface AcademySessionState {
  active: boolean;
  drill: AcademyDrillDefinition;
  roundIndex: number; // 0-based
  totalRounds: number;
  remainingSec: number;
  roundScores: number[];
  roundsPassed: number;
  lastRoundFeedback: {
    passed: boolean;
    headline: string;
    score: number;
  } | null;
  finishedResult: AcademyDrillResult | null;
}

export interface VarViewportCanvasProps {
  incident: VarIncident;
  playbackRef: MutableRefObject<PlaybackRefState>;
  currentFrame: number; // discrete synced state for tools/overlay
  viewMode: ViewMode;
  activeCameraId: CameraId;
  dualCameraIds: [CameraId, CameraId];
  quadCameraIds: [CameraId, CameraId, CameraId, CameraId];
  onSelectCamera: (camId: CameraId) => void;
  onFocusPaneCamera?: (camId: CameraId) => void;
  onSelectViewMode: (mode: ViewMode) => void;
  activeTool: ActiveVarTool;
  calibration: CalibrationState;
  zoomState: ViewportZoomState;
  onZoomChange: (next: ViewportZoomState) => void;
  onCalibratePoint: (
    tool: ActiveVarTool,
    worldPos: [number, number, number],
    snappedLabel?: string
  ) => void;
  onHoverPoint?: (info: HoverCalibrationReadout | null) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  broadcastOverlay: BroadcastOverlaySettings;
  stadiumVerdict: StadiumVerdictState | null;
  timelineEvents: TimelineEvent[];
  freeOrbit?: boolean;
  onToggleFreeOrbit?: () => void;
  gltReplayActive?: boolean;
  showGroundTruth?: boolean;
  smoothCameraCut?: boolean;
}

export interface HeaderBarProps {
  incident: VarIncident;
  totalCuratedCount: number;
  career: CareerStats;
  elapsedSec: number;
  muted: boolean;
  cinemaMode: boolean;
  operatorMode: OperatorMode;
  playMode: GamePlayMode;
  academySession: AcademySessionState | null;
  liveWatchSession: LiveWatchSessionState | null;
  onChangeOperatorMode: (mode: OperatorMode) => void;
  onToggleMute: () => void;
  onToggleCinemaMode: () => void;
  onOpenCaseSelector: () => void;
  onOpenProtocolGuide: () => void;
  onStartBlitz: (category?: BlitzCategoryFilter) => void;
  onStartLiveWatch: (sequenceId?: string) => void;
  onOpenAcademy: () => void;
  onOpenMatchdaySummary: () => void;
  onExitSpecialMode?: () => void;
}

export interface BroadcastHudProps {
  incident: VarIncident;
  currentFrame: number;
  isPlaying: boolean;
  speed: number;
  viewMode: ViewMode;
  activeCameraId: CameraId;
  dualCameraIds: [CameraId, CameraId];
  quadCameraIds: [CameraId, CameraId, CameraId, CameraId];
  activeTool: ActiveVarTool;
  zoomState: ViewportZoomState;
  calibration: CalibrationState;
  hoverInfo: HoverCalibrationReadout | null;
  viewportCanvas: HTMLCanvasElement | null;
  broadcastOverlay: BroadcastOverlaySettings;
  stadiumVerdict: StadiumVerdictState | null;
  cinemaMode: boolean;
  showRadar: boolean;
  operatorMode: OperatorMode;
  freeOrbit: boolean;
  playbackRef: MutableRefObject<PlaybackRefState>;
  liveWatchSession?: LiveWatchSessionState | null;
  academySession?: AcademySessionState | null;
  commsDismissed?: boolean;
  proofMode?: boolean;
  onSelectCamera: (camId: CameraId) => void;
  onFocusPaneCamera?: (camId: CameraId) => void;
  onSelectViewMode: (mode: ViewMode) => void;
  onSetDualSlot?: (slotIndex: 0 | 1, camId: CameraId) => void;
  onSetQuadSlot?: (slotIndex: 0 | 1 | 2 | 3, camId: CameraId) => void;
  onToggleBroadcastOverlay: () => void;
  onToggleFocusPeaking: () => void;
  onToggleRadar: () => void;
  onToggleCinemaMode: () => void;
  onToggleFreeOrbit: () => void;
  onToggleGltReplay?: () => void;
  onToggleCommsDismissed?: () => void;
  onJumpToRecommendedAngle?: () => void;
  onJumpToKeyFrame?: () => void;
  onStopPlayLiveWatch?: () => void;
  onSkipVerdictPreview?: () => void;
  onReopenVerdictReport?: () => void;
  onNextIncidentFromProof?: () => void;
  onCloseProofMode?: () => void;
}

export interface CameraDeckProps {
  incident: VarIncident;
  activeCameraId: CameraId;
  viewMode: ViewMode;
  dualCameraIds: [CameraId, CameraId];
  quadCameraIds: [CameraId, CameraId, CameraId, CameraId];
  camerasVisited: CameraId[];
  zoomState: ViewportZoomState;
  showRadar: boolean;
  broadcastOverlay: BroadcastOverlaySettings;
  cinemaMode: boolean;
  operatorMode: OperatorMode;
  freeOrbit: boolean;
  onSelectCamera: (id: CameraId) => void;
  onToggleViewMode: (mode: ViewMode) => void;
  onSetDualSlot: (slotIndex: 0 | 1, camId: CameraId) => void;
  onSetQuadSlot: (slotIndex: 0 | 1 | 2 | 3, camId: CameraId) => void;
  onToggleRadar: () => void;
  onToggleBroadcastOverlay: () => void;
  onToggleFocusPeaking: () => void;
  onToggleCinemaMode: () => void;
  onToggleFreeOrbit: () => void;
  onJumpToRecommendedAngle?: () => void;
  onResetZoom: () => void;
  onStepZoom: (delta: number) => void;
}

export interface PlaybackConsoleProps {
  incident: VarIncident;
  currentFrame: number;
  isPlaying: boolean;
  speed: number;
  kickFrame: number | null;
  timelineEvents: TimelineEvent[];
  operatorMode: OperatorMode;
  liveWatchWatching?: boolean;
  onTogglePlay: () => void;
  onSeekFrame: (frame: number) => void;
  onStepFrame: (delta: number) => void;
  onSetSpeed: (speed: number) => void;
  onJumpToDefault: () => void;
  onJumpToKeyFrame?: () => void;
  onJumpToKickFrame: () => void;
  onStopPlayLiveWatch?: () => void;
}

export interface CalibrationToolsPanelProps {
  incident: VarIncident;
  currentFrame: number;
  activeTool: ActiveVarTool;
  calibration: CalibrationState;
  operatorMode: OperatorMode;
  guidedSteps: GuidedStepStatus;
  onSelectTool: (tool: ActiveVarTool) => void;
  onMarkKickFrame: () => void;
  onNudgeOffsideLine: (target: 'defender' | 'attacker', deltaCm: number) => void;
  onToggleSaot: () => void;
  onToggleLineLaser: () => void;
  onToggleGltReplay?: () => void;
  onClearCalibration: () => void;
  onJumpToKeyFrame: () => void;
  onJumpToRecommendedAngle: () => void;
}

export interface DecisionConsoleProps {
  incident: VarIncident;
  selectedRulingId: string | null;
  telemetry: InspectionTelemetry;
  operatorMode: OperatorMode;
  guidedSteps: GuidedStepStatus;
  disabledReason?: string | null;
  onSelectRuling: (rulingId: string) => void;
  onSubmitDecision: (ruling: RulingOption) => void;
}

export interface VerdictReportModalProps {
  incident: VarIncident;
  verdict: EvaluatedVerdict;
  calibration: CalibrationState;
  career: CareerStats;
  liveWatchTiming?: LiveWatchEvaluation | null;
  onNextIncident: () => void;
  onNextBlitz?: () => void;
  onNextLiveWatch?: () => void;
  onReplayIncident: () => void;
  onReplayStadiumReaction?: () => void;
  onShowProofIn3D?: () => void;
  onOpenCaseSelector: () => void;
  onOpenMatchdaySummary?: () => void;
}

export interface CaseSelectorModalProps {
  incidents: VarIncident[];
  liveWatchSequences?: VarIncident[];
  currentIncidentId: string;
  career: CareerStats;
  onSelectIncident: (incidentId: string) => void;
  onStartBlitz: (category?: BlitzCategoryFilter) => void;
  onStartLiveWatch?: (sequenceId?: string) => void;
  onOpenAcademy?: () => void;
  onOpenMatchdaySummary: () => void;
  onClose: () => void;
}

export interface AcademyModalProps {
  drills: AcademyDrillDefinition[];
  career: CareerStats;
  activeSession: AcademySessionState | null;
  onStartDrill: (drillId: AcademyDrillId) => void;
  onExitDrill: () => void;
  onClose: () => void;
}
