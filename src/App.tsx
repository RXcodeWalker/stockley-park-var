import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, ShieldAlert, X } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { BroadcastHud } from './components/BroadcastHud';
import { CalibrationToolsPanel } from './components/CalibrationToolsPanel';
import { CameraDeck } from './components/CameraDeck';
import { CaseSelectorModal } from './components/CaseSelectorModal';
import { DecisionConsole } from './components/DecisionConsole';
import { HeaderBar } from './components/HeaderBar';
import { PlaybackConsole } from './components/PlaybackConsole';
import { VerdictReportModal } from './components/VerdictReportModal';
import { INCIDENTS, getIncidentById } from './data/incidents';
import { evaluateVarDecision } from './engine/verdictEvaluator';
import { VarViewportCanvas } from './three/VarViewportCanvas';
import {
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
  RulingOption,
  VarIncident,
} from './types/var';

const CAREER_STORAGE_KEY = 'stockley_park_var_career_v1';

const INITIAL_CAREER: CareerStats = {
  completedIds: [],
  resultsById: {},
  streak: 0,
  bestStreak: 0,
};

function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return INITIAL_CAREER;
    const parsed = JSON.parse(raw) as CareerStats;
    if (!parsed || !Array.isArray(parsed.completedIds) || !parsed.resultsById) {
      return INITIAL_CAREER;
    }
    return parsed;
  } catch {
    return INITIAL_CAREER;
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

function getQuadCameraIds(incident: VarIncident): [CameraId, CameraId, CameraId, CameraId] {
  const cams = incident.cameras;
  return [
    cams[0]?.id ?? 'cam1_wide',
    cams[1]?.id ?? 'cam2_offside',
    cams[2]?.id ?? 'cam3_behind_goal',
    cams[3]?.id ?? 'cam4_low_reverse',
  ];
}

export const App: React.FC = () => {
  const [currentIncidentId, setCurrentIncidentId] = useState<string>(INCIDENTS[0].id);
  const incident = useMemo(() => getIncidentById(currentIncidentId), [currentIncidentId]);

  const [career, setCareer] = useState<CareerStats>(() => loadCareerStats());
  const [verdict, setVerdict] = useState<EvaluatedVerdict | null>(null);
  const [showCaseSelector, setShowCaseSelector] = useState(false);
  const [showProtocolGuide, setShowProtocolGuide] = useState(false);
  const [muted, setMuted] = useState(false);

  // Viewport & camera state
  const [viewMode, setViewMode] = useState<ViewMode>('single');
  const [activeCameraId, setActiveCameraId] = useState<CameraId>('cam1_wide');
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

  const quadCameraIds = useMemo(() => getQuadCameraIds(incident), [incident]);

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
  const resetForIncident = useCallback((targetIncident: VarIncident) => {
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
    setZoomState({ zoom: 1.0, panX: 0, panY: 0 });
    setHoverInfo(null);
    setActiveTool('inspect');
    setCalibration(createInitialCalibration(targetIncident));
    setSelectedRulingId(null);
    setTelemetry(createInitialTelemetry(firstCam));
    setElapsedSec(0);
    setVerdict(null);
  }, []);

  const handleSelectIncident = useCallback(
    (incidentId: string) => {
      const next = getIncidentById(incidentId);
      setCurrentIncidentId(next.id);
      resetForIncident(next);
      setShowCaseSelector(false);
      soundEngine.playCameraCut();
    },
    [resetForIncident]
  );

  // Master 60fps playback clock
  useEffect(() => {
    let rafId = 0;
    let prevTs = performance.now();
    let realTimePlayAccum = 0;
    let slowMoPlayAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - prevTs) / 1000));
      prevTs = now;

      const pb = playbackRef.current;
      if (pb.isPlaying && !verdict && !showCaseSelector && !showProtocolGuide) {
        let nextTime = pb.timeSec + dt * pb.speed;
        if (nextTime >= incident.durationSec) {
          nextTime = 0;
        }
        pb.timeSec = nextTime;
        const fps = incident.fps || 50;
        const totalFrames = Math.round(incident.durationSec * fps);
        const nextFrame = Math.min(totalFrames - 1, Math.max(0, Math.floor(nextTime * fps)));
        if (nextFrame !== pb.frame) {
          pb.frame = nextFrame;
          setCurrentFrame(nextFrame);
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
  }, [incident, verdict, showCaseSelector, showProtocolGuide]);

  // Matchday Check Timer (1Hz)
  useEffect(() => {
    if (verdict || showCaseSelector || showProtocolGuide) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verdict, showCaseSelector, showProtocolGuide]);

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

  // Camera & Zoom handlers
  const handleSelectCamera = useCallback((camId: CameraId) => {
    setActiveCameraId(camId);
    setViewMode('single');
    setZoomState({ zoom: 1.0, panX: 0, panY: 0 });
    soundEngine.playCameraCut();
    setTelemetry((prev) =>
      prev.camerasVisited.includes(camId)
        ? prev
        : { ...prev, camerasVisited: [...prev.camerasVisited, camId] }
    );
  }, []);

  const handleToggleViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    if (mode === 'quad') {
      setActiveTool('inspect');
    }
    soundEngine.playCameraCut();
  }, []);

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
      const zoom = Math.max(1.0, Math.min(6.0, Math.round((prev.zoom + delta) * 10) / 10));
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
      if (tool !== 'inspect' && viewMode === 'quad') {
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
        // Smooth workflow: advance automatically to Red Attacker line if unset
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

  // Decision Submission
  const handleSubmitDecision = useCallback(
    (ruling: RulingOption) => {
      if (playbackRef.current.isPlaying) {
        playbackRef.current.isPlaying = false;
        setIsPlaying(false);
      }

      const finalTelemetry: InspectionTelemetry = {
        ...telemetry,
        elapsedDecisionSec: elapsedSec,
      };
      const evaluated = evaluateVarDecision(incident, ruling, finalTelemetry, calibration);
      setVerdict(evaluated);
      soundEngine.playVerdictReveal(evaluated.isDecisionCorrect);

      setCareer((prev) => {
        const completed = prev.completedIds.includes(incident.id)
          ? prev.completedIds
          : [...prev.completedIds, incident.id];
        const nextStreak = evaluated.isDecisionCorrect ? prev.streak + 1 : 0;
        return {
          completedIds: completed,
          resultsById: {
            ...prev.resultsById,
            [incident.id]: evaluated,
          },
          streak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
        };
      });
    },
    [incident, telemetry, elapsedSec, calibration]
  );

  const handleNextIncident = useCallback(() => {
    const idx = INCIDENTS.findIndex((i) => i.id === incident.id);
    const next = INCIDENTS[(idx + 1) % INCIDENTS.length];
    setCurrentIncidentId(next.id);
    resetForIncident(next);
    soundEngine.playCameraCut();
  }, [incident.id, resetForIncident]);

  const handleReplayIncident = useCallback(() => {
    resetForIncident(incident);
    soundEngine.playWhistle();
  }, [incident, resetForIncident]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  }, [muted]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (showProtocolGuide) setShowProtocolGuide(false);
        else if (showCaseSelector) setShowCaseSelector(false);
        else if (activeTool !== 'inspect') setActiveTool('inspect');
        return;
      }

      if (verdict || showCaseSelector || showProtocolGuide) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? -5 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? 5 : 1);
      } else if (e.key.toLowerCase() === 'q') {
        e.preventDefault();
        handleToggleViewMode(viewMode === 'single' ? 'quad' : 'single');
      } else if (e.key.toLowerCase() === 'k') {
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
    showCaseSelector,
    showProtocolGuide,
    activeTool,
    viewMode,
    incident.toolsEnabled.offsideLines,
    incident.toolsEnabled.contactMarker,
    handleTogglePlay,
    handleStepFrame,
    handleToggleViewMode,
    handleMarkKickFrame,
    handleSelectTool,
    handleStepZoom,
    handleResetZoom,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#06080d] text-slate-100">
      {/* Top VOR Header Bar */}
      <HeaderBar
        incident={incident}
        career={career}
        elapsedSec={elapsedSec}
        muted={muted}
        onToggleMute={handleToggleMute}
        onOpenCaseSelector={() => setShowCaseSelector(true)}
        onOpenProtocolGuide={() => setShowProtocolGuide(true)}
      />

      {/* Main VOR Workstation Grid */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_395px] gap-2 p-2 vor-grid-bg">
        {/* Left Column: 3D Broadcast Monitor + Camera Deck + EVS Playback */}
        <div className="flex flex-col min-h-0 gap-2">
          <div className="relative flex-1 min-h-[280px] rounded-sm border border-[#1f2b3e] overflow-hidden bg-[#050811] shadow-[0_0_40px_rgba(0,0,0,0.75)]">
            <VarViewportCanvas
              incident={incident}
              playbackRef={playbackRef}
              currentFrame={currentFrame}
              viewMode={viewMode}
              activeCameraId={activeCameraId}
              quadCameraIds={quadCameraIds}
              onSelectCamera={handleSelectCamera}
              onSelectViewMode={handleToggleViewMode}
              activeTool={activeTool}
              calibration={calibration}
              zoomState={zoomState}
              onZoomChange={handleZoomChange}
              onCalibratePoint={handleCalibratePoint}
              onHoverPoint={setHoverInfo}
              onCanvasReady={setViewportCanvas}
            />

            <BroadcastHud
              incident={incident}
              currentFrame={currentFrame}
              isPlaying={isPlaying}
              speed={speed}
              viewMode={viewMode}
              activeCameraId={activeCameraId}
              activeTool={activeTool}
              zoomState={zoomState}
              calibration={calibration}
              hoverInfo={hoverInfo}
              viewportCanvas={viewportCanvas}
            />
          </div>

          <CameraDeck
            incident={incident}
            activeCameraId={activeCameraId}
            viewMode={viewMode}
            quadCameraIds={quadCameraIds}
            camerasVisited={telemetry.camerasVisited}
            zoomState={zoomState}
            onSelectCamera={handleSelectCamera}
            onToggleViewMode={handleToggleViewMode}
            onResetZoom={handleResetZoom}
            onStepZoom={handleStepZoom}
          />

          <PlaybackConsole
            incident={incident}
            currentFrame={currentFrame}
            isPlaying={isPlaying}
            speed={speed}
            kickFrame={calibration.kickFrame}
            onTogglePlay={handleTogglePlay}
            onSeekFrame={handleSeekFrame}
            onStepFrame={handleStepFrame}
            onSetSpeed={handleSetSpeed}
            onJumpToDefault={handleJumpToDefault}
            onJumpToKickFrame={handleJumpToKickFrame}
          />
        </div>

        {/* Right Column: Calibration Tools + Official Decision Terminal */}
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
      </main>

      {/* Post-Decision Verdict & Fan Reaction Modal */}
      {verdict && (
        <VerdictReportModal
          incident={incident}
          verdict={verdict}
          calibration={calibration}
          onNextIncident={handleNextIncident}
          onReplayIncident={handleReplayIncident}
          onOpenCaseSelector={() => {
            setVerdict(null);
            setShowCaseSelector(true);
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
          onClose={() => setShowCaseSelector(false)}
        />
      )}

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
                  <span>1. Factual Overturn vs. Recommend OFR</span>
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
                    <strong>Use 0.1x / Frame-Step</strong> to pinpoint the exact first touch of a
                    pass (<strong>Kick Point [K]</strong>) or whether studs hit calf before ball.
                  </li>
                  <li>
                    <strong>Inspect multiple angles:</strong> Broadcast wide cameras suffer from
                    parallax and body occlusion — always check Reverse, Line Rail, or Spidercam.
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
                  <div><span className="text-cyan-300">[Q]</span> Single / Quad 4-Up View</div>
                  <div><span className="text-cyan-300">[K]</span> Mark Pass Kick Frame</div>
                  <div><span className="text-cyan-300">[1 / 2 / 3 / 4]</span> Inspect / Blue / Red / Pin</div>
                  <div><span className="text-cyan-300">[Wheel / +/-]</span> Optical Telephoto Zoom</div>
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-[#141c2b] border-t border-[#1f2b3e] flex justify-end">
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
