import {
  CalibrationState,
  EvaluatedVerdict,
  InspectionTelemetry,
  RulingOption,
  SocialPostTemplate,
  VarIncident,
} from '../types/var';

export function evaluateVarDecision(
  incident: VarIncident,
  selectedRuling: RulingOption,
  telemetry: InspectionTelemetry,
  calibration: CalibrationState
): EvaluatedVerdict {
  const truth = incident.groundTruth;
  const isDecisionCorrect = selectedRuling.id === truth.correctRulingId;
  const isProtocolOptimal =
    isDecisionCorrect && selectedRuling.actionType === truth.preferredActionType;

  // 1. Evaluate Process Checklist
  const processChecklist: { label: string; passed: boolean; note: string }[] = [];
  let processPoints = 0;

  // Multi-angle verification
  const visitedKeyCam = truth.keyCameraIds.some((id) =>
    telemetry.camerasVisited.includes(id)
  );
  const multiAnglePassed = telemetry.camerasVisited.length >= 2 && visitedKeyCam;
  processChecklist.push({
    label: 'Multi-Angle Inspection',
    passed: multiAnglePassed,
    note: multiAnglePassed
      ? `Checked ${telemetry.camerasVisited.length} feeds including key decisive angle.`
      : `Checked ${telemetry.camerasVisited.length} feed(s). Crucial angle (${truth.keyCameraIds.join(' / ')}) missed or single-angle only.`,
  });
  if (multiAnglePassed) processPoints += 30;
  else if (telemetry.camerasVisited.length >= 2) processPoints += 15;

  // Speed discipline
  let speedPassed = false;
  let speedNote = '';
  if (truth.needsRealTimeCheck) {
    speedPassed = telemetry.usedRealTime && telemetry.usedSlowMo;
    speedNote = speedPassed
      ? 'Verified both 1.0x real-time intensity AND slow-mo contact point (IFAB Gold Standard).'
      : 'Disciplinary intensity calls require BOTH 1.0x real-time speed AND slow-mo frame verification.';
  } else {
    speedPassed = telemetry.usedSlowMo || telemetry.usedFrameStep;
    speedNote = speedPassed
      ? 'Used frame-by-frame / slow-motion scrubbing to isolate point of contact.'
      : 'Did not inspect frame-by-frame or slow-mo replay before ruling.';
  }
  processChecklist.push({
    label: truth.needsRealTimeCheck
      ? '1.0x Intensity + Slow-Mo Protocol'
      : 'Frame-Accurate Scrubbing',
    passed: speedPassed,
    note: speedNote,
  });
  if (speedPassed) processPoints += 25;

  // Precision calibration / tool check
  let calibrationAccuracyCm: number | null = null;
  let toolPassed = true;
  let toolNote = 'Visual confirmation completed cleanly.';

  if (truth.offsideTruth) {
    const kickDelta =
      calibration.kickFrame !== null && truth.kickFrame !== undefined
        ? Math.abs(calibration.kickFrame - truth.kickFrame)
        : 99;
    const hasBothLines =
      calibration.defenderLineX !== null && calibration.attackerLineX !== null;

    if (hasBothLines && calibration.defenderLineX !== null && calibration.attackerLineX !== null) {
      const defErr = Math.abs(calibration.defenderLineX - truth.offsideTruth.defenderLineX) * 100;
      const attErr = Math.abs(calibration.attackerLineX - truth.offsideTruth.attackerLineX) * 100;
      calibrationAccuracyCm = Math.round((defErr + attErr) * 0.5 * 10) / 10;
      toolPassed = kickDelta <= 3 && calibrationAccuracyCm <= 18;
      toolNote =
        kickDelta <= 3
          ? `Kick point frame Δ=${kickDelta}f; line calibration error ~${calibrationAccuracyCm} cm.`
          : `Kick point frame off by ${kickDelta} frames (target frame ${truth.kickFrame}); line error ${calibrationAccuracyCm} cm.`;
    } else if (calibration.saotEnabled) {
      toolPassed = true;
      toolNote = 'Verified using 3D Semi-Automated Offside (SAOT) projection.';
    } else {
      toolPassed = false;
      toolNote = 'Did not calibrate 3D offside lines or SAOT skeleton before confirming.';
    }
    processChecklist.push({
      label: 'Offside Line & Kick-Point Calibration',
      passed: toolPassed,
      note: toolNote,
    });
    if (toolPassed) processPoints += 25;
    else if (hasBothLines) processPoints += 12;
  } else if (incident.toolsEnabled.boxLineLaser || incident.toolsEnabled.goalBylineLaser) {
    toolPassed = telemetry.usedLineOrOffsideTool || telemetry.usedZoom;
    toolNote = toolPassed
      ? 'Used 3D pitch-line laser / optical zoom to verify millimeter boundary.'
      : 'Recommended: engage 3D Boundary Laser or Optical Zoom on tight line calls.';
    processChecklist.push({
      label: 'Boundary Laser / Optical Zoom',
      passed: toolPassed,
      note: toolNote,
    });
    if (toolPassed) processPoints += 25;
  } else {
    toolPassed = telemetry.usedZoom || telemetry.usedFrameStep;
    toolNote = toolPassed
      ? 'Applied zoomed inspection / frame isolation on impact zone.'
      : 'Tip: use Optical Zoom (scroll wheel) to inspect exact stud/arm contact.';
    processChecklist.push({
      label: 'Detail Isolation (Zoom / Frame Step)',
      passed: toolPassed,
      note: toolNote,
    });
    if (toolPassed) processPoints += 25;
  }

  // Review Tempo
  const sec = Math.round(telemetry.elapsedDecisionSec);
  const tempoGood = sec <= 75;
  processChecklist.push({
    label: `VOR Check Tempo (${sec}s)`,
    passed: tempoGood,
    note:
      sec <= 35
        ? 'Crisp, decisive Stockley Park turnaround.'
        : sec <= 75
          ? 'Standard matchday check duration.'
          : 'Long delay (>75s) frustrates stadium atmosphere.',
  });
  if (sec <= 45) processPoints += 20;
  else if (sec <= 75) processPoints += 14;
  else processPoints += 6;

  // Total Score calculation
  const decisionWeight = isDecisionCorrect ? (isProtocolOptimal ? 65 : 58) : 12;
  const scaledProcess = Math.round((processPoints / 100) * 35);
  const totalScore = Math.max(0, Math.min(100, decisionWeight + scaledProcess));

  let kmiGrade: EvaluatedVerdict['kmiGrade'] = 'F';
  if (isDecisionCorrect) {
    if (totalScore >= 92) kmiGrade = 'A+';
    else if (totalScore >= 82) kmiGrade = 'A';
    else if (totalScore >= 70) kmiGrade = 'B';
    else kmiGrade = 'C';
  } else {
    kmiGrade = 'F';
  }

  // Build reactive Fan Outcome
  const baseFan = isDecisionCorrect
    ? incident.fanReactions.ifCorrect
    : incident.fanReactions.ifWrong;

  const extraPosts: SocialPostTemplate[] = [];
  if (sec > 75) {
    extraPosts.push({
      handle: '@MatchdayPulseUK',
      displayName: 'Matchday Pulse',
      badge: 'neutral',
      text: `${sec} SECONDS for that check!! Even when VAR gets there in the end, fans in the stadium are freezing waiting around.`,
      likes: '4.1K',
      reposts: '612',
      timeAgo: 'Just now',
    });
  } else if (isDecisionCorrect && sec <= 30) {
    extraPosts.push({
      handle: '@RefWatchWeekly',
      displayName: 'Ref Watch Weekly',
      badge: 'pundit',
      verified: true,
      text: `Spot-on process from the VOR. Decisive in ${sec}s, found the decisive angle immediately. That is how VAR should operate.`,
      likes: '8.7K',
      reposts: '1.1K',
      timeAgo: 'Just now',
    });
  }

  if (calibrationAccuracyCm !== null && calibrationAccuracyCm <= 3.5 && isDecisionCorrect) {
    extraPosts.push({
      handle: '@HawkEyeStats',
      displayName: 'Optical Tracking Feed',
      badge: 'pgmol',
      verified: true,
      text: `Calibration precision report: operator crosshairs aligned within ${calibrationAccuracyCm} cm of 3D skeleton truth.`,
      likes: '2.3K',
      reposts: '318',
      timeAgo: 'Just now',
    });
  }

  return {
    incidentId: incident.id,
    selectedRuling,
    isDecisionCorrect,
    isProtocolOptimal,
    totalScore,
    processScore: processPoints,
    calibrationAccuracyCm,
    kmiGrade,
    processChecklist,
    fanOutcome: {
      ...baseFan,
      posts: [...extraPosts, ...baseFan.posts],
    },
    speedBonusNote:
      sec <= 35 ? `Lightning check (${sec}s)` : sec <= 75 ? `Clean check (${sec}s)` : `Delayed (${sec}s)`,
  };
}
