const toMs = (ts) => new Date(ts).getTime();
const SIXTY_SECONDS_MS = 60 * 1000;

/**
 * runTimelineAgent analyzes log anomalies and extracts a cascading failure chain.
 * @param {Object} input - Telemetry payload containing logs, metrics, alerts.
 */
async function runTimelineAgent({ logs, metrics, alerts }) {
  if (!logs || logs.length === 0) {
    return {
      events: [],
      firstFailure: null,
      cascadeChain: [],
      durationMinutes: 0
    };
  }

  const isErrorLevel = (lvl) => lvl === 'ERROR' || lvl === 'CRITICAL';

  // 1. Filter logs to CRITICAL, ERROR, WARN, and key INFO entries for timeline
  const filteredLogs = logs.filter(log => 
    log.level === 'CRITICAL' || 
    log.level === 'ERROR' || 
    log.level === 'WARN' || 
    (log.level === 'INFO' && (log.message.includes('exhausted') || log.message.includes('Latency') || log.message.includes('OPEN') || log.message.includes('timeout') || log.message.includes('retry') || log.message.includes('threshold')))
  );

  // 2. Sort by timestamp ascending
  filteredLogs.sort((a, b) => toMs(a.timestamp) - toMs(b.timestamp));

  // Extract ERROR/CRITICAL specific logs for cascade analysis
  const errorLogs = filteredLogs.filter(log => isErrorLevel(log.level));

  if (errorLogs.length === 0) {
    // Return early if there are no ERROR entries
    return {
      events: filteredLogs.map(log => ({
        at: log.timestamp,
        service: log.service,
        type: log.level,
        description: log.message,
        severity: 'MEDIUM'
      })),
      firstFailure: null,
      cascadeChain: [],
      durationMinutes: 0
    };
  }

  // 3. First ERROR/CRITICAL entry is firstFailure
  const firstError = errorLogs[0];
  const firstFailure = {
    at: firstError.timestamp,
    service: firstError.service,
    description: firstError.message
  };

  // 4. Walk forward through sorted ERROR/CRITICAL entries to build cascadeChain
  const cascadeChain = [firstFailure.service];
  let lastFailureTime = toMs(firstFailure.at);

  for (let i = 1; i < errorLogs.length; i++) {
    const entry = errorLogs[i];
    const timeDiff = toMs(entry.timestamp) - lastFailureTime;

    if (timeDiff < SIXTY_SECONDS_MS && !cascadeChain.includes(entry.service)) {
      cascadeChain.push(entry.service);
      lastFailureTime = toMs(entry.timestamp);
    }
  }

  // 5. durationMinutes: difference between last and first ERROR/CRITICAL divided by 60000, rounded to 1 decimal
  const lastError = errorLogs[errorLogs.length - 1];
  const durationMs = toMs(lastError.timestamp) - toMs(firstError.timestamp);
  const durationMinutes = parseFloat((durationMs / 60000).toFixed(1));

  // 6. Map each significant CRITICAL/ERROR/WARN/INFO event to a human-readable description
  const events = filteredLogs.map((log, idx) => {
    let description = log.message;

    if (isErrorLevel(log.level)) {
      const serviceIdx = cascadeChain.indexOf(log.service);
      if (serviceIdx > 0) {
        const upstreamService = cascadeChain[serviceIdx - 1];
        description = `${log.service} threw ${log.level.toLowerCase()} cascading from ${upstreamService}: ${log.message}`;
      } else {
        description = `Root failure on ${log.service}: ${log.message}`;
      }
    }

    // Assign appropriate visual severity indicator
    let severity = 'MEDIUM';
    if (log.level === 'CRITICAL') severity = 'CRITICAL';
    else if (log.level === 'ERROR') severity = 'HIGH';
    else if (log.level === 'WARN') severity = 'MEDIUM';
    else severity = 'LOW';

    return {
      at: log.timestamp,
      service: log.service,
      type: log.level,
      description: description,
      severity: severity
    };
  });

  return {
    events,
    firstFailure,
    cascadeChain,
    durationMinutes
  };
}

module.exports = {
  runTimelineAgent
};
