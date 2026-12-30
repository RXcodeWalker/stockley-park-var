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

const FX_DURATION_SEC = 0.88;
const GRAVITY = 9.81;

const DIVOT_PER_EVENT = 24;
const BLADE_PER_EVENT = 28;
const SPRAY_PER_EVENT = 46;
const MIST_SPLASH_PER_EVENT = 14;
const CHALK_PER_EVENT = 26;

const DIVOT_POOL_SIZE = 144;
const BLADE_POOL_SIZE = 168;
const SPRAY_POOL_SIZE = 276;
const MIST_SPLASH_POOL_SIZE = 84;
const CHALK_POOL_SIZE = 156;
const RING_POOL_SIZE = 8;

const RING_CYAN = new THREE.Color().setRGB(0.2, 1.35, 1.65);
const RING_AMBER = new THREE.Color().setRGB(1.6, 1.15, 0.12);
const RING_RED = new THREE.Color().setRGB(1.65, 0.24, 0.42);
const UP_AXIS = new THREE.Vector3(0, 1, 0);

interface ParticleKinematics {
  vx: number;
  vz: number;
  v0: number;
  rotSpeedX: number;
  rotSpeedY: number;
  rotSpeedZ: number;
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
  blades: ParticleKinematics[];
  mistPuffs: ParticleKinematics[];
}

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildFlyingBladesForEvent(seed: number, intensity: number): ParticleKinematics[] {
  const rng = seededRng(seed ^ 0x51a7b3);
  const scaleBoost = 0.8 + Math.min(1.6, intensity) * 0.35;
  const list: ParticleKinematics[] = [];

  for (let i = 0; i < BLADE_PER_EVENT; i++) {
    const angle = (i / BLADE_PER_EVENT) * Math.PI * 2 + (rng() - 0.5) * 0.65;
    const horizSpeed = (1.1 + rng() * 3.1) * scaleBoost;
    list.push({
      vx: Math.cos(angle) * horizSpeed,
      vz: Math.sin(angle) * horizSpeed,
      v0: (1.9 + rng() * 2.8) * scaleBoost,
      rotSpeedX: (rng() - 0.5) * 20,
      rotSpeedY: (rng() - 0.5) * 18,
      rotSpeedZ: (rng() - 0.5) * 16,
      baseScaleX: 0.75 + rng() * 0.75,
      baseScaleY: 0.85 + rng() * 1.15,
      baseScaleZ: 1.0,
    });
  }
  return list;
}

function buildMistPuffsForEvent(
  seed: number,
  intensity: number,
  wetBoost: number
): ParticleKinematics[] {
  const rng = seededRng(seed ^ 0x9b3e17);
  const scaleBoost = (0.75 + Math.min(1.6, intensity) * 0.32) * wetBoost;
  const list: ParticleKinematics[] = [];

  for (let i = 0; i < MIST_SPLASH_PER_EVENT; i++) {
    const angle = (i / MIST_SPLASH_PER_EVENT) * Math.PI * 2 + (rng() - 0.5) * 0.75;
    const horizSpeed = (0.9 + rng() * 2.2) * scaleBoost;
    list.push({
      vx: Math.cos(angle) * horizSpeed,
      vz: Math.sin(angle) * horizSpeed,
      v0: (0.65 + rng() * 1.15) * scaleBoost,
      rotSpeedX: (rng() - 0.5) * 3,
      rotSpeedY: (rng() - 0.5) * 3,
      rotSpeedZ: (rng() - 0.5) * 3,
      baseScaleX: 0.9 + rng() * 0.95,
      baseScaleY: 0.7 + rng() * 0.65,
      baseScaleZ: 0.9 + rng() * 0.95,
    });
  }
  return list;
}

function buildParticlesForEvent(
  fx: NonNullable<TimelineEvent['fx']>,
  seed: number,
  intensity: number,
  wetBoost: number
): ParticleKinematics[] {
  if (fx === 'shock_ring') return [];

  const count =
    fx === 'turf_divot'
      ? DIVOT_PER_EVENT
      : fx === 'water_spray'
        ? SPRAY_PER_EVENT
        : CHALK_PER_EVENT;

  const rng = seededRng(seed);
  const scaleBoost = (0.78 + Math.min(1.6, intensity) * 0.35) * (fx === 'water_spray' ? wetBoost : 1);
  const list: ParticleKinematics[] = [];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.55;

    if (fx === 'turf_divot') {
      const horizSpeed = (1.2 + rng() * 3.0) * scaleBoost;
      list.push({
        vx: Math.cos(angle) * horizSpeed,
        vz: Math.sin(angle) * horizSpeed,
        v0: (2.1 + rng() * 2.8) * scaleBoost,
        rotSpeedX: (rng() - 0.5) * 16,
        rotSpeedY: (rng() - 0.5) * 14,
        rotSpeedZ: (rng() - 0.5) * 12,
        baseScaleX: 0.65 + rng() * 0.95,
        baseScaleY: 0.42 + rng() * 0.58,
        baseScaleZ: 0.6 + rng() * 0.9,
      });
    } else if (fx === 'water_spray') {
      const horizSpeed = (1.8 + rng() * 4.2) * scaleBoost;
      list.push({
        vx: Math.cos(angle) * horizSpeed,
        vz: Math.sin(angle) * horizSpeed,
        v0: (1.8 + rng() * 3.0) * scaleBoost,
        rotSpeedX: (rng() - 0.5) * 8,
        rotSpeedY: (rng() - 0.5) * 8,
        rotSpeedZ: (rng() - 0.5) * 8,
        baseScaleX: 0.5 + rng() * 0.62,
        baseScaleY: 1.55 + rng() * 1.65,
        baseScaleZ: 0.5 + rng() * 0.62,
      });
    } else {
      // 'chalk_dust': billowing radial puff
      const horizSpeed = (1.1 + rng() * 3.1) * scaleBoost;
      list.push({
        vx: Math.cos(angle) * horizSpeed,
        vz: Math.sin(angle) * horizSpeed,
        v0: (0.72 + rng() * 1.35) * scaleBoost,
        rotSpeedX: (rng() - 0.5) * 4.5,
        rotSpeedY: (rng() - 0.5) * 4.5,
        rotSpeedZ: (rng() - 0.5) * 3.5,
        baseScaleX: 0.85 + rng() * 1.05,
        baseScaleY: 0.72 + rng() * 0.88,
        baseScaleZ: 0.85 + rng() * 1.05,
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
  const bladeMeshRef = useRef<THREE.InstancedMesh>(null);
  const sprayMeshRef = useRef<THREE.InstancedMesh>(null);
  const mistSplashRef = useRef<THREE.InstancedMesh>(null);
  const chalkMeshRef = useRef<THREE.InstancedMesh>(null);

  const ringMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const ringMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  // Pre-allocated scratch objects for zero allocations inside useFrame
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const velVec = useMemo(() => new THREE.Vector3(), []);

  const weather = incident.weather ?? 'clear';
  const isDrizzle = weather === 'drizzle';
  const isMist = weather === 'mist';
  const wetBoost = isDrizzle ? 1.32 : isMist ? 1.12 : 0.96;

  // Tapered flying grass blade ribbon geometry
  const bladeGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array([
      -0.012, -0.045, 0.0,
      0.012, -0.045, 0.0,
      0.008, 0.012, 0.008,
      -0.008, 0.012, 0.008,
      0.0, 0.056, 0.022,
    ]);
    const normals = new Float32Array([
      0, 0.15, 0.99,
      0, 0.15, 0.99,
      0, 0.35, 0.94,
      0, 0.35, 0.94,
      0, 0.6, 0.8,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
    return geo;
  }, []);

  useEffect(() => {
    return () => {
      bladeGeo.dispose();
    };
  }, [bladeGeo]);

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
        particles: buildParticlesForEvent(ev.fx, seed, intensity, wetBoost),
        blades: ev.fx === 'turf_divot' ? buildFlyingBladesForEvent(seed, intensity) : [],
        mistPuffs: ev.fx === 'water_spray' ? buildMistPuffsForEvent(seed, intensity, wetBoost) : [],
      });
    }

    return result;
  }, [incident.fps, incident.ballKeyframes, timelineEvents, wetBoost]);

  // Populate deterministic organic earth/root/moss colors on divots and green shades on cut blades
  useEffect(() => {
    const divotMesh = divotMeshRef.current;
    if (divotMesh) {
      const rng = seededRng(88421);
      const loamDark = new THREE.Color('#2d2116');
      const soilMid = new THREE.Color('#4c3a27');
      const turfMoss = new THREE.Color('#3d542b');
      const tmp = new THREE.Color();

      for (let i = 0; i < DIVOT_POOL_SIZE; i++) {
        const pick = rng();
        if (pick < 0.45) {
          tmp.lerpColors(loamDark, soilMid, rng());
        } else {
          tmp.lerpColors(soilMid, turfMoss, 0.35 + rng() * 0.65);
        }
        divotMesh.setColorAt(i, tmp);
      }
      divotMesh.count = 0;
      if (divotMesh.instanceColor) divotMesh.instanceColor.needsUpdate = true;
    }

    const bladeMesh = bladeMeshRef.current;
    if (bladeMesh) {
      const rng = seededRng(44107);
      const darkGrass = new THREE.Color('#365226');
      const freshGrass = new THREE.Color('#4f7036');
      const straw = new THREE.Color('#8e7e46');
      const tmp = new THREE.Color();

      for (let i = 0; i < BLADE_POOL_SIZE; i++) {
        const r = rng();
        if (r < 0.88) {
          tmp.lerpColors(darkGrass, freshGrass, rng());
        } else {
          // ~12% golden-brown dry fescue blades matching pitch micro-variation
          tmp.lerpColors(freshGrass, straw, 0.42 + rng() * 0.55);
        }
        bladeMesh.setColorAt(i, tmp);
      }
      bladeMesh.count = 0;
      if (bladeMesh.instanceColor) bladeMesh.instanceColor.needsUpdate = true;
    }
  }, []);

  useEffect(() => {
    if (sprayMeshRef.current) sprayMeshRef.current.count = 0;
    if (mistSplashRef.current) mistSplashRef.current.count = 0;
    if (chalkMeshRef.current) chalkMeshRef.current.count = 0;
  }, []);

  useFrame(() => {
    const timeSec = playbackRef.current.timeSec;

    let divotIdx = 0;
    let bladeIdx = 0;
    let sprayIdx = 0;
    let mistIdx = 0;
    let chalkIdx = 0;
    let ringIdx = 0;

    const divotMesh = divotMeshRef.current;
    const bladeMesh = bladeMeshRef.current;
    const sprayMesh = sprayMeshRef.current;
    const mistSplashMesh = mistSplashRef.current;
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

      if (ev.fx === 'turf_divot') {
        const fadeScale = progress > 0.78 ? Math.max(0, (1 - progress) / 0.22) : 1;
        const startY = 0.026;

        if (divotMesh) {
          const particles = ev.particles;
          for (let i = 0; i < particles.length && divotIdx < DIVOT_POOL_SIZE; i++) {
            const p = particles[i];
            const tLand = (2 * p.v0) / GRAVITY;
            let y: number;
            let tHoriz: number;
            let spinT: number;

            if (elapsed <= tLand) {
              y = Math.max(0.02, startY + p.v0 * elapsed - 0.5 * GRAVITY * elapsed * elapsed);
              tHoriz = elapsed;
              spinT = elapsed;
            } else {
              // Subtle dampened bounce so heavy loam clods feel weighty in slow-mo
              const dtBounce = elapsed - tLand;
              const vBounce = p.v0 * 0.28;
              y = Math.max(0.02, 0.02 + vBounce * dtBounce - 0.5 * GRAVITY * dtBounce * dtBounce);
              tHoriz = tLand + Math.min(dtBounce, (2 * vBounce) / GRAVITY) * 0.32;
              spinT = tLand + dtBounce * 0.25;
            }

            const x = px + p.vx * tHoriz;
            const z = pz + p.vz * tHoriz;

            dummy.position.set(x, y, z);
            dummy.rotation.set(p.rotSpeedX * spinT, p.rotSpeedY * spinT, p.rotSpeedZ * spinT);
            dummy.scale.set(
              p.baseScaleX * fadeScale,
              p.baseScaleY * fadeScale,
              p.baseScaleZ * fadeScale
            );
            dummy.updateMatrix();
            divotMesh.setMatrixAt(divotIdx, dummy.matrix);
            divotIdx++;
          }
        }

        if (bladeMesh) {
          const blades = ev.blades;
          for (let i = 0; i < blades.length && bladeIdx < BLADE_POOL_SIZE; i++) {
            const b = blades[i];
            // Lighter cut grass blades experience stronger aerodynamic drag & hang slightly longer
            const dragT = elapsed * (1 - elapsed * 0.34);
            const rawY = 0.03 + b.v0 * elapsed - 0.5 * 7.1 * elapsed * elapsed;
            const y = Math.max(0.015, rawY);
            const x = px + b.vx * dragT;
            const z = pz + b.vz * dragT;

            dummy.position.set(x, y, z);
            dummy.rotation.set(b.rotSpeedX * elapsed, b.rotSpeedY * elapsed, b.rotSpeedZ * elapsed);
            dummy.scale.set(
              b.baseScaleX * fadeScale,
              b.baseScaleY * fadeScale,
              b.baseScaleZ * fadeScale
            );
            dummy.updateMatrix();
            bladeMesh.setMatrixAt(bladeIdx, dummy.matrix);
            bladeIdx++;
          }
        }
        continue;
      }

      if (ev.fx === 'water_spray' && sprayMesh) {
        const fadeScale = progress > 0.65 ? Math.max(0, (1 - progress) / 0.35) : 1;
        const startY = Math.max(0.03, py);
        const particles = ev.particles;

        for (let i = 0; i < particles.length && sprayIdx < SPRAY_POOL_SIZE; i++) {
          const p = particles[i];
          const drag = 1 - elapsed * 0.24;
          const dragT = elapsed * drag;
          const vy = p.v0 - 6.8 * elapsed;
          const rawY = startY + p.v0 * elapsed - 0.5 * 6.8 * elapsed * elapsed;
          const y = Math.max(0.014, rawY);
          const x = px + p.vx * dragT;
          const z = pz + p.vz * dragT;

          // Stretch water droplet along its instantaneous velocity vector
          velVec.set(p.vx * drag, vy, p.vz * drag);
          const speed = velVec.length();
          if (speed > 0.05) {
            velVec.multiplyScalar(1 / speed);
            dummy.quaternion.setFromUnitVectors(UP_AXIS, velVec);
          } else {
            dummy.quaternion.identity();
          }

          const stretch = Math.min(2.35, 0.8 + speed * 0.26);
          dummy.position.set(x, y, z);
          dummy.scale.set(
            p.baseScaleX * fadeScale,
            p.baseScaleY * stretch * fadeScale,
            p.baseScaleZ * fadeScale
          );
          dummy.updateMatrix();
          sprayMesh.setMatrixAt(sprayIdx, dummy.matrix);
          sprayIdx++;
        }

        if (mistSplashMesh) {
          const swell =
            progress < 0.28
              ? 0.55 + (progress / 0.28) * 1.15
              : Math.max(0, 1.7 * (1 - (progress - 0.28) / 0.72));
          const mistPuffs = ev.mistPuffs;
          for (let i = 0; i < mistPuffs.length && mistIdx < MIST_SPLASH_POOL_SIZE; i++) {
            const mp = mistPuffs[i];
            const dragT = elapsed * (1 - elapsed * 0.42);
            const rawY = Math.max(0.03, py * 0.4) + mp.v0 * elapsed - 0.5 * 1.8 * elapsed * elapsed;
            const y = Math.max(0.025, rawY);
            const x = px + mp.vx * dragT;
            const z = pz + mp.vz * dragT;
            dummy.position.set(x, y, z);
            dummy.rotation.set(mp.rotSpeedX * elapsed, mp.rotSpeedY * elapsed, mp.rotSpeedZ * elapsed);
            dummy.scale.set(mp.baseScaleX * swell, mp.baseScaleY * swell, mp.baseScaleZ * swell);
            dummy.updateMatrix();
            mistSplashMesh.setMatrixAt(mistIdx, dummy.matrix);
            mistIdx++;
          }
        }
        continue;
      }

      if (ev.fx === 'chalk_dust' && chalkMesh) {
        const swell =
          progress < 0.32
            ? 0.65 + (progress / 0.32) * 0.95
            : Math.max(0, 1.6 * (1 - (progress - 0.32) / 0.68));
        const chalkScale = Math.max(0, swell);
        const startY = Math.max(0.03, py * 0.5);
        const particles = ev.particles;

        for (let i = 0; i < particles.length && chalkIdx < CHALK_POOL_SIZE; i++) {
          const p = particles[i];
          const dragT = elapsed * (1 - elapsed * 0.44);
          const rawY = startY + p.v0 * elapsed - 0.5 * 1.25 * elapsed * elapsed;
          const y = Math.max(0.025, rawY);
          const x = px + p.vx * dragT;
          const z = pz + p.vz * dragT;

          dummy.position.set(x, y, z);
          dummy.rotation.set(p.rotSpeedX * elapsed, p.rotSpeedY * elapsed, p.rotSpeedZ * elapsed);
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
    if (bladeMesh) {
      bladeMesh.count = bladeIdx;
      if (bladeIdx > 0) bladeMesh.instanceMatrix.needsUpdate = true;
    }
    if (sprayMesh) {
      sprayMesh.count = sprayIdx;
      if (sprayIdx > 0) sprayMesh.instanceMatrix.needsUpdate = true;
    }
    if (mistSplashMesh) {
      mistSplashMesh.count = mistIdx;
      if (mistIdx > 0) mistSplashMesh.instanceMatrix.needsUpdate = true;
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
        <dodecahedronGeometry args={[0.042, 0]} />
        <meshStandardMaterial roughness={0.9} metalness={0.03} />
      </instancedMesh>

      {/* Torn Flying Grass Blade Ribbons */}
      <instancedMesh
        ref={bladeMeshRef}
        args={[bladeGeo, undefined, BLADE_POOL_SIZE]}
        frustumCulled={false}
      >
        <meshStandardMaterial roughness={0.72} metalness={0.02} side={THREE.DoubleSide} />
      </instancedMesh>

      {/* Velocity-Stretched Water Spray Burst Streaks */}
      <instancedMesh
        ref={sprayMeshRef}
        args={[undefined, undefined, SPRAY_POOL_SIZE]}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[0.017, 0]} />
        <meshBasicMaterial
          color={isDrizzle ? '#eef9ff' : '#d8f1ff'}
          transparent
          opacity={isDrizzle ? 0.9 : 0.72}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Fine Wet-Turf Rooster-Tail Mist Splash Puffs */}
      <instancedMesh
        ref={mistSplashRef}
        args={[undefined, undefined, MIST_SPLASH_POOL_SIZE]}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[0.068, 1]} />
        <meshBasicMaterial
          color={isDrizzle ? '#e0f2fe' : '#cdeaff'}
          transparent
          opacity={isDrizzle ? 0.24 : isMist ? 0.19 : 0.12}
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
        <icosahedronGeometry args={[0.048, 1]} />
        <meshBasicMaterial
          color="#f8fafc"
          transparent
          opacity={0.44}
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
