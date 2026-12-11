import React, { MutableRefObject, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { evaluateActorPose } from '../engine/poseInterpolator';
import { PlaybackRefState } from '../types/ui';
import { ActorConfig, KitStyle } from '../types/var';
import { createJerseyTexture } from './textures';

export interface PlayerRigProps {
  actor: ActorConfig;
  homeKit: KitStyle;
  awayKit: KitStyle;
  playbackRef: MutableRefObject<PlaybackRefState>;
  saotEnabled: boolean;
  showKeySubjectRing?: boolean;
}

const REFEREE_KIT: KitStyle = {
  primary: '#151a24',
  secondary: '#263042',
  shorts: '#0f131a',
  socks: '#151a24',
  accent: '#38bdf8',
  pattern: 'solid',
};

function resolveActorKit(actor: ActorConfig, homeKit: KitStyle, awayKit: KitStyle): KitStyle {
  if (actor.team === 'official') {
    return REFEREE_KIT;
  }
  const teamKit = actor.team === 'home' ? homeKit : awayKit;
  if (actor.role === 'goalkeeper') {
    // Give keeper a distinct high-vis kit that contrasts the outfield team kit
    const primaryLower = teamKit.primary.toLowerCase();
    const isGreenish = primaryLower.includes('16') || primaryLower.includes('22') || primaryLower.includes('84') || primaryLower.includes('a3');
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

export const PlayerRig: React.FC<PlayerRigProps> = ({
  actor,
  homeKit,
  awayKit,
  playbackRef,
  saotEnabled,
  showKeySubjectRing = false,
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

  // Per-body-part raycast metadata
  const makeTag = (bodyPart: string) => ({
    actorId: actor.id,
    actorName: isOfficial ? actor.name : `#${actor.number} ${actor.name}`,
    actorTeam: actor.team,
    bodyPart,
  });

  const ignoreTag = useMemo(() => ({ ignoreCalibrationRaycast: true }), []);

  useFrame(({ clock }) => {
    const pose = evaluateActorPose(actor, playbackRef.current.timeSec);
    const j = pose.joints;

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
      leftShoulderRef.current.rotation.set(j.leftShoulderRoll, 0, j.leftShoulderPitch);
    }
    if (leftElbowRef.current) {
      leftElbowRef.current.rotation.set(0, 0, -j.leftElbowPitch);
    }

    // Right Arm (+Z)
    if (rightShoulderRef.current) {
      rightShoulderRef.current.rotation.order = 'ZXY';
      rightShoulderRef.current.rotation.set(j.rightShoulderRoll, 0, j.rightShoulderPitch);
    }
    if (rightElbowRef.current) {
      rightElbowRef.current.rotation.set(0, 0, -j.rightElbowPitch);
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
          <mesh position={[0, 0.50, 0]} castShadow userData={makeTag('Head')}>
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
            <mesh position={[0, 0.11, 0]} castShadow receiveShadow userData={makeTag('Head')}>
              <sphereGeometry args={[0.108, 18, 16]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.62} />
            </mesh>
            {/* Sculpted Hair Cap */}
            <mesh position={[-0.015, 0.138, 0]} castShadow userData={makeTag('Head')}>
              <sphereGeometry args={[0.106, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
              <meshStandardMaterial color={actor.hairColor} roughness={0.82} />
            </mesh>
            {/* Facial Nose/Brow Orientation Cue (+X) */}
            <mesh position={[0.104, 0.10, 0]} castShadow userData={makeTag('Head')}>
              <boxGeometry args={[0.025, 0.032, 0.026]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.62} />
            </mesh>
            {/* Brow / Eye Visor Band for Unmistakable Gaze Orientation */}
            <mesh position={[0.09, 0.125, 0]} userData={makeTag('Head')}>
              <boxGeometry args={[0.025, 0.014, 0.11]} />
              <meshStandardMaterial color={actor.hairColor} roughness={0.7} />
            </mesh>
            {/* Ears */}
            <mesh position={[0, 0.105, -0.104]} userData={makeTag('Head')}>
              <sphereGeometry args={[0.022, 8, 8]} />
              <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
            </mesh>
            <mesh position={[0, 0.105, 0.104]} userData={makeTag('Head')}>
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

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.036, 10, 10]} />
                  <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.7} />
                </mesh>
                <mesh position={[0, -0.14, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.28, 8]} />
                  <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.55} />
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
                <boxGeometry args={isKeeper ? [0.095, 0.11, 0.068] : [0.062, 0.085, 0.044]} />
                <meshStandardMaterial
                  color={isKeeper ? gloveColor : actor.skinTone}
                  roughness={isKeeper ? 0.55 : 0.65}
                />
              </mesh>

              {saotVisible && (
                <group userData={ignoreTag}>
                  <mesh>
                    <sphereGeometry args={[0.03, 10, 10]} />
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.6} />
                  </mesh>
                  <mesh position={[0, -0.13, 0]}>
                    <cylinderGeometry args={[0.011, 0.011, 0.26, 8]} />
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.5} />
                  </mesh>
                  <mesh position={[0, -0.26, 0]}>
                    <sphereGeometry args={[0.028, 10, 10]} />
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.6} />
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
                  <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.7} />
                </mesh>
                <mesh position={[0, -0.14, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.28, 8]} />
                  <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.55} />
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
                <boxGeometry args={isKeeper ? [0.095, 0.11, 0.068] : [0.062, 0.085, 0.044]} />
                <meshStandardMaterial
                  color={isKeeper ? gloveColor : actor.skinTone}
                  roughness={isKeeper ? 0.55 : 0.65}
                />
              </mesh>

              {/* Assistant Referee Flag */}
              {isAssistant && (
                <group position={[0.03, -0.28, 0]} rotation={[0, 0, Math.PI * 0.45]}>
                  <mesh position={[0, -0.22, 0]} castShadow>
                    <cylinderGeometry args={[0.01, 0.01, 0.46, 8]} />
                    <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
                  </mesh>
                  <mesh position={[0.14, -0.35, 0]} castShadow>
                    <boxGeometry args={[0.28, 0.24, 0.012]} />
                    <meshStandardMaterial color="#facc15" emissive="#f59e0b" emissiveIntensity={0.2} />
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
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.6} />
                  </mesh>
                  <mesh position={[0, -0.13, 0]}>
                    <cylinderGeometry args={[0.011, 0.011, 0.26, 8]} />
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.5} />
                  </mesh>
                  <mesh position={[0, -0.26, 0]}>
                    <sphereGeometry args={[0.028, 10, 10]} />
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.6} />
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
                <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.65} />
              </mesh>
              <mesh position={[0, -0.21, 0]}>
                <cylinderGeometry args={[0.013, 0.013, 0.42, 8]} />
                <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.55} />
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
              <cylinderGeometry args={[0.056, 0.042, 0.30, 14]} />
              <meshStandardMaterial color={effectiveKit.socks} roughness={0.8} />
            </mesh>

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.034, 10, 10]} />
                  <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.65} />
                </mesh>
                <mesh position={[0, -0.21, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
                  <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.55} />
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
              <mesh position={[0.025, -0.032, 0]} castShadow receiveShadow userData={makeTag('Left Boot')}>
                <boxGeometry args={[0.13, 0.068, 0.086]} />
                <meshStandardMaterial color={actor.bootColor} roughness={0.38} metalness={0.12} />
              </mesh>
              {/* Elongated Toe Box */}
              <mesh position={[0.11, -0.04, 0]} castShadow receiveShadow userData={makeTag('Left Boot')}>
                <boxGeometry args={[0.10, 0.05, 0.078]} />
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
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.65} />
                  </mesh>
                  <mesh position={[0.14, -0.04, 0]}>
                    <sphereGeometry args={[0.032, 10, 10]} />
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.85} />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Right Leg (+Z) */}
        <group ref={rightHipRef} position={[0, 0, 0.11]}>
          <mesh position={[0, -0.11, 0]} castShadow receiveShadow userData={makeTag('Right Thigh')}>
            <cylinderGeometry args={[0.095, 0.082, 0.23, 14]} />
            <meshStandardMaterial color={effectiveKit.shorts} roughness={0.75} />
          </mesh>
          <mesh position={[0, -0.31, 0]} castShadow receiveShadow userData={makeTag('Right Thigh')}>
            <cylinderGeometry args={[0.072, 0.058, 0.21, 14]} />
            <meshStandardMaterial color={actor.skinTone} roughness={0.65} />
          </mesh>

          {saotVisible && (
            <group userData={ignoreTag}>
              <mesh>
                <sphereGeometry args={[0.036, 10, 10]} />
                <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.65} />
              </mesh>
              <mesh position={[0, -0.21, 0]}>
                <cylinderGeometry args={[0.013, 0.013, 0.42, 8]} />
                <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.55} />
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
            <mesh position={[0, -0.25, 0]} castShadow receiveShadow userData={makeTag('Right Shin')}>
              <cylinderGeometry args={[0.056, 0.042, 0.30, 14]} />
              <meshStandardMaterial color={effectiveKit.socks} roughness={0.8} />
            </mesh>

            {saotVisible && (
              <group userData={ignoreTag}>
                <mesh>
                  <sphereGeometry args={[0.034, 10, 10]} />
                  <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.65} />
                </mesh>
                <mesh position={[0, -0.21, 0]}>
                  <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
                  <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.55} />
                </mesh>
              </group>
            )}

            {/* Right Ankle & Football Boot */}
            <group ref={rightAnkleRef} position={[0, -0.42, 0]}>
              <mesh castShadow userData={makeTag('Right Boot')}>
                <sphereGeometry args={[0.043, 10, 10]} />
                <meshStandardMaterial color={effectiveKit.socks} roughness={0.8} />
              </mesh>
              <mesh position={[0.025, -0.032, 0]} castShadow receiveShadow userData={makeTag('Right Boot')}>
                <boxGeometry args={[0.13, 0.068, 0.086]} />
                <meshStandardMaterial color={actor.bootColor} roughness={0.38} metalness={0.12} />
              </mesh>
              <mesh position={[0.11, -0.04, 0]} castShadow receiveShadow userData={makeTag('Right Boot')}>
                <boxGeometry args={[0.10, 0.05, 0.078]} />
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
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.65} />
                  </mesh>
                  <mesh position={[0.14, -0.04, 0]}>
                    <sphereGeometry args={[0.032, 10, 10]} />
                    <meshStandardMaterial color={saotColor} emissive={saotColor} emissiveIntensity={1.85} />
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
