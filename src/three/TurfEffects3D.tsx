import React, { MutableRefObject, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { evaluateBallState } from '../engine/poseInterpolator';
import { PlaybackRefState } from '../types/ui';
import { TimelineEvent, VarIncident } from '../types/var';

export interface TurfEffects3DProps {
  incident: VarIncident;
  playbackRef: MutableRefObject<PlaybackRefState>;
  timelineEvents: TimelineEvent[];
}

const FX_DURATION_SEC = 0.75;
const GRAVITY = 9.81;

const DIVOT_PER_EVENT = 16;
const SPRAY_PER_EVENT = 20;
const CHALK_PER_EVENT = 20;

const DIVOT_POOL_SIZE = 96;
const SPRAY_POOL_SIZE = 120;
const CHALK_POOL_SIZE = 120;
const RING_POOL_SIZE = 8;

const RING_CYAN = new THREE.Color().setRGB(0.2, 1.35, 1.65);
const RING_AMBER = new THREE.Color().setRGB(1.6, 1.15, 0.12);
const RING_RED = new THREE.Color().setRGB(1.65, 0.24, 0.42);

interface ParticleKinematics {
  vx: number;
  vz: number;
  v0: number;
  rotSpeedX: number;
  rotSpeedY: number;
  baseScaleX: number;
  baseScaleY: number;
  baseScaleZ: number;
}

interface PreparedFxEvent {
  fx: NonNullable<TimelineEvent['fx']>;
  type: TimelineEvent['type'];
  eventTime: number;
  pos: [number, number, number];
  intensity: number;
  particles: ParticleKinematics[];
}

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildParticlesForEvent(
  fx: NonNullable<TimelineEvent['fx']>,
  seed: number,
  intensity: number
): ParticleKinematics[] {
  if (fx === 'shock_ring') return [];

  const count =
    fx === 'turf_divot'
      ? DIVOT_PER_EVENT
      : fx === 'water_spray'
        ? SPRAY_PER_EVENT
        : CHALK_PER_EVENT;

  const rng = seededRng(seed);
  const scaleBoost = 0.78 + Math.min(1.6, intensity) * 0.35;
  const list: ParticleKinematics[] = [];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.55;

    if (fx === 'turf_divot') {
      const horizSpeed = (1.3 + rng() * 2.8) * scaleBoost;
      list.push({
        vx: Math.cos(angle) * horizSpeed,
        vz: Math.sin(angle) * horizSpeed,
        v0: (2.2 + rng() * 2.5) * scaleBoost,
        rotSpeedX: (rng() - 0.5) * 14,
        rotSpeedY: (rng() - 0.5) * 14,
        baseScaleX: 0.7 + rng() * 0.9,
        baseScaleY: 0.45 + rng() * 0.55,
        baseScaleZ: 0.65 + rng() * 0.85,
      });
    } else if (fx === 'water_spray') {
      const horizSpeed = (1.6 + rng() * 3.4) * scaleBoost;
      list.push({
        vx: Math.cos(angle) * horizSpeed,
        vz: Math.sin(angle) * horizSpeed,
        v0: (1.8 + rng() * 2.4) * scaleBoost,
        rotSpeedX: (rng() - 0.5) * 8,
        rotSpeedY: (rng() - 0.5) * 8,
        baseScaleX: 0.65 + rng() * 0.85,
        baseScaleY: 0.95 + rng() * 0.95,
        baseScaleZ: 0.65 + rng() * 0.85,
      });
    } else {
      // 'chalk_dust': lighter radial puff billowing outward
      const horizSpeed = (1.2 + rng() * 2.9) * scaleBoost;
      list.push({
        vx: Math.cos(angle) * horizSpeed,
        vz: Math.sin(angle) * horizSpeed,
        v0: (0.65 + rng() * 1.25) * scaleBoost,
        rotSpeedX: (rng() - 0.5) * 4,
        rotSpeedY: (rng() - 0.5) * 4,
        baseScaleX: 0.85 + rng() * 0.95,
        baseScaleY: 0.75 + rng() * 0.85,
        baseScaleZ: 0.85 + rng() * 0.95,
      });
    }
  }

  return list;
}

const RING_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

export const TurfEffects3D: React.FC<TurfEffects3DProps> = ({
  incident,
  playbackRef,
  timelineEvents,
}) => {
  const divotMeshRef = useRef<THREE.InstancedMesh>(null);
  const sprayMeshRef = useRef<THREE.InstancedMesh>(null);
  const chalkMeshRef = useRef<THREE.InstancedMesh>(null);

  const ringMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const ringMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  // Pre-allocated scratch transform for zero allocations inside useFrame
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const preparedEvents = useMemo<PreparedFxEvent[]>(() => {
    const fps = incident.fps || 50;
    const result: PreparedFxEvent[] = [];

    for (let i = 0; i < timelineEvents.length; i++) {
      const ev = timelineEvents[i];
      if (!ev.fx) continue;

      const eventTime = ev.frame / fps;
      const pos: [number, number, number] = ev.pos
        ? [ev.pos[0], ev.pos[1], ev.pos[2]]
        : evaluateBallState(incident.ballKeyframes, eventTime).pos;
      const intensity = ev.intensity ?? 1.0;
      const seed = ev.frame * 97 + i * 313 + ev.fx.length * 17;

      result.push({
        fx: ev.fx,
        type: ev.type,
        eventTime,
        pos,
        intensity,
        particles: buildParticlesForEvent(ev.fx, seed, intensity),
      });
    }

    return result;
  }, [incident.fps, incident.ballKeyframes, timelineEvents]);

  // Populate deterministic organic earth/grass colors on divot instances once
  useEffect(() => {
    const mesh = divotMeshRef.current;
    if (!mesh) return;
    const rng = seededRng(88421);
    const soilColor = new THREE.Color('#3b2818');
    const turfColor = new THREE.Color('#2c5c24');
    const tmp = new THREE.Color();

    for (let i = 0; i < DIVOT_POOL_SIZE; i++) {
      const mix = rng();
      tmp.lerpColors(soilColor, turfColor, mix);
      mesh.setColorAt(i, tmp);
    }
    mesh.count = 0;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  useEffect(() => {
    if (sprayMeshRef.current) sprayMeshRef.current.count = 0;
    if (chalkMeshRef.current) chalkMeshRef.current.count = 0;
  }, []);

  useFrame(() => {
    const timeSec = playbackRef.current.timeSec;

    let divotIdx = 0;
    let sprayIdx = 0;
    let chalkIdx = 0;
    let ringIdx = 0;

    const divotMesh = divotMeshRef.current;
    const sprayMesh = sprayMeshRef.current;
    const chalkMesh = chalkMeshRef.current;

    for (let e = 0; e < preparedEvents.length; e++) {
      const ev = preparedEvents[e];
      const elapsed = timeSec - ev.eventTime;
      if (elapsed < 0 || elapsed > FX_DURATION_SEC) continue;

      const progress = elapsed / FX_DURATION_SEC;
      const [px, py, pz] = ev.pos;

      if (ev.fx === 'shock_ring') {
        if (ringIdx < RING_POOL_SIZE) {
          const ringMesh = ringMeshRefs.current[ringIdx];
          const ringMat = ringMatRefs.current[ringIdx];
          if (ringMesh && ringMat) {
            const easeOut = 1 - Math.pow(1 - progress, 2.3);
            const rScale = 0.24 + easeOut * (1.55 + ev.intensity * 0.85);
            ringMesh.visible = true;
            ringMesh.position.set(px, 0.02, pz);
            ringMesh.scale.set(rScale, rScale, 1);

            ringMat.opacity = Math.max(0, (1 - progress) * (1 - progress) * 0.88);
            if (ev.type === 'handball' || ev.type === 'tackle') {
              ringMat.color.copy(RING_RED);
            } else if (ev.type === 'crossbar') {
              ringMat.color.copy(RING_AMBER);
            } else {
              ringMat.color.copy(RING_CYAN);
            }
          }
          ringIdx++;
        }
        continue;
      }

      if (ev.fx === 'turf_divot' && divotMesh) {
        const fadeScale = progress > 0.78 ? Math.max(0, (1 - progress) / 0.22) : 1;
        const startY = 0.025;
        const particles = ev.particles;

        for (let i = 0; i < particles.length && divotIdx < DIVOT_POOL_SIZE; i++) {
          const p = particles[i];
          // Time at which clod lands back on the pitch y = 0.022
          const tLand = (2 * p.v0) / GRAVITY;
          const tHoriz = Math.min(elapsed, tLand);
          const rawY = startY + p.v0 * elapsed - 0.5 * GRAVITY * elapsed * elapsed;
          const y = Math.max(0.022, rawY);
          const x = px + p.vx * tHoriz;
          const z = pz + p.vz * tHoriz;

          const spinT = Math.min(elapsed, tLand);
          dummy.position.set(x, y, z);
          dummy.rotation.set(p.rotSpeedX * spinT, p.rotSpeedY * spinT, 0);
          dummy.scale.set(
            p.baseScaleX * fadeScale,
            p.baseScaleY * fadeScale,
            p.baseScaleZ * fadeScale
          );
          dummy.updateMatrix();
          divotMesh.setMatrixAt(divotIdx, dummy.matrix);
          divotIdx++;
        }
        continue;
      }

      if (ev.fx === 'water_spray' && sprayMesh) {
        const fadeScale = progress > 0.68 ? Math.max(0, (1 - progress) / 0.32) : 1;
        const startY = Math.max(0.03, py);
        const particles = ev.particles;

        for (let i = 0; i < particles.length && sprayIdx < SPRAY_POOL_SIZE; i++) {
          const p = particles[i];
          const dragT = elapsed * (1 - elapsed * 0.25);
          const rawY = startY + p.v0 * elapsed - 0.5 * 6.8 * elapsed * elapsed;
          const y = Math.max(0.015, rawY);
          const x = px + p.vx * dragT;
          const z = pz + p.vz * dragT;

          dummy.position.set(x, y, z);
          dummy.rotation.set(p.rotSpeedX * elapsed, p.rotSpeedY * elapsed, 0);
          dummy.scale.set(
            p.baseScaleX * fadeScale,
            p.baseScaleY * fadeScale,
            p.baseScaleZ * fadeScale
          );
          dummy.updateMatrix();
          sprayMesh.setMatrixAt(sprayIdx, dummy.matrix);
          sprayIdx++;
        }
        continue;
      }

      if (ev.fx === 'chalk_dust' && chalkMesh) {
        const swell = progress < 0.35 ? 0.65 + (progress / 0.35) * 0.85 : 1.5 - (progress - 0.35) / 0.65;
        const chalkScale = Math.max(0, swell);
        const startY = Math.max(0.03, py * 0.5);
        const particles = ev.particles;

        for (let i = 0; i < particles.length && chalkIdx < CHALK_POOL_SIZE; i++) {
          const p = particles[i];
          const dragT = elapsed * (1 - elapsed * 0.42);
          const rawY = startY + p.v0 * elapsed - 0.5 * 1.4 * elapsed * elapsed;
          const y = Math.max(0.025, rawY);
          const x = px + p.vx * dragT;
          const z = pz + p.vz * dragT;

          dummy.position.set(x, y, z);
          dummy.rotation.set(p.rotSpeedX * elapsed, p.rotSpeedY * elapsed, 0);
          dummy.scale.set(
            p.baseScaleX * chalkScale,
            p.baseScaleY * chalkScale,
            p.baseScaleZ * chalkScale
          );
          dummy.updateMatrix();
          chalkMesh.setMatrixAt(chalkIdx, dummy.matrix);
          chalkIdx++;
        }
      }
    }

    if (divotMesh) {
      divotMesh.count = divotIdx;
      if (divotIdx > 0) divotMesh.instanceMatrix.needsUpdate = true;
    }
    if (sprayMesh) {
      sprayMesh.count = sprayIdx;
      if (sprayIdx > 0) sprayMesh.instanceMatrix.needsUpdate = true;
    }
    if (chalkMesh) {
      chalkMesh.count = chalkIdx;
      if (chalkIdx > 0) chalkMesh.instanceMatrix.needsUpdate = true;
    }

    for (let r = ringIdx; r < RING_POOL_SIZE; r++) {
      const m = ringMeshRefs.current[r];
      if (m && m.visible) m.visible = false;
    }
  });

  return (
    <group name="turf_effects_3d">
      {/* Flying Turf & Loam Divot Clods */}
      <instancedMesh
        ref={divotMeshRef}
        args={[undefined, undefined, DIVOT_POOL_SIZE]}
        frustumCulled={false}
        castShadow
      >
        <dodecahedronGeometry args={[0.044, 0]} />
        <meshStandardMaterial roughness={0.92} metalness={0.02} />
      </instancedMesh>

      {/* Water Spray Burst Droplets */}
      <instancedMesh
        ref={sprayMeshRef}
        args={[undefined, undefined, SPRAY_POOL_SIZE]}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[0.022, 0]} />
        <meshBasicMaterial
          color="#dff4ff"
          transparent
          opacity={0.75}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Chalk Dust Cloud Puffs */}
      <instancedMesh
        ref={chalkMeshRef}
        args={[undefined, undefined, CHALK_POOL_SIZE]}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[0.046, 1]} />
        <meshBasicMaterial
          color="#f8fafc"
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Expanding Impact Shock Rings */}
      {RING_SLOTS.map((slotIdx) => (
        <mesh
          key={`shock_ring_${slotIdx}`}
          ref={(el) => {
            ringMeshRefs.current[slotIdx] = el;
          }}
          visible={false}
          rotation={[-Math.PI * 0.5, 0, 0]}
        >
          <ringGeometry args={[0.72, 1.0, 48]} />
          <meshBasicMaterial
            ref={(el) => {
              ringMatRefs.current[slotIdx] = el;
            }}
            color="#00e5ff"
            transparent
            opacity={0.8}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
};
