import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Bloom,
  BrightnessContrast,
  ChromaticAberration,
  EffectComposer,
  HueSaturation,
  Noise,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { evaluateBallState } from '../engine/poseInterpolator';
import {
  PlaybackRefState,
  VarViewportCanvasProps,
  ViewMode,
  ViewportZoomState,
} from '../types/ui';
import { ActiveVarTool, CameraId, CameraPreset, PITCH, VarIncident } from '../types/var';
import { BallMesh } from './BallMesh';
import { BroadcastEnvironment } from './BroadcastEnvironment';
import { PlayerRig } from './PlayerRig';
import { StadiumEnvironment } from './StadiumEnvironment';
import { TurfEffects3D } from './TurfEffects3D';
import { VarToolsOverlay3D } from './VarToolsOverlay3D';

const PITCH_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const CHROMATIC_ABERRATION_OFFSET = new THREE.Vector2(0.00045, 0.0003);
const CAMERA_CUT_DURATION_SEC = 0.34;
const CANVAS_DPR: [number, number] = [1, 1.5];
const CANVAS_CAMERA_OPTS = { fov: 38, near: 0.1, far: 450, position: [0, 18, 42] as [number, number, number] };
const CANVAS_GL_OPTS = {
  antialias: true,
  preserveDrawingBuffer: true,
  toneMapping: THREE.ACESFilmicToneMapping,
  toneMappingExposure: 1.08,
};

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

function computeCameraPresetPose(
  preset: CameraPreset,
  incident: VarIncident,
  timeSec: number,
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3,
  allowMicroDrift = false,
  liveClockSec = 0
): number {
  const ball = evaluateBallState(incident.ballKeyframes, timeSec);
  const follow = preset.followBall ?? 0;

  let tx = preset.targetPos[0] + (ball.pos[0] - preset.targetPos[0]) * follow;
  let ty = preset.targetPos[1] + (Math.max(0.35, ball.pos[1]) - preset.targetPos[1]) * follow;
  let tz = preset.targetPos[2] + (ball.pos[2] - preset.targetPos[2]) * follow;

  let sx = 0;
  let sy = 0;
  let sz = 0;
  let fovBreath = 0;

  if (allowMicroDrift) {
    // Existing preset handheld sway (strictly gated to live playback)
    const sway = preset.handheldSway ?? 0;
    if (sway > 0) {
      sx += Math.sin(timeSec * 1.85) * sway;
      sy += Math.cos(timeSec * 1.35) * sway * 0.6;
      sz += Math.sin(timeSec * 2.3 + 1.1) * sway * 0.8;
    }

    // Ultra-subtle broadcast telephoto fluid-head micro-drift / breathing
    const teleFactor = Math.max(0.35, Math.min(1.0, preset.fov / 42));
    const amp = 0.018 * teleFactor;
    sx += Math.sin(liveClockSec * 0.83) * amp + Math.sin(liveClockSec * 1.91 + 0.7) * amp * 0.35;
    sy += Math.cos(liveClockSec * 0.67 + 1.2) * amp * 0.72;
    sz += Math.sin(liveClockSec * 0.54 + 2.1) * amp * 0.5;

    const targetDrift = 0.022 * teleFactor;
    tx += Math.sin(liveClockSec * 0.61 + 0.4) * targetDrift;
    ty += Math.cos(liveClockSec * 0.49 + 1.7) * targetDrift * 0.45;
    tz += Math.sin(liveClockSec * 0.73 + 2.8) * targetDrift * 0.6;

    // Imperceptible breathing on lens focal length (strictly zero when paused/inspecting)
    fovBreath = Math.sin(liveClockSec * 0.52) * 0.09 * teleFactor;
  }

  outPos.set(preset.basePos[0] + sx, preset.basePos[1] + sy, preset.basePos[2] + sz);
  outTarget.set(tx, ty, tz);
  return preset.fov + fovBreath;
}

function applyZoomViewOffset(
  cam: THREE.PerspectiveCamera,
  zoomState?: ViewportZoomState
): void {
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
}

interface BroadcastCameraAndRendererProps {
  viewMode: ViewMode;
  incident: VarIncident;
  activeCameraId: CameraId;
  dualCameraIds: [CameraId, CameraId];
  quadCameraIds: [CameraId, CameraId, CameraId, CameraId];
  playbackRef: React.MutableRefObject<PlaybackRefState>;
  zoomState: ViewportZoomState;
  activeTool: ActiveVarTool;
  isPointerDownRef: React.MutableRefObject<boolean>;
  freeOrbit: boolean;
  smoothCameraCut: boolean;
  postProcessingActive: boolean;
  orbitControlsRef: React.RefObject<OrbitControlsImpl>;
}

const BroadcastCameraAndRenderer: React.FC<BroadcastCameraAndRendererProps> = ({
  viewMode,
  incident,
  activeCameraId,
  dualCameraIds,
  quadCameraIds,
  playbackRef,
  zoomState,
  activeTool,
  isPointerDownRef,
  freeOrbit,
  smoothCameraCut,
  postProcessingActive,
  orbitControlsRef,
}) => {
  const { gl, scene, camera, size } = useThree();

  const initializedRef = useRef(false);
  const prevIncidentIdRef = useRef<string>(incident.id);
  const prevCamIdRef = useRef<CameraId>(activeCameraId);
  const prevFreeOrbitRef = useRef<boolean>(freeOrbit);
  const prevViewModeRef = useRef<ViewMode>(viewMode);

  const isCuttingRef = useRef(false);
  const cutElapsedRef = useRef(0);
  const fromPosRef = useRef(new THREE.Vector3());
  const fromTargetRef = useRef(new THREE.Vector3());
  const fromFovRef = useRef(38);
  const currTargetRef = useRef(new THREE.Vector3(...incident.focusCenter));
  const liveClockRef = useRef(0);

  // Pre-allocated scratch buffers for Single & Multi-View (zero allocations in useFrame)
  const destPosScratch = useMemo(() => new THREE.Vector3(), []);
  const destTargetScratch = useMemo(() => new THREE.Vector3(), []);
  const lerpPosScratch = useMemo(() => new THREE.Vector3(), []);
  const lerpTargetScratch = useMemo(() => new THREE.Vector3(), []);

  const paneCameras = useMemo(
    () => [0, 1, 2, 3].map(() => new THREE.PerspectiveCamera(40, 1.77, 0.1, 450)),
    []
  );
  const panePosScratch = useMemo(() => new THREE.Vector3(), []);
  const paneTargetScratch = useMemo(() => new THREE.Vector3(), []);
  const lastQuadRenderMsRef = useRef<number>(0);
  const lastShadowFrameRef = useRef<number>(-1);
  const quadShadowTickRef = useRef<number>(0);

  const rectsRef = useRef<Array<[number, number, number, number]>>([
    [0, 0, 1, 1],
    [0, 0, 1, 1],
    [0, 0, 1, 1],
    [0, 0, 1, 1],
  ]);

  useEffect(() => {
    lastQuadRenderMsRef.current = 0;
    lastShadowFrameRef.current = -1;
  }, [viewMode, incident.id, size.width, size.height, dualCameraIds, quadCameraIds]);

  // Immediately clear viewOffset when entering Free-Orbit so OrbitControls preserves position & FOV cleanly
  useLayoutEffect(() => {
    if (viewMode === 'single' && freeOrbit) {
      const persp = camera as THREE.PerspectiveCamera;
      persp.clearViewOffset();
      persp.updateProjectionMatrix();
    }
  }, [viewMode, freeOrbit, camera]);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const w = Math.max(1, Math.floor(size.width));
    const h = Math.max(1, Math.floor(size.height));
    const timeSec = playbackRef.current.timeSec;
    const isPlaying = playbackRef.current.isPlaying;
    const allowMicroDrift =
      isPlaying && activeTool === 'inspect' && !freeOrbit && !isPointerDownRef.current;

    if (allowMicroDrift) {
      liveClockRef.current += dt;
    }

    const persp = camera as THREE.PerspectiveCamera;

    // Reset Single camera cut state cleanly when returning from multi-view
    const returnedFromMultiView = prevViewModeRef.current !== 'single' && viewMode === 'single';
    prevViewModeRef.current = viewMode;

    if (viewMode === 'single') {
      const preset = findCameraPreset(incident, activeCameraId);
      if (preset) {
        const aspect = Math.max(0.1, w / Math.max(1, h));
        const incidentChanged = incident.id !== prevIncidentIdRef.current;
        const camChanged = activeCameraId !== prevCamIdRef.current;
        const freeOrbitEntered = !prevFreeOrbitRef.current && freeOrbit;
        const freeOrbitExited = prevFreeOrbitRef.current && !freeOrbit;

        if (!initializedRef.current || incidentChanged || returnedFromMultiView) {
          initializedRef.current = true;
          prevIncidentIdRef.current = incident.id;
          prevCamIdRef.current = activeCameraId;
          prevFreeOrbitRef.current = freeOrbit;
          isCuttingRef.current = false;
          cutElapsedRef.current = 0;

          const destFov = computeCameraPresetPose(
            preset,
            incident,
            timeSec,
            destPosScratch,
            destTargetScratch,
            false,
            liveClockRef.current
          );
          persp.position.copy(destPosScratch);
          persp.fov = destFov;
          persp.aspect = aspect;

          if (freeOrbit) {
            currTargetRef.current.set(
              incident.focusCenter[0],
              incident.focusCenter[1],
              incident.focusCenter[2]
            );
            persp.lookAt(currTargetRef.current);
            persp.clearViewOffset();
            if (orbitControlsRef.current) {
              orbitControlsRef.current.target.copy(currTargetRef.current);
              orbitControlsRef.current.update();
            }
          } else {
            persp.lookAt(destTargetScratch);
            currTargetRef.current.copy(destTargetScratch);
            applyZoomViewOffset(persp, zoomState);
          }

          persp.updateProjectionMatrix();
          persp.updateMatrixWorld();
        } else if (freeOrbitEntered) {
          prevFreeOrbitRef.current = true;
          prevCamIdRef.current = activeCameraId;
          isCuttingRef.current = false;
          cutElapsedRef.current = 0;

          persp.clearViewOffset();
          persp.aspect = aspect;
          persp.updateProjectionMatrix();
          persp.updateMatrixWorld();

          currTargetRef.current.set(
            incident.focusCenter[0],
            incident.focusCenter[1],
            incident.focusCenter[2]
          );
          if (orbitControlsRef.current) {
            orbitControlsRef.current.target.copy(currTargetRef.current);
            orbitControlsRef.current.update();
          }
        } else if (freeOrbit) {
          prevCamIdRef.current = activeCameraId;
          isCuttingRef.current = false;
          if (orbitControlsRef.current) {
            currTargetRef.current.copy(orbitControlsRef.current.target);
          }
        } else {
          if (freeOrbitExited || camChanged) {
            prevFreeOrbitRef.current = false;
            prevCamIdRef.current = activeCameraId;
            if (smoothCameraCut) {
              fromPosRef.current.copy(persp.position);
              fromTargetRef.current.copy(currTargetRef.current);
              fromFovRef.current = persp.fov;
              cutElapsedRef.current = 0;
              isCuttingRef.current = true;
            } else {
              isCuttingRef.current = false;
            }
          }

          const destFov = computeCameraPresetPose(
            preset,
            incident,
            timeSec,
            destPosScratch,
            destTargetScratch,
            allowMicroDrift && !isCuttingRef.current,
            liveClockRef.current
          );

          if (isCuttingRef.current && smoothCameraCut) {
            cutElapsedRef.current += dt;
            const rawU = Math.min(1, cutElapsedRef.current / CAMERA_CUT_DURATION_SEC);
            // Quartic ease-out for crisp broadcast cut snap with silky fluid-head settle
            const ease = 1 - Math.pow(1 - rawU, 4);

            lerpPosScratch.lerpVectors(fromPosRef.current, destPosScratch, ease);
            lerpTargetScratch.lerpVectors(fromTargetRef.current, destTargetScratch, ease);

            persp.position.copy(lerpPosScratch);
            persp.lookAt(lerpTargetScratch);
            persp.fov = fromFovRef.current + (destFov - fromFovRef.current) * ease;
            currTargetRef.current.copy(lerpTargetScratch);

            if (rawU >= 1) {
              isCuttingRef.current = false;
            }
          } else if (isPlaying && !isPointerDownRef.current && activeTool === 'inspect') {
            // Gentle exponential fluid-head damping for live ball follow only
            const followAlpha = 1 - Math.exp(-dt * 12);
            currTargetRef.current.lerp(destTargetScratch, followAlpha);
            persp.position.lerp(destPosScratch, followAlpha);
            persp.lookAt(currTargetRef.current);
            persp.fov += (destFov - persp.fov) * followAlpha;
          } else {
            // Strictly locked frame-exact pose when paused, scrubbing, drawing, or dragging
            persp.position.copy(destPosScratch);
            persp.lookAt(destTargetScratch);
            persp.fov = destFov;
            currTargetRef.current.copy(destTargetScratch);
          }

          persp.aspect = aspect;
          applyZoomViewOffset(persp, zoomState);
          persp.updateProjectionMatrix();
          persp.updateMatrixWorld();
        }
      }

      // Explicitly enforce full-viewport GL state on every Single frame
      gl.setScissorTest(false);
      gl.setViewport(0, 0, w, h);
      gl.setScissor(0, 0, w, h);
      gl.setClearColor('#050811', 1);
      gl.shadowMap.autoUpdate = true;
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.autoClear = true;
      if (!postProcessingActive) {
        gl.setRenderTarget(null);
        gl.render(scene, persp);
      }
      return;
    }

    // Multi-View (Dual / Quad) rendering path
    if (viewMode === 'quad') {
      const nowMs = performance.now();
      if (nowMs - lastQuadRenderMsRef.current < 32) {
        return;
      }
      lastQuadRenderMsRef.current = nowMs;
    }

    const halfW = Math.floor(w * 0.5);
    const halfH = Math.floor(h * 0.5);
    const frameNow = playbackRef.current.frame;
    const rects = rectsRef.current;
    const paneCount = viewMode === 'dual' ? 2 : 4;

    if (viewMode === 'dual') {
      rects[0][0] = 0;
      rects[0][1] = 0;
      rects[0][2] = halfW;
      rects[0][3] = h;

      rects[1][0] = halfW;
      rects[1][1] = 0;
      rects[1][2] = w - halfW;
      rects[1][3] = h;
    } else {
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
    const prevShadowAutoUpdate = gl.shadowMap.autoUpdate;

    const frameChanged = frameNow !== lastShadowFrameRef.current;
    quadShadowTickRef.current = (quadShadowTickRef.current + 1) % 3;
    const allowShadowUpdateOnPane0 =
      prevShadowAutoUpdate &&
      (frameChanged || (viewMode === 'dual' ? true : quadShadowTickRef.current === 0));
    lastShadowFrameRef.current = frameNow;

    try {
      gl.setRenderTarget(null);
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.autoClear = false;
      gl.setScissorTest(false);
      gl.setViewport(0, 0, w, h);
      gl.setScissor(0, 0, w, h);
      gl.setClearColor('#050811', 1);
      gl.clear(true, true, true);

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

        const fov = computeCameraPresetPose(
          preset,
          incident,
          timeSec,
          panePosScratch,
          paneTargetScratch,
          allowMicroDrift,
          liveClockRef.current + i * 1.15
        );
        cam.position.copy(panePosScratch);
        cam.lookAt(paneTargetScratch);
        cam.fov = fov;
        cam.aspect = Math.max(0.1, rw / Math.max(1, rh));
        cam.clearViewOffset();
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();

        gl.shadowMap.autoUpdate = i === 0 ? allowShadowUpdateOnPane0 : false;
        gl.setViewport(rx, ry, rw, rh);
        gl.setScissor(rx, ry, rw, rh);
        gl.setScissorTest(i > 0);
        gl.setClearColor('#050811', 1);
        gl.clearDepth();
        gl.render(scene, cam);
      }
    } finally {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, w, h);
      gl.setScissor(0, 0, w, h);
      gl.setClearColor('#050811', 1);
      gl.shadowMap.autoUpdate = prevShadowAutoUpdate;
      gl.toneMapping = prevToneMapping;
      gl.autoClear = prevAutoClear;
    }
  }, 1);

  return null;
};

const BroadcastPostProcessing: React.FC = React.memo(() => {
  const { gl } = useThree();

  useEffect(() => {
    return () => {
      // Cleanly restore default framebuffer state when switching to Dual/Quad multi-view
      gl.setRenderTarget(null);
      gl.setScissorTest(false);
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1.08;
    };
  }, [gl]);

  return (
    <EffectComposer
      renderPriority={2}
      multisampling={2}
      frameBufferType={THREE.HalfFloatType}
    >
      <Bloom
        mipmapBlur
        luminanceThreshold={1.22}
        luminanceSmoothing={0.22}
        intensity={0.32}
        radius={0.6}
      />
      <ChromaticAberration
        blendFunction={BlendFunction.NORMAL}
        offset={CHROMATIC_ABERRATION_OFFSET}
        radialModulation
        modulationOffset={0.42}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <HueSaturation hue={0} saturation={-0.075} />
      <BrightnessContrast brightness={-0.01} contrast={0.055} />
      <Noise
        blendFunction={BlendFunction.SOFT_LIGHT}
        premultiply={false}
        opacity={0.022}
      />
      <Vignette eskil={false} offset={0.26} darkness={0.34} />
    </EffectComposer>
  );
});
BroadcastPostProcessing.displayName = 'BroadcastPostProcessing';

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

const VarViewportCanvasComponent: React.FC<VarViewportCanvasProps> = ({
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
  stadiumVerdict,
  timelineEvents,
  freeOrbit = false,
  onToggleFreeOrbit,
  gltReplayActive = false,
  showGroundTruth = false,
  smoothCameraCut = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const actorsGroupRef = useRef<THREE.Group>(null);
  const orbitControlsRef = useRef<OrbitControlsImpl>(null);
  const raycastFnRef = useRef<((clientX: number, clientY: number) => RaycastResult) | null>(null);
  const contextRecoverTimerRef = useRef<number | null>(null);

  const [hoverWorldPos, setHoverWorldPos] = useState<[number, number, number] | null>(null);
  const [canvasResetKey, setCanvasResetKey] = useState<number>(0);

  useEffect(() => {
    return () => {
      if (contextRecoverTimerRef.current !== null) {
        window.clearTimeout(contextRecoverTimerRef.current);
      }
    };
  }, []);

  const isFreeOrbitActive = viewMode === 'single' && Boolean(freeOrbit);
  const orbitTarget = useMemo<[number, number, number]>(
    () => [incident.focusCenter[0], incident.focusCenter[1], incident.focusCenter[2]],
    [incident.focusCenter[0], incident.focusCenter[1], incident.focusCenter[2]]
  );

  const isPointerDownRef = useRef<boolean>(false);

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

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      // Let OrbitControls handle wheel zoom when Free-Orbit is active
      if (viewMode !== 'single' || isFreeOrbitActive) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
      const next = clampZoomState({
        zoom: zoomState.zoom * factor,
        panX: zoomState.panX,
        panY: zoomState.panY,
      });
      onZoomChange(next);
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
    };
  }, [viewMode, isFreeOrbitActive, zoomState, onZoomChange]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragStateRef.current;
      ds.isDown = true;
      isPointerDownRef.current = true;
      ds.button = e.button;
      ds.startX = e.clientX;
      ds.startY = e.clientY;
      ds.lastX = e.clientX;
      ds.lastY = e.clientY;
      ds.movedDist = 0;

      // Pan only when NOT in Free-Orbit (OrbitControls owns drag in Free-Orbit)
      const canPan =
        viewMode === 'single' &&
        !isFreeOrbitActive &&
        zoomState.zoom > 1.005 &&
        (e.button === 1 || e.button === 2 || (e.button === 0 && activeTool === 'inspect'));
      ds.isPanning = canPan;
    },
    [viewMode, isFreeOrbitActive, zoomState.zoom, activeTool]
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

        if (ds.isPanning && !isFreeOrbitActive && containerRef.current) {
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
    [viewMode, isFreeOrbitActive, zoomState, onZoomChange, activeTool, onHoverPoint]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const ds = dragStateRef.current;
      const wasClick = ds.isDown && ds.movedDist < 6 && e.button === 0;
      ds.isDown = false;
      isPointerDownRef.current = false;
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
      if (isFreeOrbitActive && activeTool === 'inspect' && onToggleFreeOrbit) {
        onToggleFreeOrbit();
        return;
      }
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
    [
      isFreeOrbitActive,
      activeTool,
      onToggleFreeOrbit,
      viewMode,
      dualCameraIds,
      onSelectCamera,
      onSelectViewMode,
    ]
  );

  const handlePointerLeave = useCallback(() => {
    dragStateRef.current.isDown = false;
    isPointerDownRef.current = false;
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
        : isFreeOrbitActive || zoomState.zoom > 1.01
          ? 'cursor-grab active:cursor-grabbing'
          : 'cursor-default';

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none overflow-hidden bg-[#050811] ${cursorClass}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
      onPointerLeave={handlePointerLeave}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Canvas
        key={canvasResetKey}
        shadows="soft"
        dpr={CANVAS_DPR}
        camera={CANVAS_CAMERA_OPTS}
        gl={CANVAS_GL_OPTS}
        onCreated={({ gl }) => {
          gl.setClearColor('#050811', 1);
          gl.domElement.addEventListener('webglcontextlost', (ev) => {
            ev.preventDefault();
            if (contextRecoverTimerRef.current !== null) {
              window.clearTimeout(contextRecoverTimerRef.current);
            }
            contextRecoverTimerRef.current = window.setTimeout(() => {
              contextRecoverTimerRef.current = null;
              setCanvasResetKey((k) => k + 1);
            }, 250);
          });
          gl.domElement.addEventListener('webglcontextrestored', () => {
            if (contextRecoverTimerRef.current !== null) {
              window.clearTimeout(contextRecoverTimerRef.current);
              contextRecoverTimerRef.current = null;
            }
            gl.setClearColor('#050811', 1);
          });
          onCanvasReady?.(gl.domElement);
        }}
      >
        <color attach="background" args={['#050811']} />

        <BroadcastEnvironment weather={incident.weather ?? 'clear'} />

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

        {/* VAR 3D Laser Overlays & SAOT Curtain Walls + Hawk-Eye GLT Replay */}
        <VarToolsOverlay3D
          incident={incident}
          calibration={calibration}
          activeTool={activeTool}
          hoverWorldPos={hoverWorldPos}
          gltReplayActive={Boolean(gltReplayActive || calibration.gltReplayActive)}
          showGroundTruth={Boolean(showGroundTruth)}
        />

        <InteractionBridge actorsGroupRef={actorsGroupRef} raycastFnRef={raycastFnRef} />

        <BroadcastCameraAndRenderer
          viewMode={viewMode}
          incident={incident}
          activeCameraId={activeCameraId}
          dualCameraIds={dualCameraIds}
          quadCameraIds={quadCameraIds}
          playbackRef={playbackRef}
          zoomState={zoomState}
          activeTool={activeTool}
          isPointerDownRef={isPointerDownRef}
          freeOrbit={Boolean(freeOrbit)}
          smoothCameraCut={smoothCameraCut}
          postProcessingActive={viewMode === 'single'}
          orbitControlsRef={orbitControlsRef}
        />

        {viewMode === 'single' && <BroadcastPostProcessing />}

        {isFreeOrbitActive && (
          <OrbitControls
            ref={orbitControlsRef}
            target={orbitTarget}
            enableDamping
            dampingFactor={0.08}
            minDistance={1.8}
            maxDistance={52}
            maxPolarAngle={Math.PI * 0.485}
            enabled={activeTool === 'inspect'}
          />
        )}

      </Canvas>
    </div>
  );
};

export const VarViewportCanvas = React.memo(
  VarViewportCanvasComponent,
  (prev, next) =>
    prev.incident === next.incident &&
    prev.playbackRef === next.playbackRef &&
    prev.viewMode === next.viewMode &&
    prev.activeCameraId === next.activeCameraId &&
    prev.dualCameraIds === next.dualCameraIds &&
    prev.quadCameraIds === next.quadCameraIds &&
    prev.activeTool === next.activeTool &&
    prev.calibration === next.calibration &&
    prev.zoomState === next.zoomState &&
    prev.broadcastOverlay === next.broadcastOverlay &&
    prev.stadiumVerdict === next.stadiumVerdict &&
    prev.timelineEvents === next.timelineEvents &&
    prev.freeOrbit === next.freeOrbit &&
    prev.gltReplayActive === next.gltReplayActive &&
    prev.showGroundTruth === next.showGroundTruth &&
    prev.smoothCameraCut === next.smoothCameraCut &&
    prev.onSelectCamera === next.onSelectCamera &&
    prev.onFocusPaneCamera === next.onFocusPaneCamera &&
    prev.onSelectViewMode === next.onSelectViewMode &&
    prev.onZoomChange === next.onZoomChange &&
    prev.onCalibratePoint === next.onCalibratePoint &&
    prev.onHoverPoint === next.onHoverPoint &&
    prev.onCanvasReady === next.onCanvasReady &&
    prev.onToggleFreeOrbit === next.onToggleFreeOrbit
);
VarViewportCanvas.displayName = 'VarViewportCanvas';
