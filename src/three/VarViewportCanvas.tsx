import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { evaluateBallState } from '../engine/poseInterpolator';
import {
  HoverCalibrationReadout,
  PlaybackRefState,
  VarViewportCanvasProps,
  ViewportZoomState,
} from '../types/ui';
import { CameraId, CameraPreset, PITCH, VarIncident } from '../types/var';
import { BallMesh } from './BallMesh';
import { PlayerRig } from './PlayerRig';
import { StadiumEnvironment } from './StadiumEnvironment';
import { TurfEffects3D } from './TurfEffects3D';
import { VarToolsOverlay3D } from './VarToolsOverlay3D';

const PITCH_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function findCameraPreset(incident: VarIncident, camId: CameraId): CameraPreset {
  return incident.cameras.find((c) => c.id === camId) ?? incident.cameras[0];
}

function clampZoomState(next: ViewportZoomState): ViewportZoomState {
  const zoom = Math.max(1.0, Math.min(6.0, next.zoom));
  if (zoom <= 1.005) {
    return { zoom: 1.0, panX: 0, panY: 0 };
  }
  const maxPan = Math.min(0.45, 0.5 * (1 - 1 / zoom));
  return {
    zoom,
    panX: Math.max(-maxPan, Math.min(maxPan, next.panX)),
    panY: Math.max(-maxPan, Math.min(maxPan, next.panY)),
  };
}

function applyCameraPresetPose(
  cam: THREE.PerspectiveCamera,
  preset: CameraPreset,
  incident: VarIncident,
  timeSec: number,
  aspect: number,
  zoomState?: ViewportZoomState
): void {
  const ball = evaluateBallState(incident.ballKeyframes, timeSec);
  const follow = preset.followBall ?? 0;

  const tx = preset.targetPos[0] + (ball.pos[0] - preset.targetPos[0]) * follow;
  const ty = preset.targetPos[1] + (Math.max(0.35, ball.pos[1]) - preset.targetPos[1]) * follow;
  const tz = preset.targetPos[2] + (ball.pos[2] - preset.targetPos[2]) * follow;

  const sway = preset.handheldSway ?? 0;
  const sx = sway > 0 ? Math.sin(timeSec * 1.85) * sway : 0;
  const sy = sway > 0 ? Math.cos(timeSec * 1.35) * sway * 0.6 : 0;
  const sz = sway > 0 ? Math.sin(timeSec * 2.3 + 1.1) * sway * 0.8 : 0;

  cam.position.set(preset.basePos[0] + sx, preset.basePos[1] + sy, preset.basePos[2] + sz);
  cam.lookAt(tx, ty, tz);
  cam.fov = preset.fov;
  cam.aspect = Math.max(0.1, aspect);

  if (zoomState && zoomState.zoom > 1.005) {
    const clamped = clampZoomState(zoomState);
    const fullW = 1000;
    const fullH = 1000;
    const cropW = fullW / clamped.zoom;
    const cropH = fullH / clamped.zoom;
    const cropX = (0.5 + clamped.panX) * fullW - cropW * 0.5;
    const cropY = (0.5 + clamped.panY) * fullH - cropH * 0.5;
    cam.setViewOffset(fullW, fullH, cropX, cropY, cropW, cropH);
  } else {
    cam.clearViewOffset();
  }

  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

interface SingleCameraDriverProps {
  incident: VarIncident;
  activeCameraId: CameraId;
  playbackRef: React.MutableRefObject<PlaybackRefState>;
  zoomState: ViewportZoomState;
}

const SingleCameraDriver: React.FC<SingleCameraDriverProps> = ({
  incident,
  activeCameraId,
  playbackRef,
  zoomState,
}) => {
  const { camera, size } = useThree();

  useFrame(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const preset = findCameraPreset(incident, activeCameraId);
    if (!preset) return;
    applyCameraPresetPose(
      persp,
      preset,
      incident,
      playbackRef.current.timeSec,
      size.width / Math.max(1, size.height),
      zoomState
    );
  });

  return null;
};

interface MultiViewCameraRendererProps {
  viewMode: 'dual' | 'quad';
  incident: VarIncident;
  dualCameraIds: [CameraId, CameraId];
  quadCameraIds: [CameraId, CameraId, CameraId, CameraId];
  playbackRef: React.MutableRefObject<PlaybackRefState>;
}

const MultiViewCameraRenderer: React.FC<MultiViewCameraRendererProps> = ({
  viewMode,
  incident,
  dualCameraIds,
  quadCameraIds,
  playbackRef,
}) => {
  const { gl, scene, size } = useThree();

  const paneCameras = useMemo(
    () => [0, 1, 2, 3].map(() => new THREE.PerspectiveCamera(40, 1.77, 0.1, 450)),
    []
  );

  // Pre-allocated scissor rectangles [x, y, w, h] for zero per-frame allocations
  const rectsRef = useRef<Array<[number, number, number, number]>>([
    [0, 0, 1, 1],
    [0, 0, 1, 1],
    [0, 0, 1, 1],
    [0, 0, 1, 1],
  ]);

  // Restore full viewport & scissor state when exiting multi-view
  useEffect(() => {
    return () => {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
    };
  }, [gl, size.width, size.height]);

  useFrame(() => {
    const w = size.width;
    const h = size.height;
    const halfW = Math.floor(w * 0.5);
    const halfH = Math.floor(h * 0.5);
    const timeSec = playbackRef.current.timeSec;
    const rects = rectsRef.current;
    const paneCount = viewMode === 'dual' ? 2 : 4;

    // WebGL viewport origin (0,0) is bottom-left
    if (viewMode === 'dual') {
      // [Left, Right]
      rects[0][0] = 0;
      rects[0][1] = 0;
      rects[0][2] = halfW;
      rects[0][3] = h;

      rects[1][0] = halfW;
      rects[1][1] = 0;
      rects[1][2] = w - halfW;
      rects[1][3] = h;
    } else {
      // [TopLeft, TopRight, BottomLeft, BottomRight]
      rects[0][0] = 0;
      rects[0][1] = halfH;
      rects[0][2] = halfW;
      rects[0][3] = h - halfH;

      rects[1][0] = halfW;
      rects[1][1] = halfH;
      rects[1][2] = w - halfW;
      rects[1][3] = h - halfH;

      rects[2][0] = 0;
      rects[2][1] = 0;
      rects[2][2] = halfW;
      rects[2][3] = halfH;

      rects[3][0] = halfW;
      rects[3][1] = 0;
      rects[3][2] = w - halfW;
      rects[3][3] = halfH;
    }

    const prevAutoClear = gl.autoClear;
    const prevToneMapping = gl.toneMapping;
    gl.setRenderTarget(null);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.autoClear = false;
    gl.setScissorTest(false);
    gl.setViewport(0, 0, w, h);
    gl.clear(true, true, true);
    gl.setScissorTest(true);

    for (let i = 0; i < paneCount; i++) {
      const rx = rects[i][0];
      const ry = rects[i][1];
      const rw = rects[i][2];
      const rh = rects[i][3];
      if (rw <= 0 || rh <= 0) continue;

      const camId = viewMode === 'dual' ? dualCameraIds[i] : quadCameraIds[i];
      const preset = findCameraPreset(incident, camId);
      const cam = paneCameras[i];
      if (!preset) continue;

      applyCameraPresetPose(cam, preset, incident, timeSec, rw / Math.max(1, rh));
      gl.setViewport(rx, ry, rw, rh);
      gl.setScissor(rx, ry, rw, rh);
      gl.clearDepth();
      gl.render(scene, cam);
    }

    gl.setScissorTest(false);
    gl.toneMapping = prevToneMapping;
    gl.autoClear = prevAutoClear;
  }, 1);

  return null;
};

type RaycastResult = {
  worldPos: [number, number, number];
  snappedLabel?: string;
} | null;

interface InteractionBridgeProps {
  actorsGroupRef: React.RefObject<THREE.Group>;
  raycastFnRef: React.MutableRefObject<((clientX: number, clientY: number) => RaycastResult) | null>;
}

const InteractionBridge: React.FC<InteractionBridgeProps> = ({
  actorsGroupRef,
  raycastFnRef,
}) => {
  const { camera, gl } = useThree();
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndcVec = useMemo(() => new THREE.Vector2(), []);
  const planeHitVec = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    raycastFnRef.current = (clientX: number, clientY: number): RaycastResult => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      ndcVec.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndcVec, camera);

      // 1. Snap to player geometry first (ignoring SAOT rings & helper overlays)
      if (actorsGroupRef.current) {
        const hits = raycaster.intersectObjects(actorsGroupRef.current.children, true);
        for (let i = 0; i < hits.length; i++) {
          const hit = hits[i];
          const ud = hit.object.userData as
            | {
                ignoreCalibrationRaycast?: boolean;
                actorId?: string;
                actorName?: string;
                bodyPart?: string;
              }
            | undefined;
          if (!ud || ud.ignoreCalibrationRaycast || !ud.actorId) continue;

          const p = hit.point;
          const label = ud.bodyPart ? `${ud.actorName} · ${ud.bodyPart}` : ud.actorName;
          return {
            worldPos: [p.x, Math.max(0, p.y), p.z],
            snappedLabel: label,
          };
        }
      }

      // 2. Fallback to turf plane y = 0
      const hitPlane = raycaster.ray.intersectPlane(PITCH_PLANE, planeHitVec);
      if (hitPlane) {
        const clampedX = Math.max(-PITCH.HALF_LENGTH, Math.min(PITCH.HALF_LENGTH, hitPlane.x));
        const clampedZ = Math.max(-PITCH.HALF_WIDTH, Math.min(PITCH.HALF_WIDTH, hitPlane.z));
        return {
          worldPos: [clampedX, 0, clampedZ],
          snappedLabel: undefined,
        };
      }

      return null;
    };

    return () => {
      raycastFnRef.current = null;
    };
  }, [actorsGroupRef, camera, gl, ndcVec, planeHitVec, raycastFnRef, raycaster]);

  return null;
};

interface StaticPostProcessingProps {
  enabled: boolean;
}

const StaticPostProcessing: React.FC<StaticPostProcessingProps> = React.memo(({ enabled }) => {
  const effects = useMemo(
    () => [
      <Bloom
        key="bloom"
        mipmapBlur
        luminanceThreshold={1.05}
        luminanceSmoothing={0.2}
        intensity={0.75}
      />,
      <Vignette key="vignette" eskil={false} offset={0.2} darkness={0.44} />,
      <ToneMapping key="tonemap" mode={ToneMappingMode.ACES_FILMIC} />,
    ],
    []
  );

  return (
    <EffectComposer enabled={enabled} multisampling={0} enableNormalPass={false}>
      {effects}
    </EffectComposer>
  );
});
StaticPostProcessing.displayName = 'StaticPostProcessing';

export const VarViewportCanvas: React.FC<VarViewportCanvasProps> = ({
  incident,
  playbackRef,
  viewMode,
  activeCameraId,
  dualCameraIds,
  quadCameraIds,
  onSelectCamera,
  onFocusPaneCamera,
  onSelectViewMode,
  activeTool,
  calibration,
  zoomState,
  onZoomChange,
  onCalibratePoint,
  onHoverPoint,
  onCanvasReady,
  broadcastOverlay,
  stadiumVerdict,
  timelineEvents,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const actorsGroupRef = useRef<THREE.Group>(null);
  const raycastFnRef = useRef<((clientX: number, clientY: number) => RaycastResult) | null>(null);

  const [hoverWorldPos, setHoverWorldPos] = useState<[number, number, number] | null>(null);

  const dragStateRef = useRef<{
    isDown: boolean;
    button: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    movedDist: number;
    isPanning: boolean;
  }>({
    isDown: false,
    button: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
    isPanning: false,
  });

  // Clear hover preview when switching to inspect or multi-view modes
  useEffect(() => {
    if (activeTool === 'inspect' || viewMode !== 'single') {
      setHoverWorldPos(null);
      onHoverPoint?.(null);
    }
  }, [activeTool, viewMode, onHoverPoint]);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (viewMode !== 'single') return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
      const next = clampZoomState({
        zoom: zoomState.zoom * factor,
        panX: zoomState.panX,
        panY: zoomState.panY,
      });
      onZoomChange(next);
    },
    [viewMode, zoomState, onZoomChange]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragStateRef.current;
      ds.isDown = true;
      ds.button = e.button;
      ds.startX = e.clientX;
      ds.startY = e.clientY;
      ds.lastX = e.clientX;
      ds.lastY = e.clientY;
      ds.movedDist = 0;

      // Pan when right/middle dragging OR left dragging in inspect mode while zoomed in
      const canPan =
        viewMode === 'single' &&
        zoomState.zoom > 1.005 &&
        (e.button === 1 || e.button === 2 || (e.button === 0 && activeTool === 'inspect'));
      ds.isPanning = canPan;
    },
    [viewMode, zoomState.zoom, activeTool]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragStateRef.current;
      if (ds.isDown) {
        const dx = e.clientX - ds.lastX;
        const dy = e.clientY - ds.lastY;
        ds.movedDist += Math.hypot(dx, dy);
        ds.lastX = e.clientX;
        ds.lastY = e.clientY;

        if (ds.isPanning && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const next = clampZoomState({
              zoom: zoomState.zoom,
              panX: zoomState.panX - dx / rect.width / zoomState.zoom,
              panY: zoomState.panY - dy / rect.height / zoomState.zoom,
            });
            onZoomChange(next);
          }
          return;
        }
      }

      if (viewMode !== 'single') return;

      const raycast = raycastFnRef.current;
      if (!raycast || !containerRef.current) return;

      const res = raycast(e.clientX, e.clientY);
      if (res) {
        if (activeTool !== 'inspect') {
          setHoverWorldPos(res.worldPos);
        } else {
          setHoverWorldPos(null);
        }
        const rect = containerRef.current.getBoundingClientRect();
        onHoverPoint?.({
          worldPos: res.worldPos,
          screenX: e.clientX - rect.left,
          screenY: e.clientY - rect.top,
          snappedActorLabel: res.snappedLabel,
        });
      } else {
        setHoverWorldPos(null);
        onHoverPoint?.(null);
      }
    },
    [viewMode, zoomState, onZoomChange, activeTool, onHoverPoint]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragStateRef.current;
      const wasClick = ds.isDown && ds.movedDist < 6 && e.button === 0;
      ds.isDown = false;
      ds.isPanning = false;

      if (!wasClick) return;

      if (viewMode === 'dual' && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const paneIdx = relX < rect.width * 0.5 ? 0 : 1;
        const selectedCam = dualCameraIds[paneIdx];
        if (selectedCam) {
          if (onFocusPaneCamera) {
            onFocusPaneCamera(selectedCam);
          } else {
            onSelectCamera(selectedCam);
          }
        }
        return;
      }

      if (viewMode === 'quad' && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        const relY = e.clientY - rect.top;
        const col = relX < rect.width * 0.5 ? 0 : 1;
        const row = relY < rect.height * 0.5 ? 0 : 1;
        const quadIdx = row * 2 + col;
        const selectedCam = quadCameraIds[quadIdx];
        if (selectedCam) {
          onSelectCamera(selectedCam);
          onSelectViewMode('single');
        }
        return;
      }

      if (viewMode === 'single' && activeTool !== 'inspect' && raycastFnRef.current) {
        const res = raycastFnRef.current(e.clientX, e.clientY);
        if (res) {
          onCalibratePoint(activeTool, res.worldPos, res.snappedLabel);
        }
      }
    },
    [
      viewMode,
      dualCameraIds,
      quadCameraIds,
      onFocusPaneCamera,
      onSelectCamera,
      onSelectViewMode,
      activeTool,
      onCalibratePoint,
    ]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (viewMode !== 'dual' || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const paneIdx = relX < rect.width * 0.5 ? 0 : 1;
      const selectedCam = dualCameraIds[paneIdx];
      if (selectedCam) {
        onSelectCamera(selectedCam);
        onSelectViewMode('single');
      }
    },
    [viewMode, dualCameraIds, onSelectCamera, onSelectViewMode]
  );

  const handlePointerLeave = useCallback(() => {
    dragStateRef.current.isDown = false;
    dragStateRef.current.isPanning = false;
    setHoverWorldPos(null);
    onHoverPoint?.(null);
  }, [onHoverPoint]);

  const showBylineTangent =
    calibration.lineLaserEnabled &&
    (incident.lineOverlayType === 'byline' || incident.lineOverlayType === 'goal_line');

  const cursorClass =
    viewMode === 'quad' || viewMode === 'dual'
      ? 'cursor-pointer'
      : activeTool !== 'inspect'
        ? 'cursor-crosshair'
        : zoomState.zoom > 1.01
          ? 'cursor-grab active:cursor-grabbing'
          : 'cursor-default';

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none overflow-hidden bg-[#050811] ${cursorClass}`}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onPointerLeave={handlePointerLeave}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 38, near: 0.1, far: 450, position: [0, 18, 42] }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault();
          });
          onCanvasReady?.(gl.domElement);
        }}
      >
        <StadiumEnvironment
          incident={incident}
          stadiumVerdict={stadiumVerdict}
          timelineEvents={timelineEvents}
          playbackRef={playbackRef}
        />

        {/* Deterministic Turf & Impact Effects (Divots, Spray, Chalk, Shock Rings) */}
        <TurfEffects3D
          incident={incident}
          playbackRef={playbackRef}
          timelineEvents={timelineEvents}
        />

        {/* Articulated 3D Players & Officials */}
        <group ref={actorsGroupRef} name="incident_actors">
          {incident.actors.map((actor) => (
            <PlayerRig
              key={`${incident.id}_${actor.id}`}
              actor={actor}
              homeKit={incident.homeTeam.kit}
              awayKit={incident.awayTeam.kit}
              playbackRef={playbackRef}
              saotEnabled={calibration.saotEnabled}
              showKeySubjectRing={
                activeTool === 'offside_defender' || activeTool === 'offside_attacker'
              }
              stadiumVerdict={stadiumVerdict}
            />
          ))}
        </group>

        {/* Match Football + Millimeter Overhang Tangent Guide */}
        <BallMesh
          ballKeyframes={incident.ballKeyframes}
          playbackRef={playbackRef}
          showBylineTangent={showBylineTangent}
        />

        {/* VAR 3D Laser Overlays & SAOT Curtain Walls */}
        <VarToolsOverlay3D
          incident={incident}
          calibration={calibration}
          activeTool={activeTool}
          hoverWorldPos={hoverWorldPos}
        />

        <InteractionBridge actorsGroupRef={actorsGroupRef} raycastFnRef={raycastFnRef} />

        {viewMode === 'single' ? (
          <SingleCameraDriver
            incident={incident}
            activeCameraId={activeCameraId}
            playbackRef={playbackRef}
            zoomState={zoomState}
          />
        ) : (
          <MultiViewCameraRenderer
            viewMode={viewMode}
            incident={incident}
            dualCameraIds={dualCameraIds}
            quadCameraIds={quadCameraIds}
            playbackRef={playbackRef}
          />
        )}

        {/* Keep single EffectComposer instance & passes alive for Canvas lifetime */}
        <StaticPostProcessing enabled={viewMode === 'single'} />
      </Canvas>
    </div>
  );
};
