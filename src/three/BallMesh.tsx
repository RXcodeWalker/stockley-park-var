import React, { MutableRefObject, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { evaluateBallState } from '../engine/poseInterpolator';
import { PlaybackRefState } from '../types/ui';
import { BallKeyframe, PITCH } from '../types/var';
import { createFootballTexture } from './textures';

export interface BallMeshProps {
  ballKeyframes: BallKeyframe[];
  playbackRef: MutableRefObject<PlaybackRefState>;
  showBylineTangent?: boolean;
}

const TRAIL_SEGMENTS = 18;
const TRAIL_WINDOW_SEC = 0.34;
const SPEED_THRESHOLD_MPS = 7.5;
const UP_AXIS = new THREE.Vector3(0, 1, 0);
const HEAD_TRAIL_COLOR = new THREE.Color('#bcefff');
const TAIL_TRAIL_COLOR = new THREE.Color('#0ea5e9');

function sampleBallPosInto(
  keyframes: BallKeyframe[],
  timeSec: number,
  out: THREE.Vector3
): THREE.Vector3 {
  if (keyframes.length === 0) {
    return out.set(0, PITCH.BALL_RADIUS, 0);
  }
  if (timeSec <= keyframes[0].t) {
    const p = keyframes[0].pos;
    return out.set(p[0], p[1], p[2]);
  }
  const last = keyframes[keyframes.length - 1];
  if (timeSec >= last.t) {
    const p = last.pos;
    return out.set(p[0], p[1], p[2]);
  }

  let idx = 0;
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (timeSec >= keyframes[i].t && timeSec <= keyframes[i + 1].t) {
      idx = i;
      break;
    }
  }
  const a = keyframes[idx];
  const b = keyframes[idx + 1];
  const span = Math.max(0.0001, b.t - a.t);
  const t = (timeSec - a.t) / span;
  return out.set(
    a.pos[0] + (b.pos[0] - a.pos[0]) * t,
    a.pos[1] + (b.pos[1] - a.pos[1]) * t,
    a.pos[2] + (b.pos[2] - a.pos[2]) * t
  );
}

function smoothstep01(v: number): number {
  const c = v < 0 ? 0 : v > 1 ? 1 : v;
  return c * c * (3 - 2 * c);
}

export const BallMesh: React.FC<BallMeshProps> = ({
  ballKeyframes,
  playbackRef,
  showBylineTangent = false,
}) => {
  const ballTexture = useMemo(() => createFootballTexture(), []);
  const ballMeshRef = useRef<THREE.Mesh>(null);
  const trailMeshRef = useRef<THREE.InstancedMesh>(null);
  const tangentGroupRef = useRef<THREE.Group>(null);
  const projCylinderRef = useRef<THREE.Mesh>(null);
  const equatorRingRef = useRef<THREE.Mesh>(null);

  // Pre-allocated scratch math objects (zero allocations inside useFrame)
  const spinAxisVec = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  const scratchNow = useMemo(() => new THREE.Vector3(), []);
  const scratchPrev = useMemo(() => new THREE.Vector3(), []);
  const scratchSegA = useMemo(() => new THREE.Vector3(), []);
  const scratchSegB = useMemo(() => new THREE.Vector3(), []);
  const scratchDir = useMemo(() => new THREE.Vector3(), []);
  const scratchMid = useMemo(() => new THREE.Vector3(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const ignoreTag = useMemo(() => ({ ignoreCalibrationRaycast: true }), []);

  // Ensure InstancedMesh initializes instanceColor buffer before first draw
  useEffect(() => {
    const trail = trailMeshRef.current;
    if (!trail) return;
    const zeroColor = new THREE.Color(0, 0, 0);
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      dummy.position.set(0, -10, 0);
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      trail.setMatrixAt(i, dummy.matrix);
      trail.setColorAt(i, zeroColor);
    }
    trail.count = 0;
    trail.instanceMatrix.needsUpdate = true;
    if (trail.instanceColor) trail.instanceColor.needsUpdate = true;
  }, [dummy]);

  useFrame(() => {
    const timeSec = playbackRef.current.timeSec;
    const state = evaluateBallState(ballKeyframes, timeSec);
    const [bx, by, bz] = state.pos;

    if (ballMeshRef.current) {
      ballMeshRef.current.position.set(bx, by, bz);
      spinAxisVec.set(state.spinAxis[0], state.spinAxis[1], state.spinAxis[2]);
      if (spinAxisVec.lengthSq() < 1e-6) {
        spinAxisVec.set(0, 0, 1);
      } else {
        spinAxisVec.normalize();
      }
      ballMeshRef.current.quaternion.setFromAxisAngle(spinAxisVec, state.spinAngle);
    }

    if (showBylineTangent && tangentGroupRef.current) {
      tangentGroupRef.current.position.set(bx, 0, bz);
      const dropH = Math.max(0.02, by);
      if (projCylinderRef.current) {
        projCylinderRef.current.position.set(0, dropH * 0.5 + 0.004, 0);
        projCylinderRef.current.scale.set(1, dropH, 1);
      }
      if (equatorRingRef.current) {
        equatorRingRef.current.position.set(0, by, 0);
      }
    }

    // Subtle aerodynamic motion-arc trail [timeSec - 0.34s .. timeSec] on high-velocity kicks
    const trail = trailMeshRef.current;
    if (trail) {
      const dtCheck = Math.min(0.02, Math.max(0.001, timeSec));
      sampleBallPosInto(ballKeyframes, timeSec, scratchNow);
      sampleBallPosInto(ballKeyframes, Math.max(0, timeSec - dtCheck), scratchPrev);
      const speed = timeSec > 0.004 ? scratchNow.distanceTo(scratchPrev) / dtCheck : 0;

      if (speed <= SPEED_THRESHOLD_MPS || timeSec <= 0.01) {
        trail.count = 0;
      } else {
        const headGain = smoothstep01((speed - SPEED_THRESHOLD_MPS) / 5.5);
        let activeCount = 0;

        for (let i = 0; i < TRAIL_SEGMENTS; i++) {
          const frac0 = i / TRAIL_SEGMENTS;
          const frac1 = (i + 1) / TRAIL_SEGMENTS;
          const t0 = Math.max(0, timeSec - frac0 * TRAIL_WINDOW_SEC);
          const t1 = Math.max(0, timeSec - frac1 * TRAIL_WINDOW_SEC);
          const span = t0 - t1;
          if (span <= 1e-5) break;

          sampleBallPosInto(ballKeyframes, t0, scratchSegA);
          sampleBallPosInto(ballKeyframes, t1, scratchSegB);

          scratchDir.subVectors(scratchSegA, scratchSegB);
          const segLen = scratchDir.length();
          const segSpeed = segLen / span;
          if (segLen < 1e-4 || segSpeed <= 5.5) continue;

          const segVelFactor = smoothstep01((segSpeed - 5.5) / 4.5);
          const fade = Math.pow(1 - frac0, 1.45);
          const intensity = headGain * segVelFactor * fade;
          if (intensity < 0.02) continue;

          scratchDir.multiplyScalar(1 / segLen);
          scratchMid.addVectors(scratchSegA, scratchSegB).multiplyScalar(0.5);

          const radius = PITCH.BALL_RADIUS * (0.76 - 0.58 * frac0);
          const stretchY = Math.max(radius, segLen * 0.62);

          dummy.position.copy(scratchMid);
          dummy.quaternion.setFromUnitVectors(UP_AXIS, scratchDir);
          dummy.scale.set(radius, stretchY, radius);
          dummy.updateMatrix();
          trail.setMatrixAt(activeCount, dummy.matrix);

          scratchColor
            .lerpColors(TAIL_TRAIL_COLOR, HEAD_TRAIL_COLOR, 1 - frac0)
            .multiplyScalar(intensity * 0.68);
          trail.setColorAt(activeCount, scratchColor);
          activeCount++;
        }

        trail.count = activeCount;
        if (activeCount > 0) {
          trail.instanceMatrix.needsUpdate = true;
          if (trail.instanceColor) trail.instanceColor.needsUpdate = true;
        }
      }
    }
  });

  const r = PITCH.BALL_RADIUS; // 0.11m

  return (
    <group name="match_ball_group">
      {/* Match Football */}
      <mesh ref={ballMeshRef} castShadow receiveShadow>
        <sphereGeometry args={[r, 32, 24]} />
        <meshStandardMaterial
          map={ballTexture}
          roughness={0.34}
          metalness={0.05}
        />
      </mesh>

      {/* Aerodynamic High-Velocity Motion-Arc Comet Trail */}
      <instancedMesh
        ref={trailMeshRef}
        args={[undefined, undefined, TRAIL_SEGMENTS]}
        frustumCulled={false}
        userData={ignoreTag}
      >
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial
          transparent
          opacity={0.48}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>

      {/* Millimeter Overhang Vertical Tangent Projection for Byline / Goal-Line Calls */}
      {showBylineTangent && (
        <group ref={tangentGroupRef}>
          {/* Translucent Vertical Cylinder Projecting Ball Equator Straight to Turf */}
          <mesh ref={projCylinderRef} position={[0, r * 0.5, 0]}>
            <cylinderGeometry args={[r, r, 1, 36, 1, true]} />
            <meshBasicMaterial
              color="#00e5ff"
              transparent
              opacity={0.26}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>

          {/* Outer Vertical Tangent Ring (X-Y Plane Around Ball Diameter) */}
          <mesh ref={equatorRingRef} position={[0, r, 0]}>
            <torusGeometry args={[r + 0.003, 0.0045, 10, 48]} />
            <meshStandardMaterial
              color="#00e5ff"
              emissive="#00e5ff"
              emissiveIntensity={2.1}
              toneMapped={false}
            />
          </mesh>

          {/* Horizontal Equator Halo Ring */}
          <mesh position={[0, 0.009, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
            <ringGeometry args={[r - 0.006, r + 0.014, 48]} />
            <meshStandardMaterial
              color="#00e5ff"
              emissive="#00e5ff"
              emissiveIntensity={1.9}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>

          {/* Exact Leading & Trailing Tangent Laser Ticks (x = ±0.11m) */}
          <mesh position={[-r, 0.011, 0]}>
            <boxGeometry args={[0.008, 0.006, 0.45]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#f59e0b"
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[r, 0.011, 0]}>
            <boxGeometry args={[0.008, 0.006, 0.45]} />
            <meshStandardMaterial
              color="#f59e0b"
              emissive="#f59e0b"
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
