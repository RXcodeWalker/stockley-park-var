import React, { MutableRefObject, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { evaluateActorPose } from '../engine/poseInterpolator';
import { PlaybackRefState } from '../types/ui';
import {
  ActorConfig,
  HairStyleName,
  KitStyle,
  StadiumVerdictState,
} from '../types/var';
import { createJerseyTexture, createShortsNumberTexture } from './textures';

export interface PlayerRigProps {
  actor: ActorConfig;
  homeKit: KitStyle;
  awayKit: KitStyle;
  playbackRef: MutableRefObject<PlaybackRefState>;
  saotEnabled: boolean;
  showKeySubjectRing?: boolean;
  stadiumVerdict?: StadiumVerdictState | null;
}

interface RaycastTag {
  actorId: string;
  actorName: string;
  actorTeam: ActorConfig['team'];
  bodyPart: string;
}

const REFEREE_KIT: KitStyle = {
  primary: '#151a24',
  secondary: '#263042',
  shorts: '#0f131a',
  socks: '#151a24',
  accent: '#38bdf8',
  pattern: 'solid',
};

const HAIR_STYLES: readonly HairStyleName[] = [
  'short',
  'fade',
  'curly',
  'buzz',
  'slick',
  'ponytail',
];

function resolveHairStyle(actor: ActorConfig): HairStyleName {
  if (actor.hairStyle) return actor.hairStyle;
  let hash = 0;
  for (let i = 0; i < actor.id.length; i++) {
    hash = (hash * 31 + actor.id.charCodeAt(i)) >>> 0;
  }
  return HAIR_STYLES[hash % HAIR_STYLES.length];
}

function resolveActorKit(actor: ActorConfig, homeKit: KitStyle, awayKit: KitStyle): KitStyle {
  if (actor.team === 'official') {
    return REFEREE_KIT;
  }
  const teamKit = actor.team === 'home' ? homeKit : awayKit;
  if (actor.role === 'goalkeeper') {
    // Give keeper a distinct high-vis kit that contrasts the outfield team kit
    const primaryLower = teamKit.primary.toLowerCase();
    const isGreenish =
      primaryLower.includes('16') ||
      primaryLower.includes('22') ||
      primaryLower.includes('84') ||
      primaryLower.includes('a3');
    const keeperPrimary = isGreenish ? '#f97316' : '#84cc16';
    return {
      primary: keeperPrimary,
      secondary: '#0f172a',
      shorts: '#0f172a',
      socks: keeperPrimary,
      accent: actor.glovesColor ?? '#ffffff',
      pattern: 'sleeves',
    };
  }
  return teamKit;
}

function getSaotColor(actor: ActorConfig): string {
  if (actor.role === 'defender') return '#3b82f6';
  if (actor.role === 'attacker') return '#ff2e4c';
  if (actor.role === 'goalkeeper') return '#00e5ff';
  return '#f59e0b';
}

function smoothUnit(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const CURL_OFFSETS: ReadonlyArray<[number, number, number, number]> = [
  [0.0, 0.212, 0.0, 0.052],
  [0.042, 0.195, -0.036, 0.046],
  [0.042, 0.195, 0.036, 0.046],
  [-0.038, 0.198, -0.042, 0.048],
  [-0.038, 0.198, 0.042, 0.048],
  [-0.068, 0.168, 0.0, 0.047],
  [0.015, 0.205, -0.062, 0.042],
  [0.015, 0.205, 0.062, 0.042],
];

const ActorHairMesh: React.FC<{
  style: HairStyleName;
  hairColor: string;
  accentColor: string;
  headTag: RaycastTag;
}> = React.memo(({ style, hairColor, accentColor, headTag }) => {
  switch (style) {
    case 'buzz':
      return (
        <mesh position={[-0.008, 0.122, 0]} castShadow userData={headTag}>
          <sphereGeometry args={[0.1095, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
          <meshStandardMaterial color={hairColor} roughness={0.92} />
        </mesh>
      );

    case 'fade':
      return (
        <group>
          <mesh position={[-0.012, 0.128, 0]} castShadow userData={headTag}>
            <sphereGeometry args={[0.107, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
            <meshStandardMaterial color={hairColor} roughness={0.86} />
          </mesh>
          {/* Elevated flat-top / crop crown */}
          <mesh position={[-0.005, 0.205, 0]} castShadow userData={headTag}>
            <cylinderGeometry args={[0.074, 0.084, 0.044, 14]} />
            <meshStandardMaterial color={hairColor} roughness={0.82} />
          </mesh>
        </group>
      );

    case 'curly':
      return (
        <group>
          <mesh position={[-0.014, 0.136, 0]} castShadow userData={headTag}>
            <sphereGeometry args={[0.106, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            <meshStandardMaterial color={hairColor} roughness={0.88} />
          </mesh>
          {CURL_OFFSETS.map(([cx, cy, cz, cr], idx) => (
            <mesh key={`curl_${idx}`} position={[cx, cy, cz]} castShadow userData={headTag}>
              <sphereGeometry args={[cr, 10, 10]} />
              <meshStandardMaterial color={hairColor} roughness={0.88} />
            </mesh>
          ))}
        </group>
      );

    case 'slick':
      return (
        <group>
          <mesh position={[-0.015, 0.136, 0]} castShadow userData={headTag}>
            <sphereGeometry args={[0.106, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color={hairColor} roughness={0.44} metalness={0.08} />
          </mesh>
          {/* Swept-back raised crest */}
          <mesh
            position={[-0.008, 0.205, 0]}
            rotation={[0, 0, 0.22]}
            castShadow
            userData={headTag}
          >
            <boxGeometry args={[0.145, 0.042, 0.084]} />
            <meshStandardMaterial color={hairColor} roughness={0.42} metalness={0.08} />
          </mesh>
        </group>
      );

    case 'ponytail':
      return (
        <group>
          <mesh position={[-0.014, 0.136, 0]} castShadow userData={headTag}>
            <sphereGeometry args={[0.107, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color={hairColor} roughness={0.58} />
          </mesh>
          {/* Elastic hair tie band */}
          <mesh
            position={[-0.106, 0.142, 0]}
            rotation={[0, 0, 0.65]}
            castShadow
            userData={headTag}
          >
            <cylinderGeometry args={[0.028, 0.028, 0.016, 10]} />
            <meshStandardMaterial color={accentColor} roughness={0.5} />
          </mesh>
          {/* Backward-draped ponytail */}
          <mesh
            position={[-0.142, 0.115, 0]}
            rotation={[0, 0, 0.72]}
            castShadow
            userData={headTag}
          >
            <capsuleGeometry args={[0.028, 0.085, 6, 10]} />
            <meshStandardMaterial color={hairColor} roughness={0.62} />
          </mesh>
        </group>
      );

    case 'short':
    default:
      return (
        <mesh position={[-0.015, 0.138, 0]} castShadow userData={headTag}>
          <sphereGeometry args={[0.106, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshStandardMaterial color={hairColor} roughness={0.82} />
        </mesh>
      );
  }
});
ActorHairMesh.displayName = 'ActorHairMesh';

export const PlayerRig: React.FC<PlayerRigProps> = ({
  actor,
  homeKit,
  awayKit,
  playbackRef,
  saotEnabled,
  showKeySubjectRing = false,
  stadiumVerdict = null,
}) => {
  const isOfficial = actor.role === 'referee' || actor.role === 'assistant';
  const isKeeper = actor.role === 'goalkeeper';
  const isAssistant = actor.role === 'assistant';
  const isReferee = actor.role === 'referee';

  const effectiveKit = useMemo(
    () => resolveActorKit(actor, homeKit, awayKit),
    [actor, homeKit, awayKit]
  );

  const jerseyTexture = useMemo(
    () => createJerseyTexture(effectiveKit, isOfficial ? 0 : actor.number, isKeeper),
    [effectiveKit, isOfficial, actor.number, isKeeper]
  );

  const shortsNumberTexture = useMemo(
    () =>
      !isOfficial && actor.number > 0
        ? createShortsNumberTexture(effectiveKit.shorts, effectiveKit.accent, actor.number)
        : null,
    [isOfficial, actor.number, effectiveKit.shorts, effectiveKit.accent]
  );

  const hairStyle = useMemo(() => resolveHairStyle(actor), [actor]);
  const showShinPads = actor.hasShinPads !== false && !isOfficial;

  const sleeveColor =
    effectiveKit.pattern === 'sleeves' ? effectiveKit.secondary : effectiveKit.primary;

  const saotVisible = saotEnabled && Boolean(actor.isKeySubject);
  const saotColor = getSaotColor(actor);

  // Refs for zero-re-render 60fps articulation inside useFrame
  const rootRef = useRef<THREE.Group>(null);
  const pelvisRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const leftShoulderRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);

  const leftHipRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const leftAnkleRef = useRef<THREE.Group>(null);

  const rightHipRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const rightAnkleRef = useRef<THREE.Group>(null);

  const ringRef = useRef<THREE.Mesh>(null);
  const refCardRef = useRef<THREE.Mesh>(null);

  const actorLabel = isOfficial ? actor.name : `#${actor.number} ${actor.name}`;
  const makeTag = (bodyPart: string): RaycastTag => ({
    actorId: actor.id,
    actorName: actorLabel,
    actorTeam: actor.team,
    bodyPart,
  });

  const headTag = useMemo(
    () => ({
      actorId: actor.id,
      actorName: actorLabel,
      actorTeam: actor.team,
      bodyPart: 'Head',
    }),
    [actor.id, actorLabel, actor.team]
  );

  const ignoreTag = useMemo(() => ({ ignoreCalibrationRaycast: true }), []);

  useFrame(({ clock }) => {
    const pose = evaluateActorPose(actor, playbackRef.current.timeSec);
    const j = pose.joints;

    let leftShoulderPitch = j.leftShoulderPitch;
    let leftShoulderRoll = j.leftShoulderRoll;
    let leftElbowPitch = j.leftElbowPitch;
    let rightShoulderPitch = j.rightShoulderPitch;
    let rightShoulderRoll = j.rightShoulderRoll;
    let rightElbowPitch = j.rightElbowPitch;

    // Referee OFR TV-rectangle & Yellow/Red Card-Raising Animation
    if (isReferee) {
      if (stadiumVerdict) {
        const ageSec = Math.max(0, (performance.now() - stadiumVerdict.triggeredAtMs) / 1000);
        const hasCard =
          stadiumVerdict.cardToShow === 'yellow' || stadiumVerdict.cardToShow === 'red';

        if (stadiumVerdict.actionType === 'RECOMMEND_OFR') {
          if (ageSec < 0.8) {
            const blendIn = smoothUnit(ageSec / 0.25);
            leftShoulderPitch = mix(leftShoulderPitch, 1.6, blendIn);
            leftShoulderRoll = mix(leftShoulderRoll, 0.28, blendIn);
            leftElbowPitch = mix(leftElbowPitch, -1.45, blendIn);
            rightShoulderPitch = mix(rightShoulderPitch, 1.6, blendIn);
            rightShoulderRoll = mix(rightShoulderRoll, -0.28, blendIn);
            rightElbowPitch = mix(rightElbowPitch, -1.45, blendIn);
          } else {
            const blendOut = smoothUnit((ageSec - 0.8) / 0.35);
            if (hasCard) {
              leftShoulderPitch = mix(1.6, 0.12, blendOut);
              leftShoulderRoll = mix(0.28, 0.18, blendOut);
              leftElbowPitch = mix(-1.45, -0.35, blendOut);
              rightShoulderPitch = mix(1.6, 2.68, blendOut);
              rightShoulderRoll = mix(-0.28, -0.1, blendOut);
              rightElbowPitch = mix(-1.45, -0.15, blendOut);
            } else {
              leftShoulderPitch = mix(1.6, -0.15, blendOut);
              leftShoulderRoll = mix(0.28, 0.24, blendOut);
              leftElbowPitch = mix(-1.45, -0.32, blendOut);
              rightShoulderPitch = mix(1.6, 1.38, blendOut);
              rightShoulderRoll = mix(-0.28, -0.1, blendOut);
              rightElbowPitch = mix(-1.45, -0.08, blendOut);
            }
          }
          if (refCardRef.current) {
            refCardRef.current.visible = hasCard && ageSec >= 0.72;
          }
        } else if (hasCard) {
          const blendIn = smoothUnit(ageSec / 0.32);
          leftShoulderPitch = mix(leftShoulderPitch, 0.12, blendIn);
          leftShoulderRoll = mix(leftShoulderRoll, 0.18, blendIn);
          leftElbowPitch = mix(leftElbowPitch, -0.35, blendIn);
          rightShoulderPitch = mix(rightShoulderPitch, 2.68, blendIn);
          rightShoulderRoll = mix(rightShoulderRoll, -0.1, blendIn);
          rightElbowPitch = mix(rightElbowPitch, -0.15, blendIn);
          if (refCardRef.current) {
            refCardRef.current.visible = true;
          }
        } else if (stadiumVerdict.actionType === 'FACTUAL_OVERTURN') {
          const blendIn = smoothUnit(ageSec / 0.35);
          leftShoulderPitch = mix(leftShoulderPitch, -0.15, blendIn);
          leftShoulderRoll = mix(leftShoulderRoll, 0.24, blendIn);
          leftElbowPitch = mix(leftElbowPitch, -0.32, blendIn);
          rightShoulderPitch = mix(rightShoulderPitch, 1.38, blendIn);
          rightShoulderRoll = mix(rightShoulderRoll, -0.1, blendIn);
          rightElbowPitch = mix(rightElbowPitch, -0.08, blendIn);
          if (refCardRef.current) {
            refCardRef.current.visible = false;
          }
        } else if (refCardRef.current) {
          refCardRef.current.visible = false;
        }
      } else if (refCardRef.current) {
        refCardRef.current.visible = false;
      }
    }

    if (rootRef.current) {
      rootRef.current.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
      // +X local forward -> world direction (cos(yaw), 0, sin(yaw)) via rotation.y = -yaw
      rootRef.current.rotation.y = -pose.yaw;
    }

    const hipY = Math.max(0.22, 0.92 - pose.hipsDrop);
    if (pelvisRef.current) {
      pelvisRef.current.position.set(0, hipY, 0);
    }

    if (torsoRef.current) {
      torsoRef.current.rotation.order = 'ZXY';
      torsoRef.current.rotation.set(j.torsoRoll, j.torsoYaw, -j.torsoPitch);
    }

    if (headRef.current) {
      headRef.current.rotation.order = 'ZXY';
      headRef.current.rotation.set(0, j.headYaw, -j.headPitch);
    }

    // Left Arm (-Z)
    if (leftShoulderRef.current) {
      leftShoulderRef.current.rotation.order = 'ZXY';
      leftShoulderRef.current.rotation.set(leftShoulderRoll, 0, leftShoulderPitch);
    }
    if (leftElbowRef.current) {
      leftElbowRef.current.rotation.set(0, 0, -leftElbowPitch);
    }

    // Right Arm (+Z)
    if (rightShoulderRef.current) {
      rightShoulderRef.current.rotation.order = 'ZXY';
      rightShoulderRef.current.rotation.set(rightShoulderRoll, 0, rightShoulderPitch);
    }
    if (rightElbowRef.current) {
      rightElbowRef.current.rotation.set(0, 0, -rightElbowPitch);
    }

    // Left Leg (-Z)
    if (leftHipRef.current) {
      leftHipRef.current.rotation.order = 'ZXY';
      leftHipRef.current.rotation.set(j.leftHipRoll, 0, j.leftHipPitch);
    }
    if (leftKneeRef.current) {
      leftKneeRef.current.rotation.set(0, 0, -j.leftKneePitch);
    }
    if (leftAnkleRef.current) {
      leftAnkleRef.current.rotation.set(0, 0, -j.leftAnklePitch);
    }

    // Right Leg (+Z)
    if (rightHipRef.current) {
      rightHipRef.current.rotation.order = 'ZXY';
      rightHipRef.current.rotation.set(j.rightHipRoll, 0, j.rightHipPitch);
    }
    if (rightKneeRef.current) {
      rightKneeRef.current.rotation.set(0, 0, -j.rightKneePitch);
    }
    if (rightAnkleRef.current) {
      rightAnkleRef.current.rotation.set(0, 0, -j.rightAnklePitch);
    }

    if (ringRef.current && ringRef.current.visible) {
      const pulse = 1 + Math.sin(clock.getElapsedTime() * 3.5) * 0.05;
      ringRef.current.scale.set(pulse, pulse, 1);
    }
  });

  const gloveColor = actor.glovesColor ?? '#bef264';
  const refCardColor = stadiumVerdict?.cardToShow === 'red' ? '#ff2e4c' : '#facc15';
  const armbandColor =
    effectiveKit.primary.toLowerCase() === '#facc15' ? '#00e5ff' : '#facc15';
  const armbandStripeColor = armbandColor === '#00e5ff' ? '#0f172a' : '#00e5ff';

  return (
    <group ref={rootRef} name={`actor_${actor.id}`}>
      {/* Subtle Ground Focus Halo for Key Subjects when SAOT or Ring active */}
      {(saotVisible || (showKeySubjectRing && actor.isKeySubject)) && (
        <mesh
          ref={ringRef}
          position={[0, 0.013, 0]}
          rotation={[-Math.PI * 0.5, 0, 0]}
          userData={ignoreTag}
        >
          <ringGeometry args={[0.38, 0.46, 32]} />
          <meshBasicMaterial
            color={saotVisible ? saotColor : '#00e5ff'}
            transparent
            opacity={saotVisible ? 0.85 : 0.45}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Pelvis Root */}
      <group ref={pelvisRef} position={[0, 0.92, 0]}>
        {/* Sculpted Shorts Waist / Pelvis */}
        <mesh position={[0, 0.01, 0]} castShadow receiveShadow userData={makeTag('Pelvis')}>
          <cylinderGeometry args={[0.155, 0.145, 0.16, 16]} />
          <meshStandardMaterial color={effectiveKit.shorts} roughness={0.75} />
        </mesh>

        {/* SAOT Pelvis Node */}
        {saotVisible && (
          <mesh userData={ignoreTag}>
            <sphereGeometry args={[0.042, 12, 12]} />
            <meshStandardMaterial
              color={saotColor}
              emissive={saotColor}
              emissiveIntensity={1.65}
              transparent
              opacity={0.92}
            />
          </mesh>
        )}

        {/* Articulated Torso */}
        <group ref={torsoRef} position={[0, 0.04, 0]}>
          {/* Athletic Tapered Jersey Torso */}
          <mesh position={[0, 0.23, 0]} castShadow receiveShadow userData={makeTag('Torso')}>
            <cylinderGeometry args={[0.192, 0.152, 0.46, 22]} />
            <meshStandardMaterial map={jerseyTexture} roughness={0.72} metalness={0.04} />
          </mesh>

          {/* Collar Ring */}
          <mesh position={[0, 0.46, 0]} castShadow userData={makeTag('Torso')}>
            <cylinderGeometry args={[0.088, 0.11, 0.04, 16]} />
            <meshStandardMaterial color={effectiveKit.accent} roughness={0.65} />
          </mesh>

          {/* Referee Card Pocket & Whistle Detail */}
          {isReferee && (
            <group position={[0.168, 0.31, 0]} userData={makeTag('Torso')}>
              <mesh position={[0, 0, -0.06]} castShadow>
                <boxGeometry args={[0.02, 0.055, 0.04]} />
                <meshStandardMaterial color="#facc15" roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.01, 0.05]} castShadow>
                <cylinderGeometry args={[0.012, 0.012, 0.03, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
              </mesh>
            </group>
          )}

          {/* Neck */}
          <mesh position={[0, 0.5, 0]} castShadow userData={headTag}>
            <cylinderGeometry args={[0.054, 0.064, 0.09, 12]} />
            <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
          </mesh>

          {/* SAOT Spine Rod & Shoulder Crossbar */}
          {saotVisible && (
            <group userData={ignoreTag}>
              <mesh position={[0, 0.24, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 0.48, 8]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.6}
                />
              </mesh>
              <mesh position={[0, 0.45, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.42, 8]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.6}
                />
              </mesh>
            </group>
          )}

          {/* Head Group */}
          <group ref={headRef} position={[0, 0.55, 0]}>
            {/* Cranium */}
            <mesh position={[0, 0.11, 0]} castShadow receiveShadow userData={headTag}>
              <sphereGeometry args={[0.108, 18, 16]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.62} />
            </mesh>
            {/* Deterministic / Configured Hairstyle */}
            <ActorHairMesh
              style={hairStyle}
              hairColor={actor.hairColor}
              accentColor={effectiveKit.accent}
              headTag={headTag}
            />
            {/* Facial Nose/Brow Orientation Cue (+X) */}
            <mesh position={[0.104, 0.1, 0]} castShadow userData={headTag}>
              <boxGeometry args={[0.025, 0.032, 0.026]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.62} />
            </mesh>
            {/* Brow / Eye Visor Band for Unmistakable Gaze Orientation */}
            <mesh position={[0.09, 0.125, 0]} userData={headTag}>
              <boxGeometry args={[0.025, 0.014, 0.11]} />
              <meshStandardMaterial color={actor.hairColor} roughness={0.7} />
            </mesh>
            {/* Ears */}
            <mesh position={[0, 0.105, -0.104]} userData={headTag}>
              <sphereGeometry args={[0.022, 8, 8]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
            </mesh>
            <mesh position={[0, 0.105, 0.104]} userData={headTag}>
              <sphereGeometry args={[0.022, 8, 8]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
            </mesh>

            {saotVisible && (
              <mesh position={[0, 0.12, 0]} userData={ignoreTag}>
                <sphereGeometry args={[0.045, 12, 12]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.75}
                />
              </mesh>
            )}
          </group>

          {/* Left Arm (-Z) */}
          <group ref={leftShoulderRef} position={[0, 0.44, -0.21]}>
            <mesh castShadow userData={makeTag('Left Shoulder')}>
              <sphereGeometry args={[0.062, 12, 12]} />
              <meshStandardMaterial color={sleeveColor} roughness={0.7} />
            </mesh>
            {/* Sleeve */}
            <mesh position={[0, -0.08, 0]} castShadow userData={makeTag('Left Arm')}>
              <cylinderGeometry args={[0.056, 0.052, 0.16, 12]} />
              <meshStandardMaterial color={sleeveColor} roughness={0.7} />
            </mesh>
            {/* Upper Arm */}
            <mesh position={[0, -0.21, 0]} castShadow userData={makeTag('Left Arm')}>
              <cylinderGeometry args={[0.046, 0.042, 0.13, 12]} />
              <meshStandardMaterial
                color={isKeeper ? sleeveColor : actor.skinTone}
                roughness={0.68}
              />
            </mesh>

            {/* Captain Armband Around Left Upper Arm */}
            {actor.isCaptain && !isOfficial && (
              <group position={[0, -0.175, 0]} userData={makeTag('Left Arm')}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.049, 0.048, 0.052, 14]} />
                  <meshStandardMaterial color={armbandColor} roughness={0.48} />
                </mesh>
                {/* Contrasting Center Stripe */}
                <mesh>
                  <cylinderGeometry args={[0.05, 0.049, 0.014, 14]} />
                  <meshStandardMaterial color={armbandStripeColor} roughness={0.4} />
                </mesh>
                {/* High-Contrast Captain 'C' Emblem Bar on Outer Arm */}
                <mesh position={[0, 0, -0.049]}>
                  <boxGeometry args={[0.022, 0.032, 0.008]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.4} />
                </mesh>
              </group>
            )}

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.036, 10, 10]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.7}
                  />
                </mesh>
                <mesh position={[0, -0.14, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.28, 8]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.55}
                  />
                </mesh>
              </group>
            )}

            {/* Left Elbow & Forearm */}
            <group ref={leftElbowRef} position={[0, -0.28, 0]}>
              <mesh castShadow userData={makeTag('Left Arm')}>
                <sphereGeometry args={[0.042, 10, 10]} />
                <meshStandardMaterial
                  color={isKeeper ? sleeveColor : actor.skinTone}
                  roughness={0.68}
                />
              </mesh>
              <mesh position={[0, -0.12, 0]} castShadow userData={makeTag('Left Forearm')}>
                <cylinderGeometry args={[0.04, 0.032, 0.24, 12]} />
                <meshStandardMaterial
                  color={isKeeper ? sleeveColor : actor.skinTone}
                  roughness={0.68}
                />
              </mesh>
              {/* Left Hand / GK Glove */}
              <mesh position={[0.01, -0.26, 0]} castShadow userData={makeTag('Left Hand')}>
                <boxGeometry
                  args={isKeeper ? [0.095, 0.11, 0.068] : [0.062, 0.085, 0.044]}
                />
                <meshStandardMaterial
                  color={isKeeper ? gloveColor : actor.skinTone}
                  roughness={isKeeper ? 0.55 : 0.65}
                />
              </mesh>

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.6}
                    />
                  </mesh>
                  <mesh position={[0, -0.13, 0]}>
                    <cylinderGeometry args={[0.011, 0.011, 0.26, 8]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.5}
                    />
                  </mesh>
                  <mesh position={[0, -0.26, 0]}>
                    <sphereGeometry args={[0.028, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.6}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>

          {/* Right Arm (+Z) */}
          <group ref={rightShoulderRef} position={[0, 0.44, 0.21]}>
            <mesh castShadow userData={makeTag('Right Shoulder')}>
              <sphereGeometry args={[0.062, 12, 12]} />
              <meshStandardMaterial color={sleeveColor} roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.08, 0]} castShadow userData={makeTag('Right Arm')}>
              <cylinderGeometry args={[0.056, 0.052, 0.16, 12]} />
              <meshStandardMaterial color={sleeveColor} roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.21, 0]} castShadow userData={makeTag('Right Arm')}>
              <cylinderGeometry args={[0.046, 0.042, 0.13, 12]} />
              <meshStandardMaterial
                color={isKeeper ? sleeveColor : actor.skinTone}
                roughness={0.68}
              />
            </mesh>

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.036, 10, 10]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.7}
                  />
                </mesh>
                <mesh position={[0, -0.14, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.28, 8]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.55}
                  />
                </mesh>
              </group>
            )}

            {/* Right Elbow & Forearm */}
            <group ref={rightElbowRef} position={[0, -0.28, 0]}>
              <mesh castShadow userData={makeTag('Right Arm')}>
                <sphereGeometry args={[0.042, 10, 10]} />
                <meshStandardMaterial
                  color={isKeeper ? sleeveColor : actor.skinTone}
                  roughness={0.68}
                />
              </mesh>
              <mesh position={[0, -0.12, 0]} castShadow userData={makeTag('Right Forearm')}>
                <cylinderGeometry args={[0.04, 0.032, 0.24, 12]} />
                <meshStandardMaterial
                  color={isKeeper ? sleeveColor : actor.skinTone}
                  roughness={0.68}
                />
              </mesh>
              {/* Right Hand / GK Glove */}
              <mesh position={[0.01, -0.26, 0]} castShadow userData={makeTag('Right Hand')}>
                <boxGeometry
                  args={isKeeper ? [0.095, 0.11, 0.068] : [0.062, 0.085, 0.044]}
                />
                <meshStandardMaterial
                  color={isKeeper ? gloveColor : actor.skinTone}
                  roughness={isKeeper ? 0.55 : 0.65}
                />
              </mesh>

              {/* Referee Disciplinary Yellow / Red Card Held in Right Hand */}
              {isReferee && (
                <mesh
                  ref={refCardRef}
                  visible={false}
                  position={[0.012, -0.34, 0]}
                  rotation={[0, Math.PI * 0.25, 0]}
                  castShadow
                  userData={ignoreTag}
                >
                  <boxGeometry args={[0.09, 0.128, 0.01]} />
                  <meshStandardMaterial
                    color={refCardColor}
                    emissive={refCardColor}
                    emissiveIntensity={0.42}
                    roughness={0.32}
                  />
                </mesh>
              )}

              {/* Assistant Referee Flag */}
              {isAssistant && (
                <group position={[0.03, -0.28, 0]} rotation={[0, 0, Math.PI * 0.45]}>
                  <mesh position={[0, -0.22, 0]} castShadow>
                    <cylinderGeometry args={[0.01, 0.01, 0.46, 8]} />
                    <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
                  </mesh>
                  <mesh position={[0.14, -0.35, 0]} castShadow>
                    <boxGeometry args={[0.28, 0.24, 0.012]} />
                    <meshStandardMaterial
                      color="#facc15"
                      emissive="#f59e0b"
                      emissiveIntensity={0.2}
                    />
                  </mesh>
                  <mesh position={[0.21, -0.41, 0]} castShadow>
                    <boxGeometry args={[0.14, 0.12, 0.014]} />
                    <meshStandardMaterial color="#ef4444" />
                  </mesh>
                </group>
              )}

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.6}
                    />
                  </mesh>
                  <mesh position={[0, -0.13, 0]}>
                    <cylinderGeometry args={[0.011, 0.011, 0.26, 8]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.5}
                    />
                  </mesh>
                  <mesh position={[0, -0.26, 0]}>
                    <sphereGeometry args={[0.028, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.6}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Left Leg (-Z) */}
        <group ref={leftHipRef} position={[0, 0, -0.11]}>
          {/* Shorts Leg */}
          <mesh position={[0, -0.11, 0]} castShadow receiveShadow userData={makeTag('Left Thigh')}>
            <cylinderGeometry args={[0.095, 0.082, 0.23, 14]} />
            <meshStandardMaterial color={effectiveKit.shorts} roughness={0.75} />
          </mesh>
          {/* Bare Thigh */}
          <mesh position={[0, -0.31, 0]} castShadow receiveShadow userData={makeTag('Left Thigh')}>
            <cylinderGeometry args={[0.072, 0.058, 0.21, 14]} />
            <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
          </mesh>

          {saotVisible && (
            <group userData={ignoreTag}>
              <mesh>
                <sphereGeometry args={[0.036, 10, 10]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.65}
                />
              </mesh>
              <mesh position={[0, -0.21, 0]}>
                <cylinderGeometry args={[0.013, 0.013, 0.42, 8]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.55}
                />
              </mesh>
            </group>
          )}

          {/* Left Knee & Shin */}
          <group ref={leftKneeRef} position={[0, -0.42, 0]}>
            <mesh castShadow userData={makeTag('Left Knee')}>
              <sphereGeometry args={[0.058, 12, 12]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
            </mesh>
            {/* Upper Calf Skin */}
            <mesh position={[0, -0.04, 0]} castShadow userData={makeTag('Left Shin')}>
              <cylinderGeometry args={[0.056, 0.054, 0.08, 12]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
            </mesh>
            {/* Sock Accent Band */}
            <mesh position={[0, -0.09, 0]} castShadow userData={makeTag('Left Shin')}>
              <cylinderGeometry args={[0.058, 0.056, 0.045, 14]} />
              <meshStandardMaterial color={effectiveKit.accent} roughness={0.78} />
            </mesh>
            {/* Team Sock */}
            <mesh position={[0, -0.25, 0]} castShadow receiveShadow userData={makeTag('Left Shin')}>
              <cylinderGeometry args={[0.056, 0.042, 0.3, 14]} />
              <meshStandardMaterial color={effectiveKit.socks} roughness={0.8} />
            </mesh>

            {/* Curved Molded Shin-Pad Contour & Sock Tape Bands */}
            {showShinPads && (
              <group userData={makeTag('Left Shin')}>
                <mesh
                  position={[0.024, -0.23, 0]}
                  scale={[0.58, 1, 0.85]}
                  castShadow
                  receiveShadow
                >
                  <cylinderGeometry args={[0.043, 0.033, 0.2, 10]} />
                  <meshStandardMaterial color={effectiveKit.socks} roughness={0.72} />
                </mesh>
                {/* Upper & Lower Sock Tape Bands */}
                <mesh position={[0, -0.135, 0]}>
                  <cylinderGeometry args={[0.057, 0.055, 0.02, 14]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.74} />
                </mesh>
                <mesh position={[0, -0.365, 0]}>
                  <cylinderGeometry args={[0.046, 0.044, 0.022, 14]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.74} />
                </mesh>
              </group>
            )}

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.034, 10, 10]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.65}
                  />
                </mesh>
                <mesh position={[0, -0.21, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.55}
                  />
                </mesh>
              </group>
            )}

            {/* Left Ankle & Football Boot */}
            <group ref={leftAnkleRef} position={[0, -0.42, 0]}>
              <mesh castShadow userData={makeTag('Left Boot')}>
                <sphereGeometry args={[0.043, 10, 10]} />
                <meshStandardMaterial color={effectiveKit.socks} roughness={0.8} />
              </mesh>
              {/* Boot Heel / Midfoot */}
              <mesh
                position={[0.025, -0.032, 0]}
                castShadow
                receiveShadow
                userData={makeTag('Left Boot')}
              >
                <boxGeometry args={[0.13, 0.068, 0.086]} />
                <meshStandardMaterial color={actor.bootColor} roughness={0.38} metalness={0.12} />
              </mesh>
              {/* Elongated Toe Box */}
              <mesh
                position={[0.11, -0.04, 0]}
                castShadow
                receiveShadow
                userData={makeTag('Left Boot')}
              >
                <boxGeometry args={[0.1, 0.05, 0.078]} />
                <meshStandardMaterial color={actor.bootColor} roughness={0.38} metalness={0.12} />
              </mesh>
              {/* Contrasting Soleplate & Visible Studs */}
              <mesh position={[0.062, -0.068, 0]} castShadow userData={makeTag('Left Boot')}>
                <boxGeometry args={[0.21, 0.014, 0.082]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.35} metalness={0.3} />
              </mesh>
              {([-0.02, 0.05, 0.12] as const).map((sx, sIdx) => (
                <React.Fragment key={`ls_${sIdx}`}>
                  <mesh position={[sx, -0.078, -0.026]} userData={makeTag('Left Boot')}>
                    <cylinderGeometry args={[0.007, 0.005, 0.014, 6]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.25} />
                  </mesh>
                  <mesh position={[sx, -0.078, 0.026]} userData={makeTag('Left Boot')}>
                    <cylinderGeometry args={[0.007, 0.005, 0.014, 6]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.25} />
                  </mesh>
                </React.Fragment>
              ))}

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.65}
                    />
                  </mesh>
                  <mesh position={[0.14, -0.04, 0]}>
                    <sphereGeometry args={[0.032, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.85}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Right Leg (+Z) */}
        <group ref={rightHipRef} position={[0, 0, 0.11]}>
          <mesh
            position={[0, -0.11, 0]}
            castShadow
            receiveShadow
            userData={makeTag('Right Thigh')}
          >
            <cylinderGeometry args={[0.095, 0.082, 0.23, 14]} />
            <meshStandardMaterial color={effectiveKit.shorts} roughness={0.75} />
          </mesh>

          {/* Dynamic Printed Shorts Number Badge on Front-Right Thigh */}
          {shortsNumberTexture && (
            <group position={[0.087, -0.148, 0.025]} rotation={[0, Math.PI * 0.5 - 0.28, 0]}>
              <mesh rotation={[-0.056, 0, 0]} userData={makeTag('Right Thigh')}>
                <planeGeometry args={[0.068, 0.068]} />
                <meshStandardMaterial
                  map={shortsNumberTexture}
                  roughness={0.68}
                  polygonOffset
                  polygonOffsetFactor={-1}
                />
              </mesh>
            </group>
          )}

          <mesh
            position={[0, -0.31, 0]}
            castShadow
            receiveShadow
            userData={makeTag('Right Thigh')}
          >
            <cylinderGeometry args={[0.072, 0.058, 0.21, 14]} />
            <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
          </mesh>

          {saotVisible && (
            <group userData={ignoreTag}>
              <mesh>
                <sphereGeometry args={[0.036, 10, 10]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.65}
                />
              </mesh>
              <mesh position={[0, -0.21, 0]}>
                <cylinderGeometry args={[0.013, 0.013, 0.42, 8]} />
                <meshStandardMaterial
                  color={saotColor}
                  emissive={saotColor}
                  emissiveIntensity={1.55}
                />
              </mesh>
            </group>
          )}

          {/* Right Knee & Shin */}
          <group ref={rightKneeRef} position={[0, -0.42, 0]}>
            <mesh castShadow userData={makeTag('Right Knee')}>
              <sphereGeometry args={[0.058, 12, 12]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
            </mesh>
            <mesh position={[0, -0.04, 0]} castShadow userData={makeTag('Right Shin')}>
              <cylinderGeometry args={[0.056, 0.054, 0.08, 12]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
            </mesh>
            <mesh position={[0, -0.09, 0]} castShadow userData={makeTag('Right Shin')}>
              <cylinderGeometry args={[0.058, 0.056, 0.045, 14]} />
              <meshStandardMaterial color={effectiveKit.accent} roughness={0.78} />
            </mesh>
            <mesh
              position={[0, -0.25, 0]}
              castShadow
              receiveShadow
              userData={makeTag('Right Shin')}
            >
              <cylinderGeometry args={[0.056, 0.042, 0.3, 14]} />
              <meshStandardMaterial color={effectiveKit.socks} roughness={0.8} />
            </mesh>

            {/* Curved Molded Shin-Pad Contour & Sock Tape Bands */}
            {showShinPads && (
              <group userData={makeTag('Right Shin')}>
                <mesh
                  position={[0.024, -0.23, 0]}
                  scale={[0.58, 1, 0.85]}
                  castShadow
                  receiveShadow
                >
                  <cylinderGeometry args={[0.043, 0.033, 0.2, 10]} />
                  <meshStandardMaterial color={effectiveKit.socks} roughness={0.72} />
                </mesh>
                {/* Upper & Lower Sock Tape Bands */}
                <mesh position={[0, -0.135, 0]}>
                  <cylinderGeometry args={[0.057, 0.055, 0.02, 14]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.74} />
                </mesh>
                <mesh position={[0, -0.365, 0]}>
                  <cylinderGeometry args={[0.046, 0.044, 0.022, 14]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.74} />
                </mesh>
              </group>
            )}

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.034, 10, 10]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.65}
                  />
                </mesh>
                <mesh position={[0, -0.21, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
                  <meshStandardMaterial
                    color={saotColor}
                    emissive={saotColor}
                    emissiveIntensity={1.55}
                  />
                </mesh>
              </group>
            )}

            {/* Right Ankle & Football Boot */}
            <group ref={rightAnkleRef} position={[0, -0.42, 0]}>
              <mesh castShadow userData={makeTag('Right Boot')}>
                <sphereGeometry args={[0.043, 10, 10]} />
                <meshStandardMaterial color={effectiveKit.socks} roughness={0.8} />
              </mesh>
              <mesh
                position={[0.025, -0.032, 0]}
                castShadow
                receiveShadow
                userData={makeTag('Right Boot')}
              >
                <boxGeometry args={[0.13, 0.068, 0.086]} />
                <meshStandardMaterial color={actor.bootColor} roughness={0.38} metalness={0.12} />
              </mesh>
              <mesh
                position={[0.11, -0.04, 0]}
                castShadow
                receiveShadow
                userData={makeTag('Right Boot')}
              >
                <boxGeometry args={[0.1, 0.05, 0.078]} />
                <meshStandardMaterial color={actor.bootColor} roughness={0.38} metalness={0.12} />
              </mesh>
              <mesh position={[0.062, -0.068, 0]} castShadow userData={makeTag('Right Boot')}>
                <boxGeometry args={[0.21, 0.014, 0.082]} />
                <meshStandardMaterial color="#f8fafc" roughness={0.35} metalness={0.3} />
              </mesh>
              {([-0.02, 0.05, 0.12] as const).map((sx, sIdx) => (
                <React.Fragment key={`rs_${sIdx}`}>
                  <mesh position={[sx, -0.078, -0.026]} userData={makeTag('Right Boot')}>
                    <cylinderGeometry args={[0.007, 0.005, 0.014, 6]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.25} />
                  </mesh>
                  <mesh position={[sx, -0.078, 0.026]} userData={makeTag('Right Boot')}>
                    <cylinderGeometry args={[0.007, 0.005, 0.014, 6]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.25} />
                  </mesh>
                </React.Fragment>
              ))}

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.65}
                    />
                  </mesh>
                  <mesh position={[0.14, -0.04, 0]}>
                    <sphereGeometry args={[0.032, 10, 10]} />
                    <meshStandardMaterial
                      color={saotColor}
                      emissive={saotColor}
                      emissiveIntensity={1.85}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};
