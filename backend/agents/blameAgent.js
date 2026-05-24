/**
 * runBlameAgent assigns root cause blame scores to services based on telemetry.
 * Written in CommonJS.
 */
async function runBlameAgent({ timelineResult, metrics, logs, incidentStartAt }) {
  if (!incidentStartAt) {
    throw new Error('incidentStartAt is required to perform blame analysis');
  }

  const incidentStartMs = new Date(incidentStartAt).getTime();

  // Extract all unique services across metrics, logs, and timeline
  const uniqueServices = new Set();
  if (metrics) metrics.forEach(m => uniqueServices.add(m.service));
  if (logs) logs.forEach(l => uniqueServices.add(l.service));
  if (timelineResult && timelineResult.cascadeChain) {
    timelineResult.cascadeChain.forEach(s => uniqueServices.add(s));
  }
  const services = Array.from(uniqueServices);

  // Split logs: pre-incident vs during-incident
  const preIncidentErrors = (logs || []).filter(l =>
    l.level === 'ERROR' && new Date(l.timestamp).getTime() < incidentStartMs
  );
  const duringErrors = (logs || []).filter(l =>
    l.level === 'ERROR' && new Date(l.timestamp).getTime() >= incidentStartMs
  );

  const blameResults = services.map(service => {
    let score = 0;
    const reasons = [];

    // Factor 1: +40 if this service === timelineResult.firstFailure.service
    const isFirstFailure = timelineResult?.firstFailure && service === timelineResult.firstFailure.service;
    if (isFirstFailure) {
      score += 40;
      reasons.push("First service to emit errors (+40)");
    }

    // Factor 2: +20 if cascadeChain.indexOf(service) <= 1 (early in cascade)
    const chainIdx = timelineResult?.cascadeChain ? timelineResult.cascadeChain.indexOf(service) : -1;
    if (chainIdx !== -1 && chainIdx <= 1) {
      score += 20;
      reasons.push(`Early cascade position index ${chainIdx} (+20)`);
    }

    // Find metrics for this service
    const serviceMetrics = metrics ? metrics.find(m => m.service === service) : null;

    // Factor 3: +15 if service error_rate in metrics exceeded 0.05 during the incident
    const duringErrorPoints = serviceMetrics && serviceMetrics.error_rate
      ? serviceMetrics.error_rate.filter(p => new Date(p.timestamp).getTime() >= incidentStartMs)
      : [];
    const hasHighError = duringErrorPoints.some(p => p.value > 0.05);
    if (hasHighError) {
      score += 15;
      reasons.push("Error rate exceeded 5% during the incident (+15)");
    }

    // Factor 4: +15 if service latency_p99 in metrics exceeded 2000ms during the incident
    const duringLatencyPoints = serviceMetrics && serviceMetrics.latency_p99
      ? serviceMetrics.latency_p99.filter(p => new Date(p.timestamp).getTime() >= incidentStartMs)
      : [];
    const hasHighLatency = duringLatencyPoints.some(p => p.value > 2000);
    if (hasHighLatency) {
      score += 15;
      reasons.push("P99 latency exceeded 2000ms during the incident (+15)");
    }

    // Factor 5: +10 if service appears in more than 10 ERROR log entries during the incident
    const serviceDuringErrors = duringErrors.filter(l => l.service === service);
    if (serviceDuringErrors.length > 10) {
      score += 10;
      reasons.push(`Logged more than 10 errors during the incident (${serviceDuringErrors.length} entries) (+10)`);
    }

    // Factor 6: -10 if service had ZERO ERROR entries before incidentStartAt
    const servicePreErrors = preIncidentErrors.filter(l => l.service === service);
    if (servicePreErrors.length === 0) {
      score -= 10;
      reasons.push("Had zero errors prior to the incident start (-10)");
    }

    // Clamp score to 0-100 range
    const clampedScore = Math.max(0, Math.min(100, score));

    // Determine confidence threshold based on clamped score
    let confidence = "low";
    if (clampedScore >= 60) {
      confidence = "high";
    } else if (clampedScore >= 30) {
      confidence = "medium";
    }

    return {
      service,
      score: clampedScore,
      confidence,
      reasons
    };
  });

  // Sort output array by score descending
  return blameResults.sort((a, b) => b.score - a.score);
}

module.exports = {
  runBlameAgent
};
