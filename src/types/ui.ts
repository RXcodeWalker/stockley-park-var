import { MutableRefObject } from 'react';
import {
  ActiveVarTool,
  CalibrationState,
  CameraId,
  CareerStats,
  EvaluatedVerdict,
  InspectionTelemetry,
  RulingOption,
  StadiumVerdictState,
  TimelineEvent,
  VarCategory,
  VarIncident,
} from './var';

export type ViewMode = 'single' | 'dual' | 'quad';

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
}

export interface HeaderBarProps {
  incident: VarIncident;
  totalCuratedCount: number;
  career: CareerStats;
  elapsedSec: number;
  muted: boolean;
  cinemaMode: boolean;
  onToggleMute: () => void;
  onToggleCinemaMode: () => void;
  onOpenCaseSelector: () => void;
  onOpenProtocolGuide: () => void;
  onStartBlitz: (category?: BlitzCategoryFilter) => void;
  onOpenMatchdaySummary: () => void;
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
  playbackRef: MutableRefObject<PlaybackRefState>;
  onSelectCamera: (camId: CameraId) => void;
  onFocusPaneCamera?: (camId: CameraId) => void;
  onSelectViewMode: (mode: ViewMode) => void;
  onSetDualSlot?: (slotIndex: 0 | 1, camId: CameraId) => void;
  onSetQuadSlot?: (slotIndex: 0 | 1 | 2 | 3, camId: CameraId) => void;
  onToggleBroadcastOverlay: () => void;
  onToggleFocusPeaking: () => void;
  onToggleRadar: () => void;
  onToggleCinemaMode: () => void;
  onSkipVerdictPreview?: () => void;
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
  onSelectCamera: (id: CameraId) => void;
  onToggleViewMode: (mode: ViewMode) => void;
  onSetDualSlot: (slotIndex: 0 | 1, camId: CameraId) => void;
  onSetQuadSlot: (slotIndex: 0 | 1 | 2 | 3, camId: CameraId) => void;
  onToggleRadar: () => void;
  onToggleBroadcastOverlay: () => void;
  onToggleFocusPeaking: () => void;
  onToggleCinemaMode: () => void;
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
  onTogglePlay: () => void;
  onSeekFrame: (frame: number) => void;
  onStepFrame: (delta: number) => void;
  onSetSpeed: (speed: number) => void;
  onJumpToDefault: () => void;
  onJumpToKickFrame: () => void;
}

export interface CalibrationToolsPanelProps {
  incident: VarIncident;
  currentFrame: number;
  activeTool: ActiveVarTool;
  calibration: CalibrationState;
  onSelectTool: (tool: ActiveVarTool) => void;
  onMarkKickFrame: () => void;
  onNudgeOffsideLine: (target: 'defender' | 'attacker', deltaCm: number) => void;
  onToggleSaot: () => void;
  onToggleLineLaser: () => void;
  onClearCalibration: () => void;
}

export interface DecisionConsoleProps {
  incident: VarIncident;
  selectedRulingId: string | null;
  telemetry: InspectionTelemetry;
  onSelectRuling: (rulingId: string) => void;
  onSubmitDecision: (ruling: RulingOption) => void;
}

export interface VerdictReportModalProps {
  incident: VarIncident;
  verdict: EvaluatedVerdict;
  calibration: CalibrationState;
  career: CareerStats;
  onNextIncident: () => void;
  onNextBlitz?: () => void;
  onReplayIncident: () => void;
  onReplayStadiumReaction?: () => void;
  onOpenCaseSelector: () => void;
  onOpenMatchdaySummary?: () => void;
}

export interface CaseSelectorModalProps {
  incidents: VarIncident[];
  currentIncidentId: string;
  career: CareerStats;
  onSelectIncident: (incidentId: string) => void;
  onStartBlitz: (category?: BlitzCategoryFilter) => void;
  onOpenMatchdaySummary: () => void;
  onClose: () => void;
}
