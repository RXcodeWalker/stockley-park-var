import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BookOpen, Keyboard, ShieldAlert, Sparkles, X } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { BroadcastHud } from './components/BroadcastHud';
import { CalibrationToolsPanel } from './components/CalibrationToolsPanel';
import { CameraDeck } from './components/CameraDeck';
import { DecisionConsole } from './components/DecisionConsole';
import { FirstRunTour } from './components/FirstRunTour';
import { HeaderBar } from './components/HeaderBar';
import { PlaybackConsole } from './components/PlaybackConsole';

const AcademyModal = lazy(() =>
  import('./components/AcademyModal').then((m) => ({ default: m.AcademyModal }))
);
const CaseSelectorModal = lazy(() =>
  import('./components/CaseSelectorModal').then((m) => ({
    default: m.CaseSelectorModal,
  }))
);
const MatchdaySummaryModal = lazy(() =>
  import('./components/MatchdaySummaryModal').then((m) => ({
    default: m.MatchdaySummaryModal,
  }))
);
const VerdictReportModal = lazy(() =>
  import('./components/VerdictReportModal').then((m) => ({
    default: m.VerdictReportModal,
  }))
);
import { ACADEMY_DRILLS, getIncidentForAcademyDrill } from './data/academyDrills';
import { INCIDENTS, getIncidentById } from './data/incidents';
import {
  LIVE_WATCH_SEQUENCES,
  evaluateLiveWatchTiming,
} from './data/liveWatchSequences';
import { generateProceduralIncident } from './engine/incidentGenerator';
import { deriveTimelineEvents } from './engine/timelineEvents';
import { createEmptyMatchday, evaluateVarDecision } from './engine/verdictEvaluator';
import { VarViewportCanvas } from './three/VarViewportCanvas';
import {
  AcademySessionState,
  BlitzCategoryFilter,
  BroadcastOverlaySettings,
  GamePlayMode,
  GuidedStepStatus,
  HoverCalibrationReadout,
  LiveWatchSessionState,
  OperatorMode,
  PlaybackRefState,
  ViewMode,
  ViewportZoomState,
} from './types/ui';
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
  JumbotronStatus,
  RulingOption,
  StadiumVerdictState,
  VarIncident,
} from './types/var';

const CAREER_STORAGE_KEY = 'stockley_park_var_career_v1';
const TOUR_STORAGE_KEY = 'stockley_park_var_tour_done_v1';
const OPERATOR_MODE_STORAGE_KEY = 'stockley_park_var_operator_mode_v1';

const INITIAL_CAREER: CareerStats = {
  completedIds: [],
  resultsById: {},
  streak: 0,
  bestStreak: 0,
  blitzCompleted: 0,
  blitzCorrect: 0,
  matchday: createEmptyMatchday(1),
  academyResults: {},
  liveWatchCompleted: 0,
  liveWatchBestScore: 0,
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
      academyResults:
        parsed.academyResults && typeof parsed.academyResults === 'object'
          ? parsed.academyResults
          : {},
      liveWatchCompleted:
        typeof parsed.liveWatchCompleted === 'number' ? parsed.liveWatchCompleted : 0,
      liveWatchBestScore:
        typeof parsed.liveWatchBestScore === 'number' ? parsed.liveWatchBestScore : 0,
    };
  } catch {
    return INITIAL_CAREER;
  }
}

function loadOperatorMode(): OperatorMode {
  try {
    return localStorage.getItem(OPERATOR_MODE_STORAGE_KEY) === 'pro' ? 'pro' : 'standard';
  } catch {
    return 'standard';
  }
}

function saveOperatorMode(mode: OperatorMode): void {
  try {
    localStorage.setItem(OPERATOR_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

function buildAcademyDrillResult(
  drill: AcademyDrillDefinition,
  roundScores: number[],
  roundsPassed: number,
  remainingSec: number
): AcademyDrillResult {
  const sum = roundScores.reduce((acc, s) => acc + s, 0);
  const baseAvg = sum / Math.max(1, drill.roundCount);
  const completedAll = roundScores.length >= drill.roundCount;
  const timeBonus = completedAll && remainingSec > 0 ? Math.min(4, Math.floor(remainingSec / 12)) : 0;
  const bestScore = Math.max(0, Math.min(100, Math.round(baseAvg + timeBonus)));

  let medal: AcademyDrillResult['medal'] = 'NONE';
  if (bestScore >= 85 && roundsPassed === drill.roundCount) {
    medal = 'GOLD';
  } else if (bestScore >= 70 && roundsPassed >= Math.min(2, drill.roundCount)) {
    medal = 'SILVER';
  } else if (roundsPassed >= 1 || bestScore >= 50) {
    medal = 'BRONZE';
  }

  return {
    drillId: drill.id,
    bestScore,
    roundsPassed,
    totalRounds: drill.roundCount,
    medal,
    completedAtIso: new Date().toISOString(),
  };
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
    gltReplayActive: false,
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
  const [activeCustomIncident, setActiveCustomIncident] =
    useState<VarIncident | null>(null);
  const [lastBlitzFilter, setLastBlitzFilter] = useState<BlitzCategoryFilter>('mixed');
  const lastCuratedIdRef = useRef<string>(INCIDENTS[0].id);

  const [playMode, setPlayMode] = useState<GamePlayMode>('review');
  const [liveWatchSequenceIndex, setLiveWatchSequenceIndex] = useState<number>(0);
  const [liveWatchSession, setLiveWatchSession] =
    useState<LiveWatchSessionState | null>(null);
  const [academySession, setAcademySession] =
    useState<AcademySessionState | null>(null);
  const [showAcademyModal, setShowAcademyModal] = useState<boolean>(false);
  const academySessionNonceRef = useRef<number>(1);
  const academyAdvanceTimerRef = useRef<number | null>(null);

  const incident = useMemo(() => {
    if (
      activeCustomIncident &&
      activeCustomIncident.id === currentIncidentId
    ) {
      return activeCustomIncident;
    }
    return getIncidentById(currentIncidentId);
  }, [activeCustomIncident, currentIncidentId]);

  const timelineEvents = useMemo(() => deriveTimelineEvents(incident), [incident]);

  const [career, setCareer] = useState<CareerStats>(() => loadCareerStats());
  const [operatorMode, setOperatorMode] = useState<OperatorMode>(() => loadOperatorMode());
  const [verdict, setVerdict] = useState<EvaluatedVerdict | null>(null);
  const [verdictModalOpen, setVerdictModalOpen] = useState<boolean>(false);
  const [stadiumVerdict, setStadiumVerdict] = useState<StadiumVerdictState | null>(null);
  const [proofMode, setProofMode] = useState<boolean>(false);
  const verdictRevealTimerRef = useRef<number | null>(null);

  const [showCaseSelector, setShowCaseSelector] = useState(false);
  const [showProtocolGuide, setShowProtocolGuide] = useState(false);
  const [showMatchdaySummary, setShowMatchdaySummary] = useState(false);
  const [showTour, setShowTour] = useState<boolean>(() => shouldShowFirstRunTour());
  const [tourStep, setTourStep] = useState<number>(0);

  const [muted, setMuted] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [freeOrbit, setFreeOrbit] = useState(false);
  const [commsDismissed, setCommsDismissed] = useState(false);
  const [showRadar, setShowRadar] = useState<boolean>(() => loadOperatorMode() === 'pro');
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

  const clearAcademyAdvanceTimer = useCallback(() => {
    if (academyAdvanceTimerRef.current !== null) {
      window.clearTimeout(academyAdvanceTimerRef.current);
      academyAdvanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearVerdictRevealTimer();
      clearAcademyAdvanceTimer();
    };
  }, [clearVerdictRevealTimer, clearAcademyAdvanceTimer]);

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
      clearAcademyAdvanceTimer();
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
      setFreeOrbit(false);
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
      setProofMode(false);
    },
    [clearVerdictRevealTimer, clearAcademyAdvanceTimer]
  );

  const handleSelectIncident = useCallback(
    (incidentId: string) => {
      const next = getIncidentById(incidentId);
      lastCuratedIdRef.current = next.id;
      setPlayMode('review');
      setLiveWatchSession(null);
      setAcademySession(null);
      setActiveCustomIncident(null);
      setCurrentIncidentId(next.id);
      resetForIncident(next);
      setShowCaseSelector(false);
      setShowMatchdaySummary(false);
      setShowAcademyModal(false);
      soundEngine.playCameraCut();
    },
    [resetForIncident]
  );

  const handleStartBlitz = useCallback(
    (category: BlitzCategoryFilter = 'mixed') => {
      const next = generateProceduralIncident(category);
      setLastBlitzFilter(category);
      setPlayMode('review');
      setLiveWatchSession(null);
      setAcademySession(null);
      setActiveCustomIncident(next);
      setCurrentIncidentId(next.id);
      resetForIncident(next);
      setShowCaseSelector(false);
      setShowMatchdaySummary(false);
      setShowAcademyModal(false);
      soundEngine.playCameraCut();
    },
    [resetForIncident]
  );

  const handleNextBlitz = useCallback(() => {
    handleStartBlitz(lastBlitzFilter);
  }, [handleStartBlitz, lastBlitzFilter]);

  const handleStartLiveWatch = useCallback(
    (sequenceId?: string) => {
      const foundIdx = sequenceId
        ? LIVE_WATCH_SEQUENCES.findIndex((s) => s.id === sequenceId)
        : liveWatchSequenceIndex;
      const idx = foundIdx >= 0 ? foundIdx : 0;
      const next = LIVE_WATCH_SEQUENCES[idx];
      setLiveWatchSequenceIndex(idx);
      setPlayMode('live_watch');
      setAcademySession(null);
      setActiveCustomIncident(next);
      setCurrentIncidentId(next.id);
      resetForIncident(next);
      setLiveWatchSession({
        active: true,
        phase: 'watching',
        stopTimeSec: null,
        stopFrame: null,
        timingResult: null,
      });
      setShowCaseSelector(false);
      setShowMatchdaySummary(false);
      setShowAcademyModal(false);
      soundEngine.playWhistle();
      soundEngine.playCrowdChantSwell(6);
    },
    [liveWatchSequenceIndex, resetForIncident]
  );

  const handleStopPlayLiveWatch = useCallback(() => {
    if (
      playMode !== 'live_watch' ||
      !liveWatchSession?.active ||
      liveWatchSession.phase !== 'watching'
    ) {
      return;
    }
    const stopTimeSec = Math.round(playbackRef.current.timeSec * 100) / 100;
    const stopFrame = playbackRef.current.frame;
    playbackRef.current.isPlaying = false;
    setIsPlaying(false);
    setLiveWatchSession((prev) =>
      prev
        ? {
            ...prev,
            phase: 'stopped_checking',
            stopTimeSec,
            stopFrame,
          }
        : prev
    );
    soundEngine.playWhistle();
    soundEngine.playRadioSquelch(true);
  }, [playMode, liveWatchSession]);

  const handleNextLiveWatch = useCallback(() => {
    const nextIdx = (liveWatchSequenceIndex + 1) % LIVE_WATCH_SEQUENCES.length;
    setLiveWatchSequenceIndex(nextIdx);
    handleStartLiveWatch(LIVE_WATCH_SEQUENCES[nextIdx].id);
  }, [liveWatchSequenceIndex, handleStartLiveWatch]);

  const handleStartAcademyDrill = useCallback(
    (drillId: AcademyDrillId) => {
      const drill =
        ACADEMY_DRILLS.find((d) => d.id === drillId) ?? ACADEMY_DRILLS[0];
      academySessionNonceRef.current += 1;
      const firstIncident = getIncidentForAcademyDrill(
        drill.id,
        0,
        academySessionNonceRef.current
      );
      setPlayMode('academy');
      setLiveWatchSession(null);
      setActiveCustomIncident(firstIncident);
      setCurrentIncidentId(firstIncident.id);
      resetForIncident(firstIncident);
      setAcademySession({
        active: true,
        drill,
        roundIndex: 0,
        totalRounds: drill.roundCount,
        remainingSec: drill.durationSec,
        roundScores: [],
        roundsPassed: 0,
        lastRoundFeedback: null,
        finishedResult: null,
      });
      setShowAcademyModal(false);
      setShowCaseSelector(false);
      setShowMatchdaySummary(false);
      soundEngine.playCameraCut();
      soundEngine.playRadioSquelch(true);
    },
    [resetForIncident]
  );

  const handleExitSpecialMode = useCallback(() => {
    handleSelectIncident(lastCuratedIdRef.current || INCIDENTS[0].id);
  }, [handleSelectIncident]);

  const anyModalOpen =
    verdictModalOpen ||
    showCaseSelector ||
    showProtocolGuide ||
    showMatchdaySummary ||
    showAcademyModal ||
    showTour;

  const liveWatchWatching = Boolean(
    playMode === 'live_watch' &&
      liveWatchSession?.active &&
      liveWatchSession.phase === 'watching'
  );

  // Dynamic stadium anticipation tension during active check
  useEffect(() => {
    const active = !verdict && !stadiumVerdict && !anyModalOpen;
    soundEngine.setCheckTension(active, elapsedSec);
  }, [verdict, stadiumVerdict, anyModalOpen, elapsedSec]);

  // Handle Live Watch reaching the end of the sequence without Stop Play
  const handleLiveWatchClipEnded = useCallback(() => {
    setIsPlaying(false);
    setLiveWatchSession((prev) =>
      prev && prev.phase === 'watching'
        ? {
            ...prev,
            phase: 'stopped_checking',
            stopTimeSec: null,
            stopFrame: null,
          }
        : prev
    );
    soundEngine.playWhistle();
    soundEngine.playRadioSquelch(false);
  }, []);

  const handleLiveWatchClipEndedRef = useRef(handleLiveWatchClipEnded);
  handleLiveWatchClipEndedRef.current = handleLiveWatchClipEnded;

  // Master 60fps playback clock + synced match audio events
  useEffect(() => {
    let rafId = 0;
    let prevTs = performance.now();
    let lastUiFrameSyncTs = 0;
    let realTimePlayAccum = 0;
    let slowMoPlayAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - prevTs) / 1000));
      prevTs = now;

      const pb = playbackRef.current;
      if (pb.isPlaying && !verdict && !stadiumVerdict && !anyModalOpen) {
        let nextTime = pb.timeSec + dt * pb.speed;
        const wrapped = nextTime >= incident.durationSec;

        if (liveWatchWatching && wrapped) {
          const fps = incident.fps || 50;
          const totalFrames = Math.round(incident.durationSec * fps);
          const finalFrame = Math.max(0, totalFrames - 1);
          pb.timeSec = incident.durationSec;
          pb.isPlaying = false;
          pb.frame = finalFrame;
          setCurrentFrame(finalFrame);
          handleLiveWatchClipEndedRef.current();
          rafId = requestAnimationFrame(tick);
          return;
        }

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
          // Sync discrete UI scrubber/SMPTE at ~20Hz during continuous play while 3D & audio stay 60fps/50Hz
          if (wrapped || nextFrame === 0 || now - lastUiFrameSyncTs >= 48) {
            lastUiFrameSyncTs = now;
            setCurrentFrame(nextFrame);
          }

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
        if (!liveWatchWatching) {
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
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [incident, timelineEvents, verdict, stadiumVerdict, anyModalOpen, liveWatchWatching]);

  // Matchday Check Timer (1Hz)
  useEffect(() => {
    if (verdict || stadiumVerdict || anyModalOpen) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verdict, stadiumVerdict, anyModalOpen]);

  // Academy 60-Second Timed Drill Countdown (1Hz)
  const isAcademyTicking = Boolean(
    playMode === 'academy' &&
      academySession?.active &&
      !academySession.finishedResult &&
      !verdict &&
      !stadiumVerdict &&
      !anyModalOpen
  );

  useEffect(() => {
    if (!isAcademyTicking) return;
    const timer = window.setInterval(() => {
      setAcademySession((prev) =>
        prev && prev.active && !prev.finishedResult
          ? { ...prev, remainingSec: Math.max(0, prev.remainingSec - 1) }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isAcademyTicking]);

  // Finalize Academy drill cleanly when timer reaches 0
  const academyRemainingSec = academySession?.remainingSec ?? null;
  const academyActive = Boolean(academySession?.active);
  const academyFinished = Boolean(academySession?.finishedResult);

  useEffect(() => {
    if (
      playMode !== 'academy' ||
      !academySession ||
      !academyActive ||
      academyFinished ||
      academyRemainingSec === null ||
      academyRemainingSec > 0
    ) {
      return;
    }

    clearAcademyAdvanceTimer();
    const result = buildAcademyDrillResult(
      academySession.drill,
      academySession.roundScores,
      academySession.roundsPassed,
      0
    );

    setAcademySession((prev) =>
      prev ? { ...prev, active: false, finishedResult: result } : prev
    );
    setShowAcademyModal(true);
    soundEngine.playVerdictReveal(result.medal !== 'NONE');

    setCareer((prev) => {
      const existing = prev.academyResults?.[result.drillId];
      const bestScore = existing
        ? Math.max(existing.bestScore, result.bestScore)
        : result.bestScore;
      const keepExisting = existing && existing.bestScore > result.bestScore;
      return {
        ...prev,
        academyResults: {
          ...(prev.academyResults ?? {}),
          [result.drillId]: keepExisting
            ? existing
            : { ...result, bestScore },
        },
      };
    });
  }, [
    playMode,
    academySession,
    academyActive,
    academyFinished,
    academyRemainingSec,
    clearAcademyAdvanceTimer,
  ]);

  const markCamerasVisited = useCallback((camIds: CameraId[]) => {
    setTelemetry((prev) => {
      const missing = camIds.filter((id) => !prev.camerasVisited.includes(id));
      if (missing.length === 0) return prev;
      return { ...prev, camerasVisited: [...prev.camerasVisited, ...missing] };
    });
  }, []);

  // Playback handlers
  const handleTogglePlay = useCallback(() => {
    if (liveWatchWatching) return;
    const next = !playbackRef.current.isPlaying;
    playbackRef.current.isPlaying = next;
    setIsPlaying(next);
    setCurrentFrame(playbackRef.current.frame);
    soundEngine.playJogTick(next ? 1.15 : 0.85);
  }, [liveWatchWatching]);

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
      if (liveWatchWatching) return;
      seekToFrame(frame, true);
      soundEngine.playJogTick(1.0);
      setTelemetry((prev) =>
        prev.usedFrameStep ? prev : { ...prev, usedFrameStep: true }
      );
    },
    [liveWatchWatching, seekToFrame]
  );

  const handleStepFrame = useCallback(
    (delta: number) => {
      if (liveWatchWatching) return;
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
    [liveWatchWatching, incident, seekToFrame]
  );

  const handleSetSpeed = useCallback(
    (nextSpeed: number) => {
      if (liveWatchWatching) return;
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
    },
    [liveWatchWatching]
  );

  const handleJumpToDefault = useCallback(() => {
    seekToFrame(incident.defaultFrame, true);
    soundEngine.playWhistle();
  }, [incident.defaultFrame, seekToFrame]);

  const handleJumpToKeyFrame = useCallback(() => {
    seekToFrame(incident.defaultFrame, true);
    setTelemetry((prev) =>
      prev.usedFrameStep ? prev : { ...prev, usedFrameStep: true }
    );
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
      setFreeOrbit(false);
      setActiveCameraId(camId);
      setViewMode('single');
      setZoomState({ zoom: 1.0, panX: 0, panY: 0 });
      soundEngine.playCameraCut();
      markCamerasVisited([camId]);
    },
    [markCamerasVisited]
  );

  const handleJumpToRecommendedAngle = useCallback(() => {
    const recommendedCam =
      incident.cameras.find((c) => c.recommended) ??
      incident.cameras[1] ??
      incident.cameras[0];
    if (recommendedCam) {
      handleSelectCamera(recommendedCam.id);
    }
  }, [incident.cameras, handleSelectCamera]);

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
        setFreeOrbit(false);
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

  const handleToggleFreeOrbit = useCallback(() => {
    setViewMode('single');
    setFreeOrbit((prev) => !prev);
    soundEngine.playCameraCut();
  }, []);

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

  const handleToggleGltReplay = useCallback(() => {
    setCalibration((prev) => ({ ...prev, gltReplayActive: !prev.gltReplayActive }));
    setTelemetry((prev) => ({ ...prev, usedLineOrOffsideTool: true }));
    soundEngine.playLineCalibrate(true);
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
      clearAcademyAdvanceTimer();
      setProofMode(false);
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

      soundEngine.playRadioSquelch(false);
      soundEngine.playPaChime();
      soundEngine.playVerdictReveal(evaluated.isDecisionCorrect);

      // Academy Timed Drill branch: brief stadium reaction & advance to next round or finish
      if (playMode === 'academy' && academySession?.active) {
        const nextScores = [...academySession.roundScores, evaluated.totalScore];
        const nextPassed =
          academySession.roundsPassed + (evaluated.isDecisionCorrect ? 1 : 0);
        const nextRoundIndex = academySession.roundIndex + 1;
        const hasMoreRounds = nextRoundIndex < academySession.totalRounds;

        setStadiumVerdict(nextStadiumState);
        setAcademySession((prev) =>
          prev
            ? {
                ...prev,
                roundScores: nextScores,
                roundsPassed: nextPassed,
                lastRoundFeedback: {
                  passed: evaluated.isDecisionCorrect,
                  headline: evaluated.isDecisionCorrect
                    ? `ROUND ${prev.roundIndex + 1} PASSED`
                    : `ROUND ${prev.roundIndex + 1} MISCALLED`,
                  score: evaluated.totalScore,
                },
              }
            : prev
        );

        if (hasMoreRounds) {
          const drillRef = academySession.drill;
          academyAdvanceTimerRef.current = window.setTimeout(() => {
            academyAdvanceTimerRef.current = null;
            const nextIncident = getIncidentForAcademyDrill(
              drillRef.id,
              nextRoundIndex,
              academySessionNonceRef.current
            );
            setActiveCustomIncident(nextIncident);
            setCurrentIncidentId(nextIncident.id);
            resetForIncident(nextIncident);
            setAcademySession((prev) =>
              prev ? { ...prev, roundIndex: nextRoundIndex } : prev
            );
            soundEngine.playCameraCut();
          }, 1250);
        } else {
          const finishedResult = buildAcademyDrillResult(
            academySession.drill,
            nextScores,
            nextPassed,
            academySession.remainingSec
          );
          setCareer((prev) => {
            const existing = prev.academyResults?.[finishedResult.drillId];
            const bestScore = existing
              ? Math.max(existing.bestScore, finishedResult.bestScore)
              : finishedResult.bestScore;
            const keepExisting =
              existing && existing.bestScore > finishedResult.bestScore;
            return {
              ...prev,
              academyResults: {
                ...(prev.academyResults ?? {}),
                [finishedResult.drillId]: keepExisting
                  ? existing
                  : { ...finishedResult, bestScore },
              },
            };
          });
          academyAdvanceTimerRef.current = window.setTimeout(() => {
            academyAdvanceTimerRef.current = null;
            setStadiumVerdict(null);
            setAcademySession((prev) =>
              prev
                ? { ...prev, active: false, finishedResult }
                : prev
            );
            setShowAcademyModal(true);
          }, 1200);
        }
        return;
      }

      // Live Match Watch branch: score Live Reaction Timing + Verdict
      if (playMode === 'live_watch' && liveWatchSession) {
        const stoppedPlay = liveWatchSession.stopTimeSec !== null;
        const timingEval = evaluateLiveWatchTiming(
          incident,
          stoppedPlay,
          liveWatchSession.stopTimeSec,
          evaluated
        );

        setLiveWatchSession((prev) =>
          prev
            ? {
                ...prev,
                active: false,
                phase: 'completed',
                timingResult: timingEval,
              }
            : prev
        );
        setVerdict(evaluated);
        setStadiumVerdict(nextStadiumState);
        setVerdictModalOpen(false);

        verdictRevealTimerRef.current = window.setTimeout(() => {
          setVerdictModalOpen(true);
          verdictRevealTimerRef.current = null;
        }, 2200);

        setCareer((prev) => {
          const nextStreak = evaluated.isDecisionCorrect ? prev.streak + 1 : 0;
          return {
            ...prev,
            streak: nextStreak,
            bestStreak: Math.max(prev.bestStreak, nextStreak),
            liveWatchCompleted: (prev.liveWatchCompleted ?? 0) + 1,
            liveWatchBestScore: Math.max(
              prev.liveWatchBestScore ?? 0,
              timingEval.combinedScore
            ),
          };
        });
        return;
      }

      // Standard Review / Blitz branch
      setVerdict(evaluated);
      setStadiumVerdict(nextStadiumState);
      setVerdictModalOpen(false);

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
    [
      incident,
      telemetry,
      elapsedSec,
      calibration,
      clearVerdictRevealTimer,
      clearAcademyAdvanceTimer,
      playMode,
      academySession,
      liveWatchSession,
      resetForIncident,
    ]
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

  const handleShowProofIn3D = useCallback(() => {
    clearVerdictRevealTimer();
    setVerdictModalOpen(false);
    setStadiumVerdict(null);
    setProofMode(true);

    const targetFrame =
      incident.groundTruth.kickFrame ??
      incident.groundTruth.contactFrame ??
      incident.groundTruth.gltTruth?.keyFrame ??
      incident.defaultFrame;
    seekToFrame(targetFrame, true);

    const recommendedCam =
      incident.cameras.find((c) => c.recommended) ??
      incident.cameras.find((c) =>
        incident.groundTruth.keyCameraIds.includes(c.id)
      ) ??
      incident.cameras[1] ??
      incident.cameras[0];

    if (recommendedCam) {
      setFreeOrbit(false);
      setActiveCameraId(recommendedCam.id);
      setViewMode('single');
      setZoomState({ zoom: 1.0, panX: 0, panY: 0 });
    }
    setActiveTool('inspect');
    soundEngine.playCameraCut();
  }, [clearVerdictRevealTimer, incident, seekToFrame]);

  const handleReopenVerdictReport = useCallback(() => {
    setProofMode(false);
    setVerdictModalOpen(true);
    soundEngine.playRadioBeep();
  }, []);

  const handleCloseProofMode = useCallback(() => {
    setProofMode(false);
    soundEngine.playRadioBeep();
  }, []);

  const handleNextIncident = useCallback(() => {
    if (playMode === 'live_watch') {
      handleNextLiveWatch();
      return;
    }
    if (incident.isProcedural) {
      handleStartBlitz(lastBlitzFilter);
      return;
    }
    const idx = INCIDENTS.findIndex((i) => i.id === incident.id);
    const next = INCIDENTS[(idx + 1) % INCIDENTS.length];
    lastCuratedIdRef.current = next.id;
    setPlayMode('review');
    setLiveWatchSession(null);
    setAcademySession(null);
    setActiveCustomIncident(null);
    setCurrentIncidentId(next.id);
    resetForIncident(next);
    soundEngine.playCameraCut();
  }, [
    playMode,
    handleNextLiveWatch,
    incident.id,
    incident.isProcedural,
    handleStartBlitz,
    lastBlitzFilter,
    resetForIncident,
  ]);

  const handleReplayIncident = useCallback(() => {
    if (playMode === 'live_watch') {
      handleStartLiveWatch(incident.id);
      return;
    }
    resetForIncident(incident);
    soundEngine.playWhistle();
  }, [playMode, handleStartLiveWatch, incident, resetForIncident]);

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

  const handleToggleCommsDismissed = useCallback(() => {
    setCommsDismissed((prev) => !prev);
    soundEngine.playRadioBeep();
  }, []);

  const handleChangeOperatorMode = useCallback((mode: OperatorMode) => {
    setOperatorMode(mode);
    saveOperatorMode(mode);
    setShowRadar(mode === 'pro');
    soundEngine.playRadioBeep();
  }, []);

  const guidedSteps = useMemo<GuidedStepStatus>(() => {
    const step1Scrubbed =
      telemetry.usedFrameStep ||
      telemetry.usedSlowMo ||
      telemetry.usedRealTime ||
      Math.abs(currentFrame - incident.defaultFrame) <= 2;

    const recommendedCamId = incident.cameras.find((c) => c.recommended)?.id;
    const step2AngleChecked =
      telemetry.camerasVisited.length >= 2 ||
      freeOrbit ||
      (recommendedCamId ? activeCameraId === recommendedCamId : false);

    let step3VerifiedTool = false;
    if (incident.toolsEnabled.offsideLines) {
      step3VerifiedTool =
        (calibration.defenderLineX !== null && calibration.attackerLineX !== null) ||
        calibration.saotEnabled;
    } else if (
      incident.toolsEnabled.gltReplay ||
      incident.groundTruth.gltTruth ||
      incident.category === 'goal_line'
    ) {
      step3VerifiedTool =
        Boolean(calibration.gltReplayActive) ||
        calibration.lineLaserEnabled ||
        telemetry.camerasVisited.some(
          (id) => id === 'cam3_behind_goal' || id === 'cam7_line_rail'
        );
    } else if (
      incident.toolsEnabled.boxLineLaser ||
      incident.toolsEnabled.goalBylineLaser
    ) {
      step3VerifiedTool =
        calibration.lineLaserEnabled || calibration.pinnedContacts.length > 0;
    } else {
      step3VerifiedTool =
        calibration.pinnedContacts.length > 0 ||
        (telemetry.usedSlowMo && telemetry.usedRealTime) ||
        telemetry.camerasVisited.length >= 3;
    }

    const step4RulingSelected = selectedRulingId !== null || verdict !== null;

    return {
      step1Scrubbed,
      step2AngleChecked,
      step3VerifiedTool,
      step4RulingSelected,
    };
  }, [
    telemetry,
    currentFrame,
    incident,
    freeOrbit,
    activeCameraId,
    calibration,
    selectedRulingId,
    verdict,
  ]);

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
        } else if (showAcademyModal) {
          setShowAcademyModal(false);
        } else if (showMatchdaySummary) {
          setShowMatchdaySummary(false);
        } else if (showCaseSelector) {
          setShowCaseSelector(false);
        } else if (proofMode) {
          setProofMode(false);
        } else if (freeOrbit) {
          setFreeOrbit(false);
        } else if (cinemaMode) {
          setCinemaMode(false);
        } else if (activeTool !== 'inspect') {
          setActiveTool('inspect');
        }
        return;
      }

      if ((verdict && !proofMode) || stadiumVerdict || anyModalOpen) return;

      const lower = e.key.toLowerCase();
      if (liveWatchWatching) {
        if (e.code === 'Space') {
          e.preventDefault();
          handleStopPlayLiveWatch();
        } else if (lower === 'o') {
          e.preventDefault();
          handleToggleFreeOrbit();
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? -5 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? 5 : 1);
      } else if (lower === 'o') {
        e.preventDefault();
        handleToggleFreeOrbit();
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
    proofMode,
    stadiumVerdict,
    anyModalOpen,
    showTour,
    showProtocolGuide,
    showAcademyModal,
    showMatchdaySummary,
    showCaseSelector,
    freeOrbit,
    cinemaMode,
    activeTool,
    viewMode,
    liveWatchWatching,
    incident.toolsEnabled.offsideLines,
    incident.toolsEnabled.contactMarker,
    handleStopPlayLiveWatch,
    handleToggleFreeOrbit,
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
          operatorMode={operatorMode}
          playMode={playMode}
          academySession={academySession}
          liveWatchSession={liveWatchSession}
          onChangeOperatorMode={handleChangeOperatorMode}
          onToggleMute={handleToggleMute}
          onToggleCinemaMode={handleToggleCinemaMode}
          onOpenCaseSelector={() => setShowCaseSelector(true)}
          onOpenProtocolGuide={() => setShowProtocolGuide(true)}
          onStartBlitz={handleStartBlitz}
          onStartLiveWatch={handleStartLiveWatch}
          onOpenAcademy={() => setShowAcademyModal(true)}
          onOpenMatchdaySummary={() => setShowMatchdaySummary(true)}
          onExitSpecialMode={handleExitSpecialMode}
        />
      )}

      {/* Main VOR Workstation Grid */}
      <main
        className={`flex-1 min-h-0 grid gap-2 p-2 vor-grid-bg ${
          cinemaMode
            ? 'grid-cols-1 overflow-hidden'
            : 'grid-cols-1 auto-rows-max lg:auto-rows-[1fr] lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_395px] overflow-y-auto lg:overflow-hidden'
        }`}
      >
        {/* Left Column: 3D Broadcast Monitor + Camera Deck + EVS Playback */}
        <div className="min-w-0 flex flex-col gap-2 lg:min-h-0">
          <div
            className={`relative rounded-sm border border-[#1f2b3e] overflow-hidden bg-[#050811] shadow-[0_0_40px_rgba(0,0,0,0.75)] ${
              cinemaMode
                ? 'flex-1 min-h-0'
                : 'h-[310px] sm:h-[360px] lg:h-auto lg:flex-1 lg:min-h-[280px]'
            }`}
          >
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
              freeOrbit={freeOrbit}
              onToggleFreeOrbit={handleToggleFreeOrbit}
              gltReplayActive={Boolean(calibration.gltReplayActive)}
              showGroundTruth={proofMode && Boolean(verdict)}
              smoothCameraCut={true}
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
              operatorMode={operatorMode}
              freeOrbit={freeOrbit}
              playbackRef={playbackRef}
              liveWatchSession={liveWatchSession}
              academySession={academySession}
              commsDismissed={commsDismissed}
              proofMode={proofMode && Boolean(verdict)}
              onSelectCamera={handleSelectCamera}
              onFocusPaneCamera={handleFocusPaneCamera}
              onSelectViewMode={handleToggleViewMode}
              onSetDualSlot={handleSetDualSlot}
              onSetQuadSlot={handleSetQuadSlot}
              onToggleBroadcastOverlay={handleToggleBroadcastOverlay}
              onToggleFocusPeaking={handleToggleFocusPeaking}
              onToggleRadar={handleToggleRadar}
              onToggleCinemaMode={handleToggleCinemaMode}
              onToggleFreeOrbit={handleToggleFreeOrbit}
              onToggleGltReplay={handleToggleGltReplay}
              onToggleCommsDismissed={handleToggleCommsDismissed}
              onJumpToRecommendedAngle={handleJumpToRecommendedAngle}
              onJumpToKeyFrame={handleJumpToKeyFrame}
              onStopPlayLiveWatch={handleStopPlayLiveWatch}
              onSkipVerdictPreview={
                verdict ? handleSkipVerdictPreview : undefined
              }
              onReopenVerdictReport={handleReopenVerdictReport}
              onNextIncidentFromProof={handleNextIncident}
              onCloseProofMode={handleCloseProofMode}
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
            operatorMode={operatorMode}
            freeOrbit={freeOrbit}
            onSelectCamera={handleSelectCamera}
            onToggleViewMode={handleToggleViewMode}
            onSetDualSlot={handleSetDualSlot}
            onSetQuadSlot={handleSetQuadSlot}
            onToggleRadar={handleToggleRadar}
            onToggleBroadcastOverlay={handleToggleBroadcastOverlay}
            onToggleFocusPeaking={handleToggleFocusPeaking}
            onToggleCinemaMode={handleToggleCinemaMode}
            onToggleFreeOrbit={handleToggleFreeOrbit}
            onJumpToRecommendedAngle={handleJumpToRecommendedAngle}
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
            operatorMode={operatorMode}
            liveWatchWatching={liveWatchWatching}
            onTogglePlay={handleTogglePlay}
            onSeekFrame={handleSeekFrame}
            onStepFrame={handleStepFrame}
            onSetSpeed={handleSetSpeed}
            onJumpToDefault={handleJumpToDefault}
            onJumpToKeyFrame={handleJumpToKeyFrame}
            onJumpToKickFrame={handleJumpToKickFrame}
            onStopPlayLiveWatch={handleStopPlayLiveWatch}
          />
        </div>

        {/* Right Column: Calibration Tools + Official Decision Terminal */}
        {!cinemaMode && (
          <aside className="min-w-0 flex flex-col lg:min-h-0 gap-2 lg:overflow-y-auto pr-0.5">
            <CalibrationToolsPanel
              incident={incident}
              currentFrame={currentFrame}
              activeTool={activeTool}
              calibration={calibration}
              operatorMode={operatorMode}
              guidedSteps={guidedSteps}
              onSelectTool={handleSelectTool}
              onMarkKickFrame={handleMarkKickFrame}
              onNudgeOffsideLine={handleNudgeOffsideLine}
              onToggleSaot={handleToggleSaot}
              onToggleLineLaser={handleToggleLineLaser}
              onToggleGltReplay={handleToggleGltReplay}
              onClearCalibration={handleClearCalibration}
              onJumpToKeyFrame={handleJumpToKeyFrame}
              onJumpToRecommendedAngle={handleJumpToRecommendedAngle}
            />

            <div className="lg:flex-1 min-h-[240px]">
              <DecisionConsole
                incident={incident}
                selectedRulingId={selectedRulingId}
                telemetry={telemetry}
                operatorMode={operatorMode}
                guidedSteps={guidedSteps}
                disabledReason={
                  liveWatchWatching
                    ? 'Hit [SPACE] STOP PLAY to freeze play and review before submitting your VAR call.'
                    : null
                }
                onSelectRuling={setSelectedRulingId}
                onSubmitDecision={handleSubmitDecision}
              />
            </div>
          </aside>
        )}
      </main>

      {/* Post-Decision Verdict & Fan Reaction Modal */}
      {verdict && verdictModalOpen && (
        <Suspense fallback={null}>
          <VerdictReportModal
            incident={incident}
            verdict={verdict}
            calibration={calibration}
            career={career}
            liveWatchTiming={liveWatchSession?.timingResult ?? null}
            onNextIncident={handleNextIncident}
            onNextBlitz={incident.isProcedural ? handleNextBlitz : undefined}
            onNextLiveWatch={
              playMode === 'live_watch' ? handleNextLiveWatch : undefined
            }
            onReplayIncident={handleReplayIncident}
            onReplayStadiumReaction={handleReplayStadiumReaction}
            onShowProofIn3D={handleShowProofIn3D}
            onOpenCaseSelector={() => {
              setVerdict(null);
              setVerdictModalOpen(false);
              setStadiumVerdict(null);
              setProofMode(false);
              setShowCaseSelector(true);
            }}
            onOpenMatchdaySummary={() => {
              setVerdictModalOpen(false);
              setShowMatchdaySummary(true);
            }}
          />
        </Suspense>
      )}

      {/* Incident Case Selector Modal */}
      {showCaseSelector && (
        <Suspense fallback={null}>
          <CaseSelectorModal
            incidents={INCIDENTS}
            liveWatchSequences={LIVE_WATCH_SEQUENCES}
            currentIncidentId={incident.id}
            career={career}
            onSelectIncident={handleSelectIncident}
            onStartBlitz={handleStartBlitz}
            onStartLiveWatch={handleStartLiveWatch}
            onOpenAcademy={() => {
              setShowCaseSelector(false);
              setShowAcademyModal(true);
            }}
            onOpenMatchdaySummary={() => {
              setShowCaseSelector(false);
              setShowMatchdaySummary(true);
            }}
            onClose={() => setShowCaseSelector(false)}
          />
        </Suspense>
      )}

      {/* VAR Academy Timed Drills Modal */}
      {showAcademyModal && (
        <Suspense fallback={null}>
          <AcademyModal
            drills={ACADEMY_DRILLS}
            career={career}
            activeSession={academySession}
            onStartDrill={handleStartAcademyDrill}
            onExitDrill={handleExitSpecialMode}
            onClose={() => setShowAcademyModal(false)}
          />
        </Suspense>
      )}

      {/* 5-Match Matchday Weekend Summary Modal */}
      {showMatchdaySummary && (
        <Suspense fallback={null}>
          <MatchdaySummaryModal
            career={career}
            onStartNewMatchday={handleStartNewMatchday}
            onStartBlitz={handleStartBlitz}
            onClose={() => setShowMatchdaySummary(false)}
          />
        </Suspense>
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label="IFAB VAR Protocol and VOR Operator Briefing"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowProtocolGuide(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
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
                aria-label="Close Protocol Guide"
                onClick={() => setShowProtocolGuide(false)}
                className="p-1 text-slate-400 hover:text-white rounded-sm hover:bg-[#1f2b3e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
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
                  <div><span className="text-cyan-300">[Space]</span> Play / Pause (or Stop Live Play)</div>
                  <div><span className="text-cyan-300">[← / →]</span> Step ±1 Frame (Shift ±5)</div>
                  <div><span className="text-cyan-300">[O]</span> Toggle Free-Orbit 3D Inspection</div>
                  <div><span className="text-cyan-300">[D]</span> Dual 2-Up Sync Compare</div>
                  <div><span className="text-cyan-300">[Q]</span> Quad 4-Up Matrix View</div>
                  <div><span className="text-cyan-300">[M]</span> Toggle 2D Tactical Radar</div>
                  <div><span className="text-cyan-300">[F]</span> Cinema Focus Monitor Mode</div>
                  <div><span className="text-cyan-300">[K]</span> Mark Pass Kick Frame</div>
                  <div><span className="text-cyan-300">[1 / 2 / 3 / 4]</span> Inspect / Def / Att / Pin</div>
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
                className="px-3 py-1.5 bg-[#06080d] hover:bg-[#1b263b] border border-[#1f2b3e] hover:border-cyan-500/50 text-cyan-300 font-mono text-xs font-bold rounded-sm flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>REPLAY 3-STEP TOUR</span>
              </button>

              <button
                type="button"
                onClick={() => setShowProtocolGuide(false)}
                className="px-4 py-1.5 bg-[#00e5ff] hover:bg-cyan-300 text-slate-950 font-mono text-xs font-bold rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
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
