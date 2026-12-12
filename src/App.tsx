import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, ShieldAlert, Sparkles, X } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { BroadcastHud } from './components/BroadcastHud';
import { CalibrationToolsPanel } from './components/CalibrationToolsPanel';
import { CameraDeck } from './components/CameraDeck';
import { CaseSelectorModal } from './components/CaseSelectorModal';
import { DecisionConsole } from './components/DecisionConsole';
import { FirstRunTour } from './components/FirstRunTour';
import { HeaderBar } from './components/HeaderBar';
import { MatchdaySummaryModal } from './components/MatchdaySummaryModal';
import { PlaybackConsole } from './components/PlaybackConsole';
import { VerdictReportModal } from './components/VerdictReportModal';
import { INCIDENTS, getIncidentById } from './data/incidents';
import { generateProceduralIncident } from './engine/incidentGenerator';
import { deriveTimelineEvents } from './engine/timelineEvents';
import { createEmptyMatchday, evaluateVarDecision } from './engine/verdictEvaluator';
import { VarViewportCanvas } from './three/VarViewportCanvas';
import {
  BlitzCategoryFilter,
  BroadcastOverlaySettings,
  HoverCalibrationReadout,
  PlaybackRefState,
  ViewMode,
  ViewportZoomState,
} from './types/ui';
import {
  ActiveVarTool,
  CalibrationState,
  CameraId,
  CareerStats,
  EvaluatedVerdict,
  InspectionTelemetry,
  JumbotronStatus,
  RulingOption,
  StadiumVerdictState,
  VarIncident,
} from './types/var';

const CAREER_STORAGE_KEY = 'stockley_park_var_career_v1';
const TOUR_STORAGE_KEY = 'stockley_park_var_tour_done_v1';

const INITIAL_CAREER: CareerStats = {
  completedIds: [],
  resultsById: {},
  streak: 0,
  bestStreak: 0,
  blitzCompleted: 0,
  blitzCorrect: 0,
  matchday: createEmptyMatchday(1),
};

function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return INITIAL_CAREER;
    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    if (!parsed || !Array.isArray(parsed.completedIds) || !parsed.resultsById) {
      return INITIAL_CAREER;
    }
    const md = parsed.matchday;
    return {
      completedIds: parsed.completedIds,
      resultsById: parsed.resultsById,
      streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      blitzCompleted: typeof parsed.blitzCompleted === 'number' ? parsed.blitzCompleted : 0,
      blitzCorrect: typeof parsed.blitzCorrect === 'number' ? parsed.blitzCorrect : 0,
      matchday:
        md && Array.isArray(md.entries)
          ? {
              matchdayNumber: typeof md.matchdayNumber === 'number' ? md.matchdayNumber : 1,
              targetMatches: typeof md.targetMatches === 'number' ? md.targetMatches : 5,
              entries: md.entries,
              completedAtIso: md.completedAtIso ?? null,
            }
          : createEmptyMatchday(1),
    };
  } catch {
    return INITIAL_CAREER;
  }
}

function shouldShowFirstRunTour(): boolean {
  try {
    return localStorage.getItem(TOUR_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

function markTourDone(): void {
  try {
    localStorage.setItem(TOUR_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

function createInitialCalibration(incident: VarIncident): CalibrationState {
  return {
    kickFrame: null,
    defenderLineX: null,
    defenderPoint: null,
    attackerLineX: null,
    attackerPoint: null,
    saotEnabled: false,
    lineLaserEnabled:
      incident.toolsEnabled.boxLineLaser || incident.toolsEnabled.goalBylineLaser,
    pinnedContacts: [],
  };
}

function createInitialTelemetry(initialCam: CameraId): InspectionTelemetry {
  return {
    camerasVisited: [initialCam],
    usedRealTime: false,
    usedSlowMo: false,
    usedFrameStep: false,
    usedZoom: false,
    usedLineOrOffsideTool: false,
    elapsedDecisionSec: 0,
  };
}

function getDefaultDualCameraIds(incident: VarIncident): [CameraId, CameraId] {
  const cams = incident.cameras;
  const recommendedCam = cams.find((c) => c.recommended && c.id !== cams[0]?.id);
  return [
    cams[0]?.id ?? 'cam1_wide',
    recommendedCam?.id ?? cams[3]?.id ?? cams[1]?.id ?? 'cam4_low_reverse',
  ];
}

function getDefaultQuadCameraIds(
  incident: VarIncident
): [CameraId, CameraId, CameraId, CameraId] {
  const cams = incident.cameras;
  return [
    cams[0]?.id ?? 'cam1_wide',
    cams[1]?.id ?? 'cam2_offside',
    cams[2]?.id ?? 'cam3_behind_goal',
    cams[3]?.id ?? 'cam4_low_reverse',
  ];
}

function buildStadiumVerdictState(
  incident: VarIncident,
  ruling: RulingOption,
  evaluated: EvaluatedVerdict
): StadiumVerdictState {
  const upper = ruling.label.toUpperCase();
  let status: JumbotronStatus = 'OFR_REVIEW';
  let cardToShow: StadiumVerdictState['cardToShow'] = 'none';

  if (upper.includes('RED CARD')) {
    status = 'RED_CARD';
    cardToShow = 'red';
  } else if (upper.includes('YELLOW CARD') || upper.includes('SIMULATION')) {
    status = 'YELLOW_CARD';
    cardToShow = 'yellow';
  } else if (upper.includes('GOAL DISALLOWED') || upper.includes('NO GOAL')) {
    status = 'GOAL_DISALLOWED';
  } else if (upper.includes('GOAL AWARDED') || upper.includes('GOAL STANDS')) {
    status = 'GOAL_AWARDED';
  } else if (
    upper.includes('NO PENALTY') ||
    upper.includes('PLAY ON') ||
    upper.includes('FREE KICK')
  ) {
    status = 'NO_PENALTY';
  } else if (upper.includes('PENALTY')) {
    status = 'PENALTY';
  } else if (ruling.actionType === 'RECOMMEND_OFR') {
    status = 'OFR_REVIEW';
  } else {
    status =
      incident.category === 'offside' || incident.category === 'goal_line'
        ? 'GOAL_AWARDED'
        : 'NO_PENALTY';
  }

  return {
    status,
    headline: ruling.label.replace(/^(FACTUAL OVERTURN|RECOMMEND OFR|CONFIRM ON-FIELD)\s*[:—-]\s*/i, ''),
    isPositiveCall: evaluated.isDecisionCorrect,
    actionType: ruling.actionType,
    cardToShow,
    triggeredAtMs: performance.now(),
  };
}

export const App: React.FC = () => {
  const [currentIncidentId, setCurrentIncidentId] = useState<string>(INCIDENTS[0].id);
  const [activeProceduralIncident, setActiveProceduralIncident] =
    useState<VarIncident | null>(null);
  const [lastBlitzFilter, setLastBlitzFilter] = useState<BlitzCategoryFilter>('mixed');

  const incident = useMemo(() => {
    if (
      activeProceduralIncident &&
      activeProceduralIncident.id === currentIncidentId
    ) {
      return activeProceduralIncident;
    }
    return getIncidentById(currentIncidentId);
  }, [activeProceduralIncident, currentIncidentId]);

  const timelineEvents = useMemo(() => deriveTimelineEvents(incident), [incident]);

  const [career, setCareer] = useState<CareerStats>(() => loadCareerStats());
  const [verdict, setVerdict] = useState<EvaluatedVerdict | null>(null);
  const [verdictModalOpen, setVerdictModalOpen] = useState<boolean>(false);
  const [stadiumVerdict, setStadiumVerdict] = useState<StadiumVerdictState | null>(null);
  const verdictRevealTimerRef = useRef<number | null>(null);

  const [showCaseSelector, setShowCaseSelector] = useState(false);
  const [showProtocolGuide, setShowProtocolGuide] = useState(false);
  const [showMatchdaySummary, setShowMatchdaySummary] = useState(false);
  const [showTour, setShowTour] = useState<boolean>(() => shouldShowFirstRunTour());
  const [tourStep, setTourStep] = useState<number>(0);

  const [muted, setMuted] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [showRadar, setShowRadar] = useState(true);
  const [broadcastOverlay, setBroadcastOverlay] = useState<BroadcastOverlaySettings>({
    enabled: false,
    focusPeaking: false,
  });

  // Viewport & camera state
  const [viewMode, setViewMode] = useState<ViewMode>('single');
  const [activeCameraId, setActiveCameraId] = useState<CameraId>('cam1_wide');
  const [dualCameraIds, setDualCameraIds] = useState<[CameraId, CameraId]>(() =>
    getDefaultDualCameraIds(incident)
  );
  const [quadCameraIds, setQuadCameraIds] = useState<
    [CameraId, CameraId, CameraId, CameraId]
  >(() => getDefaultQuadCameraIds(incident));
  const [zoomState, setZoomState] = useState<ViewportZoomState>({
    zoom: 1.0,
    panX: 0,
    panY: 0,
  });
  const [viewportCanvas, setViewportCanvas] = useState<HTMLCanvasElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverCalibrationReadout | null>(null);

  // Playback state (high-frequency ref + discrete React frame state)
  const playbackRef = useRef<PlaybackRefState>({
    frame: 0,
    timeSec: 0,
    isPlaying: true,
    speed: 1.0,
  });
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.0);

  // VAR tools & decision state
  const [activeTool, setActiveTool] = useState<ActiveVarTool>('inspect');
  const [calibration, setCalibration] = useState<CalibrationState>(() =>
    createInitialCalibration(incident)
  );
  const [selectedRulingId, setSelectedRulingId] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<InspectionTelemetry>(() =>
    createInitialTelemetry('cam1_wide')
  );
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const clearVerdictRevealTimer = useCallback(() => {
    if (verdictRevealTimerRef.current !== null) {
      window.clearTimeout(verdictRevealTimerRef.current);
      verdictRevealTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearVerdictRevealTimer();
  }, [clearVerdictRevealTimer]);

  // Persist career stats
  useEffect(() => {
    try {
      localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(career));
    } catch {
      // Ignore storage quota errors
    }
  }, [career]);

  // Unlock audio on first user gesture
  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Load/reset incident state when switching incidents
  const resetForIncident = useCallback(
    (targetIncident: VarIncident) => {
      clearVerdictRevealTimer();
      const firstCam = targetIncident.cameras[0]?.id ?? 'cam1_wide';
      playbackRef.current = {
        frame: 0,
        timeSec: 0,
        isPlaying: true,
        speed: 1.0,
      };
      setCurrentFrame(0);
      setIsPlaying(true);
      setSpeed(1.0);
      setViewMode('single');
      setActiveCameraId(firstCam);
      setDualCameraIds(getDefaultDualCameraIds(targetIncident));
      setQuadCameraIds(getDefaultQuadCameraIds(targetIncident));
      setZoomState({ zoom: 1.0, panX: 0, panY: 0 });
      setHoverInfo(null);
      setActiveTool('inspect');
      setCalibration(createInitialCalibration(targetIncident));
      setSelectedRulingId(null);
      setTelemetry(createInitialTelemetry(firstCam));
      setElapsedSec(0);
      setVerdict(null);
      setVerdictModalOpen(false);
      setStadiumVerdict(null);
    },
    [clearVerdictRevealTimer]
  );

  const handleSelectIncident = useCallback(
    (incidentId: string) => {
      const next = getIncidentById(incidentId);
      setActiveProceduralIncident(null);
      setCurrentIncidentId(next.id);
      resetForIncident(next);
      setShowCaseSelector(false);
      setShowMatchdaySummary(false);
      soundEngine.playCameraCut();
    },
    [resetForIncident]
  );

  const handleStartBlitz = useCallback(
    (category: BlitzCategoryFilter = 'mixed') => {
      const next = generateProceduralIncident(category);
      setLastBlitzFilter(category);
      setActiveProceduralIncident(next);
      setCurrentIncidentId(next.id);
      resetForIncident(next);
      setShowCaseSelector(false);
      setShowMatchdaySummary(false);
      soundEngine.playCameraCut();
    },
    [resetForIncident]
  );

  const handleNextBlitz = useCallback(() => {
    handleStartBlitz(lastBlitzFilter);
  }, [handleStartBlitz, lastBlitzFilter]);

  const anyModalOpen =
    verdictModalOpen ||
    showCaseSelector ||
    showProtocolGuide ||
    showMatchdaySummary ||
    showTour;

  // Dynamic stadium anticipation tension during active check
  useEffect(() => {
    const active = !verdict && !stadiumVerdict && !anyModalOpen;
    soundEngine.setCheckTension(active, elapsedSec);
  }, [verdict, stadiumVerdict, anyModalOpen, elapsedSec]);

  // Master 60fps playback clock + synced match audio events
  useEffect(() => {
    let rafId = 0;
    let prevTs = performance.now();
    let realTimePlayAccum = 0;
    let slowMoPlayAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - prevTs) / 1000));
      prevTs = now;

      const pb = playbackRef.current;
      if (pb.isPlaying && !verdict && !stadiumVerdict && !anyModalOpen) {
        let nextTime = pb.timeSec + dt * pb.speed;
        const wrapped = nextTime >= incident.durationSec;
        if (wrapped) {
          nextTime = 0;
        }
        pb.timeSec = nextTime;
        const fps = incident.fps || 50;
        const totalFrames = Math.round(incident.durationSec * fps);
        const nextFrame = Math.min(
          totalFrames - 1,
          Math.max(0, Math.floor(nextTime * fps))
        );

        if (nextFrame !== pb.frame) {
          const prevFrame = pb.frame;
          pb.frame = nextFrame;
          setCurrentFrame(nextFrame);

          // Trigger frame-synced match audio cues cleanly on forward frame crossings
          if (!wrapped && nextFrame > prevFrame && nextFrame - prevFrame <= 12) {
            for (let i = 0; i < timelineEvents.length; i++) {
              const ev = timelineEvents[i];
              if (ev.frame > prevFrame && ev.frame <= nextFrame && ev.sound) {
                soundEngine.playTimelineEventSound(ev.sound, ev.intensity ?? 1.0);
              }
            }
          }
        }

        // Accumulate deliberate speed-mode inspection telemetry
        if (pb.speed >= 0.99) {
          realTimePlayAccum += dt;
          if (realTimePlayAccum >= 0.45) {
            realTimePlayAccum = -999; // fire once
            setTelemetry((prev) =>
              prev.usedRealTime ? prev : { ...prev, usedRealTime: true }
            );
          }
        } else {
          slowMoPlayAccum += dt;
          if (slowMoPlayAccum >= 0.25) {
            slowMoPlayAccum = -999;
            setTelemetry((prev) =>
              prev.usedSlowMo ? prev : { ...prev, usedSlowMo: true }
            );
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [incident, timelineEvents, verdict, stadiumVerdict, anyModalOpen]);

  // Matchday Check Timer (1Hz)
  useEffect(() => {
    if (verdict || stadiumVerdict || anyModalOpen) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verdict, stadiumVerdict, anyModalOpen]);

  const markCamerasVisited = useCallback((camIds: CameraId[]) => {
    setTelemetry((prev) => {
      const missing = camIds.filter((id) => !prev.camerasVisited.includes(id));
      if (missing.length === 0) return prev;
      return { ...prev, camerasVisited: [...prev.camerasVisited, ...missing] };
    });
  }, []);

  // Playback handlers
  const handleTogglePlay = useCallback(() => {
    const next = !playbackRef.current.isPlaying;
    playbackRef.current.isPlaying = next;
    setIsPlaying(next);
    soundEngine.playJogTick(next ? 1.15 : 0.85);
  }, []);

  const seekToFrame = useCallback(
    (targetFrame: number, pausePlayback = true) => {
      const fps = incident.fps || 50;
      const totalFrames = Math.round(incident.durationSec * fps);
      const clamped = Math.max(0, Math.min(totalFrames, Math.round(targetFrame)));
      playbackRef.current.frame = clamped;
      playbackRef.current.timeSec = clamped / fps;
      if (pausePlayback && playbackRef.current.isPlaying) {
        playbackRef.current.isPlaying = false;
        setIsPlaying(false);
      }
      setCurrentFrame(clamped);
    },
    [incident]
  );

  const handleSeekFrame = useCallback(
    (frame: number) => {
      seekToFrame(frame, true);
      soundEngine.playJogTick(1.0);
      setTelemetry((prev) =>
        prev.usedFrameStep ? prev : { ...prev, usedFrameStep: true }
      );
    },
    [seekToFrame]
  );

  const handleStepFrame = useCallback(
    (delta: number) => {
      const fps = incident.fps || 50;
      const totalFrames = Math.round(incident.durationSec * fps);
      const next = Math.max(
        0,
        Math.min(totalFrames, playbackRef.current.frame + delta)
      );
      seekToFrame(next, true);
      soundEngine.playJogTick(delta > 0 ? 1.1 : 0.9);
      setTelemetry((prev) =>
        prev.usedFrameStep && prev.usedSlowMo
          ? prev
          : { ...prev, usedFrameStep: true, usedSlowMo: true }
      );
    },
    [incident, seekToFrame]
  );

  const handleSetSpeed = useCallback((nextSpeed: number) => {
    playbackRef.current.speed = nextSpeed;
    setSpeed(nextSpeed);
    if (!playbackRef.current.isPlaying) {
      playbackRef.current.isPlaying = true;
      setIsPlaying(true);
    }
    soundEngine.playRadioBeep();
    setTelemetry((prev) => ({
      ...prev,
      usedRealTime: prev.usedRealTime || nextSpeed >= 0.99,
      usedSlowMo: prev.usedSlowMo || nextSpeed < 0.99,
    }));
  }, []);

  const handleJumpToDefault = useCallback(() => {
    seekToFrame(incident.defaultFrame, true);
    soundEngine.playWhistle();
  }, [incident.defaultFrame, seekToFrame]);

  const handleJumpToKickFrame = useCallback(() => {
    if (calibration.kickFrame === null) return;
    seekToFrame(calibration.kickFrame, true);
    soundEngine.playLineCalibrate(false);
  }, [calibration.kickFrame, seekToFrame]);

  // Camera, Dual/Quad Slots, & Zoom handlers
  const handleSelectCamera = useCallback(
    (camId: CameraId) => {
      setActiveCameraId(camId);
      setViewMode('single');
      setZoomState({ zoom: 1.0, panX: 0, panY: 0 });
      soundEngine.playCameraCut();
      markCamerasVisited([camId]);
    },
    [markCamerasVisited]
  );

  const handleFocusPaneCamera = useCallback(
    (camId: CameraId) => {
      setActiveCameraId(camId);
      soundEngine.playCameraCut();
      markCamerasVisited([camId]);
    },
    [markCamerasVisited]
  );

  const handleToggleViewMode = useCallback(
    (mode: ViewMode) => {
      setViewMode(mode);
      if (mode !== 'single') {
        setActiveTool('inspect');
      }
      if (mode === 'dual') {
        markCamerasVisited(dualCameraIds);
      } else if (mode === 'quad') {
        markCamerasVisited(quadCameraIds);
      }
      soundEngine.playCameraCut();
    },
    [dualCameraIds, quadCameraIds, markCamerasVisited]
  );

  const handleSetDualSlot = useCallback(
    (slotIndex: 0 | 1, camId: CameraId) => {
      setDualCameraIds((prev) => {
        const next: [CameraId, CameraId] = [...prev] as [CameraId, CameraId];
        next[slotIndex] = camId;
        return next;
      });
      if (viewMode === 'dual') {
        markCamerasVisited([camId]);
      }
      soundEngine.playCameraCut();
    },
    [viewMode, markCamerasVisited]
  );

  const handleSetQuadSlot = useCallback(
    (slotIndex: 0 | 1 | 2 | 3, camId: CameraId) => {
      setQuadCameraIds((prev) => {
        const next: [CameraId, CameraId, CameraId, CameraId] = [...prev] as [
          CameraId,
          CameraId,
          CameraId,
          CameraId,
        ];
        next[slotIndex] = camId;
        return next;
      });
      if (viewMode === 'quad') {
        markCamerasVisited([camId]);
      }
      soundEngine.playCameraCut();
    },
    [viewMode, markCamerasVisited]
  );

  const handleZoomChange = useCallback((next: ViewportZoomState) => {
    setZoomState(next);
    if (next.zoom > 1.1) {
      setTelemetry((prev) => (prev.usedZoom ? prev : { ...prev, usedZoom: true }));
    }
  }, []);

  const handleResetZoom = useCallback(() => {
    setZoomState({ zoom: 1.0, panX: 0, panY: 0 });
  }, []);

  const handleStepZoom = useCallback((delta: number) => {
    setZoomState((prev) => {
      const zoom = Math.max(
        1.0,
        Math.min(6.0, Math.round((prev.zoom + delta) * 10) / 10)
      );
      if (zoom > 1.1) {
        setTelemetry((t) => (t.usedZoom ? t : { ...t, usedZoom: true }));
      }
      if (zoom <= 1.01) return { zoom: 1.0, panX: 0, panY: 0 };
      const maxPan = Math.min(0.45, 0.5 * (1 - 1 / zoom));
      return {
        zoom,
        panX: Math.max(-maxPan, Math.min(maxPan, prev.panX)),
        panY: Math.max(-maxPan, Math.min(maxPan, prev.panY)),
      };
    });
  }, []);

  // Calibration tool handlers
  const handleSelectTool = useCallback(
    (tool: ActiveVarTool) => {
      if (tool !== 'inspect' && viewMode !== 'single') {
        setViewMode('single');
      }
      setActiveTool(tool);
      soundEngine.playRadioBeep();
    },
    [viewMode]
  );

  const handleMarkKickFrame = useCallback(() => {
    if (!incident.toolsEnabled.offsideLines && !incident.toolsEnabled.saotSkeleton) return;
    if (playbackRef.current.isPlaying) {
      playbackRef.current.isPlaying = false;
      setIsPlaying(false);
    }
    const frameNow = playbackRef.current.frame;
    setCalibration((prev) => ({ ...prev, kickFrame: frameNow }));
    setTelemetry((prev) =>
      prev.usedLineOrOffsideTool ? prev : { ...prev, usedLineOrOffsideTool: true }
    );
    soundEngine.playLineCalibrate(false);
  }, [incident.toolsEnabled.offsideLines, incident.toolsEnabled.saotSkeleton]);

  const handleCalibratePoint = useCallback(
    (tool: ActiveVarTool, worldPos: [number, number, number], snappedLabel?: string) => {
      if (playbackRef.current.isPlaying) {
        playbackRef.current.isPlaying = false;
        setIsPlaying(false);
      }

      if (tool === 'offside_defender') {
        setCalibration((prev) => ({
          ...prev,
          kickFrame: prev.kickFrame ?? playbackRef.current.frame,
          defenderLineX: worldPos[0],
          defenderPoint: [...worldPos],
        }));
        setTelemetry((prev) => ({ ...prev, usedLineOrOffsideTool: true }));
        soundEngine.playLineCalibrate(false);
        setCalibration((latest) => {
          if (latest.attackerLineX === null) {
            setActiveTool('offside_attacker');
          } else {
            setActiveTool('inspect');
          }
          return latest;
        });
        return;
      }

      if (tool === 'offside_attacker') {
        setCalibration((prev) => ({
          ...prev,
          kickFrame: prev.kickFrame ?? playbackRef.current.frame,
          attackerLineX: worldPos[0],
          attackerPoint: [...worldPos],
        }));
        setTelemetry((prev) => ({ ...prev, usedLineOrOffsideTool: true }));
        soundEngine.playLineCalibrate(true);
        setActiveTool('inspect');
        return;
      }

      if (tool === 'pin_contact') {
        const frameNow = playbackRef.current.frame;
        setCalibration((prev) => ({
          ...prev,
          pinnedContacts: [
            ...prev.pinnedContacts.slice(-5),
            {
              frame: frameNow,
              pos: [...worldPos],
              label: snappedLabel ?? 'CONTACT',
            },
          ],
        }));
        soundEngine.playRadioBeep();
      }
    },
    []
  );

  const handleNudgeOffsideLine = useCallback(
    (target: 'defender' | 'attacker', deltaCm: number) => {
      const deltaM = deltaCm / 100;
      setCalibration((prev) => {
        if (target === 'defender' && prev.defenderLineX !== null) {
          const nextX = prev.defenderLineX + deltaM;
          return {
            ...prev,
            defenderLineX: nextX,
            defenderPoint: prev.defenderPoint
              ? [nextX, prev.defenderPoint[1], prev.defenderPoint[2]]
              : null,
          };
        }
        if (target === 'attacker' && prev.attackerLineX !== null) {
          const nextX = prev.attackerLineX + deltaM;
          return {
            ...prev,
            attackerLineX: nextX,
            attackerPoint: prev.attackerPoint
              ? [nextX, prev.attackerPoint[1], prev.attackerPoint[2]]
              : null,
          };
        }
        return prev;
      });
      soundEngine.playJogTick(deltaCm > 0 ? 1.25 : 0.9);
    },
    []
  );

  const handleToggleSaot = useCallback(() => {
    setCalibration((prev) => ({ ...prev, saotEnabled: !prev.saotEnabled }));
    setTelemetry((prev) => ({ ...prev, usedLineOrOffsideTool: true }));
    soundEngine.playLineCalibrate(true);
  }, []);

  const handleToggleLineLaser = useCallback(() => {
    setCalibration((prev) => ({ ...prev, lineLaserEnabled: !prev.lineLaserEnabled }));
    setTelemetry((prev) => ({ ...prev, usedLineOrOffsideTool: true }));
    soundEngine.playRadioBeep();
  }, []);

  const handleClearCalibration = useCallback(() => {
    setCalibration(createInitialCalibration(incident));
    setActiveTool('inspect');
    soundEngine.playJogTick(0.7);
  }, [incident]);

  // Decision Submission -> Live 3D Stadium Verdict Preview (2.2s) -> Report Modal
  const handleSubmitDecision = useCallback(
    (ruling: RulingOption) => {
      clearVerdictRevealTimer();
      if (playbackRef.current.isPlaying) {
        playbackRef.current.isPlaying = false;
        setIsPlaying(false);
      }

      const finalTelemetry: InspectionTelemetry = {
        ...telemetry,
        elapsedDecisionSec: elapsedSec,
      };
      const evaluated = evaluateVarDecision(incident, ruling, finalTelemetry, calibration);
      const nextStadiumState = buildStadiumVerdictState(incident, ruling, evaluated);

      setVerdict(evaluated);
      setStadiumVerdict(nextStadiumState);
      setVerdictModalOpen(false);

      soundEngine.playPaChime();
      soundEngine.playVerdictReveal(evaluated.isDecisionCorrect);

      verdictRevealTimerRef.current = window.setTimeout(() => {
        setVerdictModalOpen(true);
        verdictRevealTimerRef.current = null;
      }, 2200);

      setCareer((prev) => {
        const nextStreak = evaluated.isDecisionCorrect ? prev.streak + 1 : 0;
        const baseMatchday = prev.matchday ?? createEmptyMatchday(1);
        const alreadyInMd =
          !incident.isProcedural &&
          baseMatchday.entries.some((e) => e.incidentId === incident.id);
        let nextMatchday = baseMatchday;

        if (
          !alreadyInMd &&
          baseMatchday.entries.length < baseMatchday.targetMatches
        ) {
          const nextEntries = [
            ...baseMatchday.entries,
            {
              incidentId: incident.id,
              title: incident.title,
              category: incident.category,
              isProcedural: incident.isProcedural,
              verdict: evaluated,
              checkSec: evaluated.checkSec ?? elapsedSec,
              fanTrustScore: evaluated.fanTrustScore ?? 65,
            },
          ];
          nextMatchday = {
            ...baseMatchday,
            entries: nextEntries,
            completedAtIso:
              nextEntries.length >= baseMatchday.targetMatches
                ? new Date().toISOString()
                : null,
          };
        }

        if (incident.isProcedural) {
          return {
            ...prev,
            streak: nextStreak,
            bestStreak: Math.max(prev.bestStreak, nextStreak),
            blitzCompleted: (prev.blitzCompleted ?? 0) + 1,
            blitzCorrect:
              (prev.blitzCorrect ?? 0) + (evaluated.isDecisionCorrect ? 1 : 0),
            matchday: nextMatchday,
          };
        }

        const completed = prev.completedIds.includes(incident.id)
          ? prev.completedIds
          : [...prev.completedIds, incident.id];

        return {
          ...prev,
          completedIds: completed,
          resultsById: {
            ...prev.resultsById,
            [incident.id]: evaluated,
          },
          streak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          matchday: nextMatchday,
        };
      });
    },
    [incident, telemetry, elapsedSec, calibration, clearVerdictRevealTimer]
  );

  const handleSkipVerdictPreview = useCallback(() => {
    clearVerdictRevealTimer();
    setVerdictModalOpen(true);
  }, [clearVerdictRevealTimer]);

  const handleReplayStadiumReaction = useCallback(() => {
    if (!verdict) return;
    clearVerdictRevealTimer();
    setVerdictModalOpen(false);
    setStadiumVerdict((prev) =>
      prev
        ? { ...prev, triggeredAtMs: performance.now() }
        : buildStadiumVerdictState(incident, verdict.selectedRuling, verdict)
    );
    soundEngine.playPaChime();
    soundEngine.playVerdictReveal(verdict.isDecisionCorrect);
    verdictRevealTimerRef.current = window.setTimeout(() => {
      setVerdictModalOpen(true);
      verdictRevealTimerRef.current = null;
    }, 2400);
  }, [verdict, incident, clearVerdictRevealTimer]);

  const handleNextIncident = useCallback(() => {
    if (incident.isProcedural) {
      handleStartBlitz(lastBlitzFilter);
      return;
    }
    const idx = INCIDENTS.findIndex((i) => i.id === incident.id);
    const next = INCIDENTS[(idx + 1) % INCIDENTS.length];
    setActiveProceduralIncident(null);
    setCurrentIncidentId(next.id);
    resetForIncident(next);
    soundEngine.playCameraCut();
  }, [incident.id, incident.isProcedural, handleStartBlitz, lastBlitzFilter, resetForIncident]);

  const handleReplayIncident = useCallback(() => {
    resetForIncident(incident);
    soundEngine.playWhistle();
  }, [incident, resetForIncident]);

  const handleStartNewMatchday = useCallback(() => {
    setCareer((prev) => {
      const nextNum = (prev.matchday?.matchdayNumber ?? 1) + 1;
      return {
        ...prev,
        matchday: createEmptyMatchday(nextNum),
      };
    });
    setShowMatchdaySummary(false);
    handleSelectIncident(INCIDENTS[0].id);
  }, [handleSelectIncident]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  }, [muted]);

  const handleToggleRadar = useCallback(() => {
    setShowRadar((prev) => !prev);
    soundEngine.playRadioBeep();
  }, []);

  const handleToggleBroadcastOverlay = useCallback(() => {
    setBroadcastOverlay((prev) => ({ ...prev, enabled: !prev.enabled }));
    soundEngine.playRadioBeep();
  }, []);

  const handleToggleFocusPeaking = useCallback(() => {
    setBroadcastOverlay((prev) => ({ ...prev, focusPeaking: !prev.focusPeaking }));
    soundEngine.playRadioBeep();
  }, []);

  const handleToggleCinemaMode = useCallback(() => {
    setCinemaMode((prev) => !prev);
    soundEngine.playCameraCut();
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (showTour) {
          markTourDone();
          setShowTour(false);
        } else if (showProtocolGuide) {
          setShowProtocolGuide(false);
        } else if (showMatchdaySummary) {
          setShowMatchdaySummary(false);
        } else if (showCaseSelector) {
          setShowCaseSelector(false);
        } else if (cinemaMode) {
          setCinemaMode(false);
        } else if (activeTool !== 'inspect') {
          setActiveTool('inspect');
        }
        return;
      }

      if (verdict || stadiumVerdict || anyModalOpen) return;

      const lower = e.key.toLowerCase();
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? -5 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? 5 : 1);
      } else if (lower === 'd') {
        e.preventDefault();
        handleToggleViewMode(viewMode === 'dual' ? 'single' : 'dual');
      } else if (lower === 'q') {
        e.preventDefault();
        handleToggleViewMode(viewMode === 'quad' ? 'single' : 'quad');
      } else if (lower === 'm') {
        e.preventDefault();
        handleToggleRadar();
      } else if (lower === 'f') {
        e.preventDefault();
        handleToggleCinemaMode();
      } else if (lower === 'k') {
        e.preventDefault();
        handleMarkKickFrame();
      } else if (e.key === '1') {
        handleSelectTool('inspect');
      } else if (e.key === '2' && incident.toolsEnabled.offsideLines) {
        handleSelectTool('offside_defender');
      } else if (e.key === '3' && incident.toolsEnabled.offsideLines) {
        handleSelectTool('offside_attacker');
      } else if (e.key === '4' && incident.toolsEnabled.contactMarker) {
        handleSelectTool('pin_contact');
      } else if (e.key === '+' || e.key === '=') {
        handleStepZoom(0.5);
      } else if (e.key === '-' || e.key === '_') {
        handleStepZoom(-0.5);
      } else if (e.key === '0') {
        handleResetZoom();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    verdict,
    stadiumVerdict,
    anyModalOpen,
    showTour,
    showProtocolGuide,
    showMatchdaySummary,
    showCaseSelector,
    cinemaMode,
    activeTool,
    viewMode,
    incident.toolsEnabled.offsideLines,
    incident.toolsEnabled.contactMarker,
    handleTogglePlay,
    handleStepFrame,
    handleToggleViewMode,
    handleToggleRadar,
    handleToggleCinemaMode,
    handleMarkKickFrame,
    handleSelectTool,
    handleStepZoom,
    handleResetZoom,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#06080d] text-slate-100">
      {/* Top VOR Header Bar (hidden in Cinema Mode for maximum monitor area) */}
      {!cinemaMode && (
        <HeaderBar
          incident={incident}
          totalCuratedCount={INCIDENTS.length}
          career={career}
          elapsedSec={elapsedSec}
          muted={muted}
          cinemaMode={cinemaMode}
          onToggleMute={handleToggleMute}
          onToggleCinemaMode={handleToggleCinemaMode}
          onOpenCaseSelector={() => setShowCaseSelector(true)}
          onOpenProtocolGuide={() => setShowProtocolGuide(true)}
          onStartBlitz={handleStartBlitz}
          onOpenMatchdaySummary={() => setShowMatchdaySummary(true)}
        />
      )}

      {/* Main VOR Workstation Grid */}
      <main
        className={`flex-1 min-h-0 grid gap-2 p-2 vor-grid-bg ${
          cinemaMode
            ? 'grid-cols-1 overflow-hidden'
            : 'grid-cols-1 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_395px] overflow-y-auto lg:overflow-hidden'
        }`}
      >
        {/* Left Column: 3D Broadcast Monitor + Camera Deck + EVS Playback */}
        <div
          className={`flex flex-col gap-2 ${
            cinemaMode ? 'min-h-0' : 'min-h-[540px] lg:min-h-0'
          }`}
        >
          <div className="relative flex-1 min-h-[280px] rounded-sm border border-[#1f2b3e] overflow-hidden bg-[#050811] shadow-[0_0_40px_rgba(0,0,0,0.75)]">
            <VarViewportCanvas
              incident={incident}
              playbackRef={playbackRef}
              currentFrame={currentFrame}
              viewMode={viewMode}
              activeCameraId={activeCameraId}
              dualCameraIds={dualCameraIds}
              quadCameraIds={quadCameraIds}
              onSelectCamera={handleSelectCamera}
              onFocusPaneCamera={handleFocusPaneCamera}
              onSelectViewMode={handleToggleViewMode}
              activeTool={activeTool}
              calibration={calibration}
              zoomState={zoomState}
              onZoomChange={handleZoomChange}
              onCalibratePoint={handleCalibratePoint}
              onHoverPoint={setHoverInfo}
              onCanvasReady={setViewportCanvas}
              broadcastOverlay={broadcastOverlay}
              stadiumVerdict={stadiumVerdict}
              timelineEvents={timelineEvents}
            />

            <BroadcastHud
              incident={incident}
              currentFrame={currentFrame}
              isPlaying={isPlaying}
              speed={speed}
              viewMode={viewMode}
              activeCameraId={activeCameraId}
              dualCameraIds={dualCameraIds}
              quadCameraIds={quadCameraIds}
              activeTool={activeTool}
              zoomState={zoomState}
              calibration={calibration}
              hoverInfo={hoverInfo}
              viewportCanvas={viewportCanvas}
              broadcastOverlay={broadcastOverlay}
              stadiumVerdict={stadiumVerdict}
              cinemaMode={cinemaMode}
              showRadar={showRadar}
              playbackRef={playbackRef}
              onSelectCamera={handleSelectCamera}
              onFocusPaneCamera={handleFocusPaneCamera}
              onSelectViewMode={handleToggleViewMode}
              onSetDualSlot={handleSetDualSlot}
              onSetQuadSlot={handleSetQuadSlot}
              onToggleBroadcastOverlay={handleToggleBroadcastOverlay}
              onToggleFocusPeaking={handleToggleFocusPeaking}
              onToggleRadar={handleToggleRadar}
              onToggleCinemaMode={handleToggleCinemaMode}
              onSkipVerdictPreview={
                verdict ? handleSkipVerdictPreview : undefined
              }
            />
          </div>

          <CameraDeck
            incident={incident}
            activeCameraId={activeCameraId}
            viewMode={viewMode}
            dualCameraIds={dualCameraIds}
            quadCameraIds={quadCameraIds}
            camerasVisited={telemetry.camerasVisited}
            zoomState={zoomState}
            showRadar={showRadar}
            broadcastOverlay={broadcastOverlay}
            cinemaMode={cinemaMode}
            onSelectCamera={handleSelectCamera}
            onToggleViewMode={handleToggleViewMode}
            onSetDualSlot={handleSetDualSlot}
            onSetQuadSlot={handleSetQuadSlot}
            onToggleRadar={handleToggleRadar}
            onToggleBroadcastOverlay={handleToggleBroadcastOverlay}
            onToggleFocusPeaking={handleToggleFocusPeaking}
            onToggleCinemaMode={handleToggleCinemaMode}
            onResetZoom={handleResetZoom}
            onStepZoom={handleStepZoom}
          />

          <PlaybackConsole
            incident={incident}
            currentFrame={currentFrame}
            isPlaying={isPlaying}
            speed={speed}
            kickFrame={calibration.kickFrame}
            timelineEvents={timelineEvents}
            onTogglePlay={handleTogglePlay}
            onSeekFrame={handleSeekFrame}
            onStepFrame={handleStepFrame}
            onSetSpeed={handleSetSpeed}
            onJumpToDefault={handleJumpToDefault}
            onJumpToKickFrame={handleJumpToKickFrame}
          />
        </div>

        {/* Right Column: Calibration Tools + Official Decision Terminal */}
        {!cinemaMode && (
          <aside className="flex flex-col min-h-0 gap-2 overflow-y-auto pr-0.5">
            <CalibrationToolsPanel
              incident={incident}
              currentFrame={currentFrame}
              activeTool={activeTool}
              calibration={calibration}
              onSelectTool={handleSelectTool}
              onMarkKickFrame={handleMarkKickFrame}
              onNudgeOffsideLine={handleNudgeOffsideLine}
              onToggleSaot={handleToggleSaot}
              onToggleLineLaser={handleToggleLineLaser}
              onClearCalibration={handleClearCalibration}
            />

            <div className="flex-1 min-h-[280px]">
              <DecisionConsole
                incident={incident}
                selectedRulingId={selectedRulingId}
                telemetry={telemetry}
                onSelectRuling={setSelectedRulingId}
                onSubmitDecision={handleSubmitDecision}
              />
            </div>
          </aside>
        )}
      </main>

      {/* Post-Decision Verdict & Fan Reaction Modal */}
      {verdict && verdictModalOpen && (
        <VerdictReportModal
          incident={incident}
          verdict={verdict}
          calibration={calibration}
          career={career}
          onNextIncident={handleNextIncident}
          onNextBlitz={incident.isProcedural ? handleNextBlitz : undefined}
          onReplayIncident={handleReplayIncident}
          onReplayStadiumReaction={handleReplayStadiumReaction}
          onOpenCaseSelector={() => {
            setVerdict(null);
            setVerdictModalOpen(false);
            setStadiumVerdict(null);
            setShowCaseSelector(true);
          }}
          onOpenMatchdaySummary={() => {
            setVerdictModalOpen(false);
            setShowMatchdaySummary(true);
          }}
        />
      )}

      {/* Incident Case Selector Modal */}
      {showCaseSelector && (
        <CaseSelectorModal
          incidents={INCIDENTS}
          currentIncidentId={incident.id}
          career={career}
          onSelectIncident={handleSelectIncident}
          onStartBlitz={handleStartBlitz}
          onOpenMatchdaySummary={() => {
            setShowCaseSelector(false);
            setShowMatchdaySummary(true);
          }}
          onClose={() => setShowCaseSelector(false)}
        />
      )}

      {/* 5-Match Matchday Weekend Summary Modal */}
      {showMatchdaySummary && (
        <MatchdaySummaryModal
          career={career}
          onStartNewMatchday={handleStartNewMatchday}
          onStartBlitz={handleStartBlitz}
          onClose={() => setShowMatchdaySummary(false)}
        />
      )}

      {/* 3-Step First-Run Guided Tour */}
      <FirstRunTour
        isOpen={showTour}
        step={tourStep}
        onNext={() => setTourStep((s) => Math.min(2, s + 1))}
        onPrev={() => setTourStep((s) => Math.max(0, s - 1))}
        onSkip={() => {
          markTourDone();
          setShowTour(false);
        }}
        onFinish={() => {
          markTourDone();
          setShowTour(false);
        }}
      />

      {/* IFAB VAR Protocol & Operator Guide Modal */}
      {showProtocolGuide && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0d121c] border border-[#1f2b3e] rounded-sm shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-4 py-3 bg-[#141c2b] border-b border-[#1f2b3e]">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#00e5ff]" />
                <h2 className="font-display text-lg font-bold tracking-wider uppercase text-white">
                  IFAB VAR PROTOCOL & VOR OPERATOR BRIEFING
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowProtocolGuide(false)}
                className="p-1 text-slate-400 hover:text-white rounded-sm hover:bg-[#1f2b3e]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 text-xs text-slate-300 leading-relaxed">
              <div className="p-3 bg-[#06080d] border border-[#1f2b3e] rounded-sm space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#ffb300] uppercase">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>1. Factual Overturn vs. Recommend OFR & APP Checks</span>
                </div>
                <p>
                  <strong className="text-cyan-300">FACTUAL OVERTURN:</strong> Used for objective
                  spatial/geometry facts — <em>Offside position, Inside vs Outside the 18-yard box,
                  and Ball In/Out of Play</em>. The referee accepts the VAR ruling directly without
                  walking to the pitch-side monitor.
                </p>
                <p>
                  <strong className="text-amber-300">RECOMMEND OFR (On-Field Review):</strong> Used
                  for subjective calls — <em>Penalties, Handball silhouette/intent, Red Card force,
                  and Offside line-of-vision interference</em>.
                </p>
                <p>
                  <strong className="text-violet-300">MULTI-PHASE APP CHECKS:</strong> On 2-stage
                  clips, scrub back to the origin of the Attacking Possession Phase (Phase 1) before
                  clearing the goal or offside line (Phase 2).
                </p>
              </div>

              <div className="p-3 bg-[#06080d] border border-[#1f2b3e] rounded-sm space-y-1.5">
                <div className="font-mono text-[11px] font-bold text-[#00e5ff] uppercase">
                  2. Speed & Angle Discipline (Gold Standard)
                </div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    <strong>Always check 1.0x REAL-TIME</strong> when judging tackle force /
                    serious foul play — slow-motion exaggerates glancing contact.
                  </li>
                  <li>
                    <strong>Use 0.1x / Frame-Step & Timeline Pins</strong> to pinpoint the exact
                    first touch of a pass (<strong>Kick Point [K]</strong>) or whether studs hit calf before ball.
                  </li>
                  <li>
                    <strong>Inspect multiple angles:</strong> Broadcast wide cameras suffer from
                    parallax and body occlusion — use <strong>Dual 2-Up [D]</strong>,{' '}
                    <strong>Quad 4-Up [Q]</strong>, and <strong>2D Radar [M]</strong>.
                  </li>
                </ul>
              </div>

              <div className="p-3 bg-[#06080d] border border-[#1f2b3e] rounded-sm space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-emerald-400 uppercase">
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>3. VOR Console Shortcuts</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                  <div><span className="text-cyan-300">[Space]</span> Play / Pause</div>
                  <div><span className="text-cyan-300">[← / →]</span> Step ±1 Frame (Shift ±5)</div>
                  <div><span className="text-cyan-300">[D]</span> Dual 2-Up Sync Compare</div>
                  <div><span className="text-cyan-300">[Q]</span> Quad 4-Up Matrix View</div>
                  <div><span className="text-cyan-300">[M]</span> Toggle 2D Tactical Radar</div>
                  <div><span className="text-cyan-300">[F]</span> Cinema Focus Monitor Mode</div>
                  <div><span className="text-cyan-300">[K]</span> Mark Pass Kick Frame</div>
                  <div><span className="text-cyan-300">[1 / 2 / 3 / 4]</span> Inspect / Blue / Red / Pin</div>
                  <div><span className="text-cyan-300">[Wheel / +/-]</span> Optical Telephoto Zoom</div>
                  <div><span className="text-cyan-300">[0 / Esc]</span> Reset Zoom / Clear Tool</div>
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-[#141c2b] border-t border-[#1f2b3e] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowProtocolGuide(false);
                  setTourStep(0);
                  setShowTour(true);
                }}
                className="px-3 py-1.5 bg-[#06080d] hover:bg-[#1b263b] border border-[#1f2b3e] hover:border-cyan-500/50 text-cyan-300 font-mono text-xs font-bold rounded-sm flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>REPLAY 3-STEP TOUR</span>
              </button>

              <button
                type="button"
                onClick={() => setShowProtocolGuide(false)}
                className="px-4 py-1.5 bg-[#00e5ff] hover:bg-cyan-300 text-slate-950 font-mono text-xs font-bold rounded-sm transition-colors"
              >
                RETURN TO VOR CONSOLE
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
