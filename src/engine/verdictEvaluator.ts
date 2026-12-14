import {
  CalibrationState,
  EvaluatedVerdict,
  InspectionTelemetry,
  MatchdayWeekendState,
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
  } else if (truth.gltTruth) {
    toolPassed = Boolean(
      calibration.gltReplayActive || calibration.lineLaserEnabled || telemetry.usedZoom
    );
    toolNote = calibration.gltReplayActive
      ? 'Verified millimeter goal-line margin with 3D GLT Hawk-Eye Virtual Replay.'
      : toolPassed
        ? 'Verified goal-line boundary via 3D Line Laser / Optical Zoom (engage GLT Replay for Hawk-Eye sphere view).'
        : 'Recommended: engage GLT Virtual Replay, Goal-Line Laser, or Optical Zoom on goal-line calls.';
    processChecklist.push({
      label: 'GLT Virtual Replay / Goal-Line Calibration',
      passed: toolPassed,
      note: toolNote,
    });
    if (toolPassed) processPoints += 25;
  } else if (incident.toolsEnabled.boxLineLaser || incident.toolsEnabled.goalBylineLaser) {
    toolPassed = telemetry.usedLineOrOffsideTool || telemetry.usedZoom;
    if (incident.category === 'penalty_procedure') {
      toolNote = toolPassed
        ? 'Verified Law 14 goal-line / 18-yard boundary or boot contact via Laser / Optical Zoom.'
        : 'Recommended: use Goal-Line / 18-Yard Laser or Optical Zoom to verify Law 14 compliance.';
      processChecklist.push({
        label: 'Law 14 Line Laser / Optical Zoom',
        passed: toolPassed,
        note: toolNote,
      });
    } else if (incident.category === 'dogso') {
      toolNote = toolPassed
        ? 'Verified penalty-area location & contact zone via Boundary Laser, Contact Marker, or Optical Zoom.'
        : 'Recommended: use 18-Yard Laser, Contact Pin, or Optical Zoom to verify DOGSO challenge.';
      processChecklist.push({
        label: 'Box Laser / Contact Pin / Zoom',
        passed: toolPassed,
        note: toolNote,
      });
    } else {
      toolNote = toolPassed
        ? 'Used 3D pitch-line laser / optical zoom to verify millimeter boundary.'
        : 'Recommended: engage 3D Boundary Laser or Optical Zoom on tight line calls.';
      processChecklist.push({
        label: 'Boundary Laser / Optical Zoom',
        passed: toolPassed,
        note: toolNote,
      });
    }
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

  // Derive Fan Trust Score (0..100) from neutral sentiment, correctness, protocol & check speed
  let rawFanTrust = baseFan.neutralSentiment;
  if (isDecisionCorrect) {
    if (sec <= 30) rawFanTrust += 8;
    else if (sec <= 45) rawFanTrust += 4;
    else if (sec > 75) rawFanTrust -= 12;

    rawFanTrust += isProtocolOptimal ? 4 : -4;
    if (processPoints >= 80) rawFanTrust += 3;
    else if (processPoints < 50) rawFanTrust -= 5;
  } else {
    if (sec > 75) rawFanTrust -= 6;
    rawFanTrust = Math.min(rawFanTrust, 38);
  }
  const fanTrustScore = Math.round(Math.max(0, Math.min(100, rawFanTrust)));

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
    fanTrustScore,
    checkSec: sec,
  };
}

export interface MatchdaySummary {
  pgmolRating: number;
  fanTrustIndex: number;
  avgCheckSec: number;
  correctCount: number;
  totalCount: number;
  overallGrade: EvaluatedVerdict['kmiGrade'];
  pressHeadline: string;
  observerAssessment: string;
}

export function createEmptyMatchday(matchdayNumber = 1): MatchdayWeekendState {
  return {
    matchdayNumber,
    targetMatches: 5,
    entries: [],
    completedAtIso: null,
  };
}

export function computeMatchdaySummary(matchday: MatchdayWeekendState): MatchdaySummary {
  const { entries, matchdayNumber, targetMatches } = matchday;
  const totalCount = entries.length;

  if (totalCount === 0) {
    return {
      pgmolRating: 0,
      fanTrustIndex: 0,
      avgCheckSec: 0,
      correctCount: 0,
      totalCount: 0,
      overallGrade: 'C',
      pressHeadline: `MATCHWEEK ${matchdayNumber} BRIEFING: STOCKLEY PARK HUB ON STANDBY`,
      observerAssessment: `Complete ${targetMatches} VAR checks across this matchday weekend to generate an official KMI Panel & Fan Trust audit.`,
    };
  }

  const correctCount = entries.filter((e) => e.verdict.isDecisionCorrect).length;
  const optimalCount = entries.filter((e) => e.verdict.isProtocolOptimal).length;
  const pgmolRating = Math.round(
    entries.reduce((sum, e) => sum + e.verdict.totalScore, 0) / totalCount
  );
  const fanTrustIndex = Math.round(
    entries.reduce(
      (sum, e) =>
        sum + (e.fanTrustScore ?? e.verdict.fanTrustScore ?? e.verdict.fanOutcome.neutralSentiment),
      0
    ) / totalCount
  );
  const avgCheckSec = Math.round(
    entries.reduce((sum, e) => sum + (e.checkSec ?? e.verdict.checkSec ?? 0), 0) / totalCount
  );

  const accuracyRatio = correctCount / totalCount;
  let overallGrade: EvaluatedVerdict['kmiGrade'] = 'F';
  if (accuracyRatio >= 1 && pgmolRating >= 90) overallGrade = 'A+';
  else if (accuracyRatio >= 0.8 && pgmolRating >= 80) overallGrade = 'A';
  else if (accuracyRatio >= 0.6 && pgmolRating >= 68) overallGrade = 'B';
  else if (pgmolRating >= 50) overallGrade = 'C';

  let pressHeadline = '';
  let observerAssessment = '';

  if (correctCount === totalCount && pgmolRating >= 88) {
    pressHeadline = `MATCHWEEK ${matchdayNumber}: FAULTLESS ${correctCount}/${totalCount} AT STOCKLEY PARK (${avgCheckSec}S AVG)`;
    observerAssessment = `PGMOL Elite Tier: ${optimalCount}/${totalCount} optimal protocol executions with ${fanTrustIndex}% neutral fan trust and brisk ${avgCheckSec}s average turnaround.`;
  } else if (accuracyRatio >= 0.8) {
    pressHeadline = `MATCHWEEK ${matchdayNumber}: STRONG VOR DISPLAY (${correctCount}/${totalCount} CALLS CORRECT)`;
    observerAssessment = `Solid Key Match Incidents return. ${correctCount} of ${totalCount} decisions verified accurately (${pgmolRating}/100 PGMOL index, ${avgCheckSec}s average review time).`;
  } else if (accuracyRatio >= 0.6) {
    pressHeadline = `MATCHWEEK ${matchdayNumber}: MIXED VERDICT AT STOCKLEY PARK (${correctCount}/${totalCount})`;
    observerAssessment = `KMI Panel notes ${totalCount - correctCount} missed intervention(s). Tighten perpendicular angle selection and 1.0x intensity checks to lift Fan Trust (${fanTrustIndex}%).`;
  } else {
    pressHeadline = `MATCHWEEK ${matchdayNumber} CRISIS: KMI PANEL FLAGS ${totalCount - correctCount} MAJOR VAR ERRORS`;
    observerAssessment = `Emergency Stockley Park debrief ordered after ${correctCount}/${totalCount} accuracy (${fanTrustIndex}% fan trust). Re-verify IFAB protocol boundaries before recommending OFR vs Factual Overturn.`;
  }

  return {
    pgmolRating,
    fanTrustIndex,
    avgCheckSec,
    correctCount,
    totalCount,
    overallGrade,
    pressHeadline,
    observerAssessment,
  };
}
