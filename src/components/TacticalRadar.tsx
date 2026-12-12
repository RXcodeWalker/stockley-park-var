import React, { MutableRefObject, useEffect, useRef } from 'react';
import { Compass, X } from 'lucide-react';
import { evaluateActorPose, evaluateBallState } from '../engine/poseInterpolator';
import { PlaybackRefState } from '../types/ui';
import { CameraId, CameraPreset, PITCH, VarIncident } from '../types/var';

export interface TacticalRadarProps {
  incident: VarIncident;
  activeCameraId: CameraId;
  playbackRef: MutableRefObject<PlaybackRefState>;
  currentFrame: number;
  onClose?: () => void;
}

const RADAR_WIDTH = 220;
const RADAR_HEIGHT = 144;
const PAD_X = 8;
const PAD_Y = 6;
const PITCH_W = RADAR_WIDTH - PAD_X * 2;
const PITCH_H = RADAR_HEIGHT - PAD_Y * 2;

function toPxX(worldX: number): number {
  return PAD_X + ((worldX + PITCH.HALF_LENGTH) / PITCH.LENGTH) * PITCH_W;
}

function toPxY(worldZ: number): number {
  return PAD_Y + ((worldZ + PITCH.HALF_WIDTH) / PITCH.WIDTH) * PITCH_H;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

function findCameraPreset(incident: VarIncident, camId: CameraId): CameraPreset {
  return incident.cameras.find((c) => c.id === camId) ?? incident.cameras[0];
}

function drawPitchMarkings(ctx: CanvasRenderingContext2D): void {
  // Deep tactical base
  ctx.fillStyle = '#050a11';
  ctx.fillRect(0, 0, RADAR_WIDTH, RADAR_HEIGHT);

  // Subtle mowed turf stripes
  const stripeCount = 10;
  const stripeW = PITCH_W / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#071019' : '#091522';
    ctx.fillRect(PAD_X + i * stripeW, PAD_Y, stripeW, PITCH_H);
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
  ctx.lineWidth = 1;

  // Outer pitch boundary
  ctx.strokeRect(PAD_X, PAD_Y, PITCH_W, PITCH_H);

  // Halfway line
  const midX = toPxX(0);
  const midY = toPxY(0);
  ctx.beginPath();
  ctx.moveTo(midX, PAD_Y);
  ctx.lineTo(midX, PAD_Y + PITCH_H);
  ctx.stroke();

  // Center circle (r = 9.15m) & spot
  const circleRadiusPx = (9.15 / PITCH.LENGTH) * PITCH_W;
  ctx.beginPath();
  ctx.arc(midX, midY, circleRadiusPx, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
  ctx.beginPath();
  ctx.arc(midX, midY, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right Penalty Boxes, 6-yd Boxes, Penalty Spots, Goals, Arcs
  const rightBoxX = toPxX(PITCH.RIGHT_BOX_LINE_X);
  const leftBoxX = toPxX(-PITCH.RIGHT_BOX_LINE_X);
  const boxTopY = toPxY(-PITCH.RIGHT_BOX_HALF_Z);
  const boxBotY = toPxY(PITCH.RIGHT_BOX_HALF_Z);
  const boxH = boxBotY - boxTopY;

  ctx.strokeRect(
    toPxX(PITCH.LEFT_GOAL_LINE_X),
    boxTopY,
    leftBoxX - toPxX(PITCH.LEFT_GOAL_LINE_X),
    boxH
  );
  ctx.strokeRect(
    rightBoxX,
    boxTopY,
    toPxX(PITCH.RIGHT_GOAL_LINE_X) - rightBoxX,
    boxH
  );

  // 6-yard boxes
  const rightSixX = toPxX(PITCH.RIGHT_SIX_YARD_X);
  const leftSixX = toPxX(-PITCH.RIGHT_SIX_YARD_X);
  const sixTopY = toPxY(-PITCH.RIGHT_SIX_YARD_HALF_Z);
  const sixBotY = toPxY(PITCH.RIGHT_SIX_YARD_HALF_Z);
  const sixH = sixBotY - sixTopY;

  ctx.strokeRect(
    toPxX(PITCH.LEFT_GOAL_LINE_X),
    sixTopY,
    leftSixX - toPxX(PITCH.LEFT_GOAL_LINE_X),
    sixH
  );
  ctx.strokeRect(
    rightSixX,
    sixTopY,
    toPxX(PITCH.RIGHT_GOAL_LINE_X) - rightSixX,
    sixH
  );

  // Penalty spots & penalty arcs
  const leftSpotX = toPxX(-PITCH.RIGHT_PENALTY_SPOT_X);
  const rightSpotX = toPxX(PITCH.RIGHT_PENALTY_SPOT_X);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
  ctx.beginPath();
  ctx.arc(leftSpotX, midY, 1.2, 0, Math.PI * 2);
  ctx.arc(rightSpotX, midY, 1.2, 0, Math.PI * 2);
  ctx.fill();

  const arcSpan = Math.acos((PITCH.RIGHT_PENALTY_SPOT_X - PITCH.RIGHT_BOX_LINE_X) / 9.15);
  ctx.beginPath();
  ctx.arc(leftSpotX, midY, circleRadiusPx, -arcSpan, arcSpan);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(rightSpotX, midY, circleRadiusPx, Math.PI - arcSpan, Math.PI + arcSpan);
  ctx.stroke();

  // Goals
  const goalTopY = toPxY(-PITCH.GOAL_HALF_WIDTH);
  const goalBotY = toPxY(PITCH.GOAL_HALF_WIDTH);
  const goalH = goalBotY - goalTopY;
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
  ctx.strokeRect(toPxX(PITCH.LEFT_GOAL_LINE_X) - 3.5, goalTopY, 3.5, goalH);
  ctx.strokeRect(toPxX(PITCH.RIGHT_GOAL_LINE_X), goalTopY, 3.5, goalH);
}

function drawCameraFovCone(
  ctx: CanvasRenderingContext2D,
  preset: CameraPreset,
  ballPos: [number, number, number]
): void {
  const follow = preset.followBall ?? 0;
  const targetX = preset.targetPos[0] + (ballPos[0] - preset.targetPos[0]) * follow;
  const targetZ = preset.targetPos[2] + (ballPos[2] - preset.targetPos[2]) * follow;

  const camX = preset.basePos[0];
  const camZ = preset.basePos[2];
  const dx = targetX - camX;
  const dz = targetZ - camZ;
  const horizDist = Math.hypot(dx, dz);

  const camPxX = toPxX(camX);
  const camPxY = toPxY(camZ);
  const tgtPxX = toPxX(targetX);
  const tgtPxY = toPxY(targetZ);

  ctx.save();
  // Clip FOV cone cleanly to pitch canvas
  ctx.beginPath();
  ctx.rect(1, 1, RADAR_WIDTH - 2, RADAR_HEIGHT - 2);
  ctx.clip();

  if (horizDist < 3.0) {
    // Overhead / spider camera footprint
    const radiusM = Math.max(7, Math.min(20, preset.basePos[1] * Math.tan((preset.fov * Math.PI) / 360) * 1.35));
    const radiusPx = (radiusM / PITCH.LENGTH) * PITCH_W;
    const grad = ctx.createRadialGradient(tgtPxX, tgtPxY, 2, tgtPxX, tgtPxY, radiusPx);
    grad.addColorStop(0, 'rgba(0, 229, 255, 0.24)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0.04)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(tgtPxX, tgtPxY, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.65)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    const theta = Math.atan2(dz, dx);
    const halfFovH = Math.max(
      0.1,
      Math.min(0.68, Math.atan(Math.tan((preset.fov * Math.PI) / 360) * 1.45))
    );
    const coneLenM = Math.max(24, Math.min(82, horizDist * 1.65));

    const leftX = toPxX(camX + Math.cos(theta - halfFovH) * coneLenM);
    const leftY = toPxY(camZ + Math.sin(theta - halfFovH) * coneLenM);
    const rightX = toPxX(camX + Math.cos(theta + halfFovH) * coneLenM);
    const rightY = toPxY(camZ + Math.sin(theta + halfFovH) * coneLenM);
    const farCenterX = toPxX(camX + Math.cos(theta) * coneLenM);
    const farCenterY = toPxY(camZ + Math.sin(theta) * coneLenM);

    const grad = ctx.createLinearGradient(camPxX, camPxY, farCenterX, farCenterY);
    grad.addColorStop(0, 'rgba(0, 229, 255, 0.28)');
    grad.addColorStop(0.65, 'rgba(0, 229, 255, 0.12)');
    grad.addColorStop(1, 'rgba(0, 229, 255, 0.01)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(camPxX, camPxY);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();

    // Crisp FOV frustum edge rays
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.62)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(camPxX, camPxY);
    ctx.lineTo(leftX, leftY);
    ctx.moveTo(camPxX, camPxY);
    ctx.lineTo(rightX, rightY);
    ctx.stroke();

    // Subtle aim center ray
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.28)';
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(camPxX, camPxY);
    ctx.lineTo(tgtPxX, tgtPxY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Camera origin marker clamped inside visible radar area
  const clampedCamX = Math.max(5, Math.min(RADAR_WIDTH - 5, camPxX));
  const clampedCamY = Math.max(5, Math.min(RADAR_HEIGHT - 5, camPxY));
  ctx.fillStyle = '#06080d';
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(clampedCamX, clampedCamY, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export const TacticalRadar: React.FC<TacticalRadarProps> = ({
  incident,
  activeCameraId,
  playbackRef,
  currentFrame,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const currentFrameRef = useRef<number>(currentFrame);
  currentFrameRef.current = currentFrame;

  const activeCamera = findCameraPreset(incident, activeCameraId);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = RADAR_WIDTH * dpr;
    canvas.height = RADAR_HEIGHT * dpr;

    let rafId = 0;

    const renderFrame = (nowMs: number) => {
      const fps = incident.fps || 50;
      const pb = playbackRef.current;
      const timeSec = pb.isPlaying
        ? pb.timeSec
        : Math.abs(pb.frame - currentFrameRef.current) > 0.5
          ? currentFrameRef.current / fps
          : pb.timeSec;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Pitch lines
      drawPitchMarkings(ctx);

      // 2. Active camera FOV cone
      const ball = evaluateBallState(incident.ballKeyframes, timeSec);
      drawCameraFovCone(ctx, activeCamera, ball.pos);

      // 3. Ball path trail [t - 1.2s .. t]
      const trailSamples = 14;
      const trailStart = Math.max(0, timeSec - 1.2);
      if (timeSec > 0.02) {
        let prevX = 0;
        let prevY = 0;
        for (let i = 0; i <= trailSamples; i++) {
          const frac = i / trailSamples;
          const st = trailStart + (timeSec - trailStart) * frac;
          const bSample = evaluateBallState(incident.ballKeyframes, st);
          const bx = toPxX(bSample.pos[0]);
          const by = toPxY(bSample.pos[2]);
          if (i > 0) {
            ctx.strokeStyle = `rgba(0, 229, 255, ${(0.08 + frac * 0.72).toFixed(2)})`;
            ctx.lineWidth = 1 + frac * 0.8;
            ctx.beginPath();
            ctx.moveTo(prevX, prevY);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
          prevX = bx;
          prevY = by;
        }
      }

      // 4. Live players & officials
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.008);
      for (let i = 0; i < incident.actors.length; i++) {
        const actor = incident.actors[i];
        const pose = evaluateActorPose(actor, timeSec);
        const px = toPxX(pose.pos[0]);
        const py = toPxY(pose.pos[2]);

        const fill =
          actor.team === 'home'
            ? incident.homeTeam.kit.primary
            : actor.team === 'away'
              ? incident.awayTeam.kit.primary
              : '#ffb300';

        // Pulsing key-subject outer ring
        if (actor.isKeySubject) {
          ctx.strokeStyle = `rgba(0, 229, 255, ${(0.45 + pulse * 0.5).toFixed(2)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(px, py, 6.2 + pulse * 2.2, 0, Math.PI * 2);
          ctx.stroke();
        }

        const radius = actor.team === 'official' ? 3.4 : 4.5;
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#06080d';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp jersey number on players
        if (actor.team !== 'official') {
          ctx.fillStyle = isLightHex(fill) ? '#06080d' : '#ffffff';
          ctx.font = '700 6.5px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(actor.number), px, py + 0.4);
        }
      }

      // 5. Glowing white/cyan ball marker on top
      const ballPxX = toPxX(ball.pos[0]);
      const ballPxY = toPxY(ball.pos[2]);
      ctx.save();
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 7;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ballPxX, ballPxY, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [incident, activeCamera, playbackRef]);

  return (
    <div
      className="w-[224px] bg-[#06080d]/92 border border-[#1f2b3e] rounded-sm shadow-[0_8px_28px_rgba(0,0,0,0.75)] backdrop-blur-md overflow-hidden select-none"
      aria-label="Live 2D Tactical Pitch Radar"
    >
      {/* Sleek Tactical Radar Header */}
      <div className="h-5 px-2 bg-[#0d121c] border-b border-[#1f2b3e] flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          <Compass className="w-2.5 h-2.5 text-[#00e5ff] shrink-0" />
          <span className="font-mono text-[9px] font-bold tracking-wider text-cyan-300 truncate">
            2D RADAR · {activeCamera.code}
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide Tactical Radar"
            title="Hide Tactical Radar [M]"
            className="text-slate-400 hover:text-rose-300 transition-colors p-0.5"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        )}
      </div>

      {/* 220x144 Pitch Canvas */}
      <div className="p-0.5 flex items-center justify-center bg-[#06080d]">
        <canvas
          ref={canvasRef}
          style={{ width: `${RADAR_WIDTH}px`, height: `${RADAR_HEIGHT}px` }}
          className="block rounded-[1px]"
        />
      </div>

      {/* Compact Kit Legend Strip */}
      <div className="px-2 py-0.5 bg-[#0d121c]/90 border-t border-[#1f2b3e] flex items-center justify-between font-mono text-[8px] text-slate-300">
        <span className="flex items-center gap-1">
          <span
            className="w-1.5 h-1.5 rounded-full border border-white/25"
            style={{ backgroundColor: incident.homeTeam.kit.primary }}
          />
          {incident.homeTeam.code}
        </span>
        <span className="flex items-center gap-1">
          <span
            className="w-1.5 h-1.5 rounded-full border border-white/25"
            style={{ backgroundColor: incident.awayTeam.kit.primary }}
          />
          {incident.awayTeam.code}
        </span>
        <span className="flex items-center gap-1 text-[#00e5ff]">
          <span className="w-2 h-1 bg-[#00e5ff]/40 border border-[#00e5ff]" />
          FOV
        </span>
      </div>
    </div>
  );
};

export default TacticalRadar;
