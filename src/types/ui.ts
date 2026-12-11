import { MutableRefObject } from 'react';
import {
  ActiveVarTool,
  CalibrationState,
  CameraId,
  CareerStats,
  EvaluatedVerdict,
  InspectionTelemetry,
  RulingOption,
  VarIncident,
} from './var';

export type ViewMode = 'single' | 'quad';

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
  quadCameraIds: [CameraId, CameraId, CameraId, CameraId];
  onSelectCamera: (camId: CameraId) => void;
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
}

export interface HeaderBarProps {
  incident: VarIncident;
  career: CareerStats;
  elapsedSec: number;
  muted: boolean;
  onToggleMute: () => void;
  onOpenCaseSelector: () => void;
  onOpenProtocolGuide: () => void;
}

export interface BroadcastHudProps {
  incident: VarIncident;
  currentFrame: number;
  isPlaying: boolean;
  speed: number;
  viewMode: ViewMode;
  activeCameraId: CameraId;
  activeTool: ActiveVarTool;
  zoomState: ViewportZoomState;
  calibration: CalibrationState;
  hoverInfo: HoverCalibrationReadout | null;
  viewportCanvas: HTMLCanvasElement | null;
}

export interface CameraDeckProps {
  incident: VarIncident;
  activeCameraId: CameraId;
  viewMode: ViewMode;
  quadCameraIds: [CameraId, CameraId, CameraId, CameraId];
  camerasVisited: CameraId[];
  zoomState: ViewportZoomState;
  onSelectCamera: (id: CameraId) => void;
  onToggleViewMode: (mode: ViewMode) => void;
  onResetZoom: () => void;
  onStepZoom: (delta: number) => void;
}

export interface PlaybackConsoleProps {
  incident: VarIncident;
  currentFrame: number;
  isPlaying: boolean;
  speed: number;
  kickFrame: number | null;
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
  onNextIncident: () => void;
  onReplayIncident: () => void;
  onOpenCaseSelector: () => void;
}

export interface CaseSelectorModalProps {
  incidents: VarIncident[];
  currentIncidentId: string;
  career: CareerStats;
  onSelectIncident: (incidentId: string) => void;
  onClose: () => void;
}
