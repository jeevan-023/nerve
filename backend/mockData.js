/**
 * NERVE Mock Data Generator
 * Provides realistic SRE incident, log, and time-series telemetry data.
 * Written in CommonJS format.
 */

/**
 * Returns a fake incident object matching exact requirements.
 * @param {string} id - The incident ID.
 */
function generateIncident(id) {
  return {
    id,
    title: "Payment service degradation causing checkout failures",
    severity: "P1",   // one of "P1"|"P2"|"P3"
    startedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    affectedServices: ["payment-service", "api-gateway", "auth-service", "order-service"],
    alertCount: 47,
    region: "us-east-1"
  };
}

/**
 * Returns an array of 30 log entries distributed over the past 25 minutes.
 * @param {string} incidentId - The incident ID.
 */
function generateLogs(incidentId) {
  const now = Date.now();
  const startTime = now - 25 * 60 * 1000; // 25 minutes ago
  const totalLogs = 30;
  const logs = [];

  // Services available
  const services = ["payment-service", "api-gateway", "auth-service", "order-service", "notification-service"];

  // Pre-determined messages to mix in
  const msgPool = [
    "Connection health check completed successfully",
    "Config server fetched latest configuration flags",
    "Scheduled backup cleanup started in background",
    "Disk utilization is at 42%",
    "Incoming payload size: 14.2kb",
    "Routing table cached 150 endpoints"
  ];

  for (let i = 0; i < totalLogs; i++) {
    // Distribute timestamps evenly over 25 minutes (0 to 29)
    const timestamp = new Date(startTime + i * (25 * 60 * 1000 / (totalLogs - 1))).toISOString();
    let service = services[i % services.length];
    let level = "INFO";
    let message = "";

    // 1. Payment-service earlist errors (around 20 minutes ago)
    // 20 minutes ago corresponds to startTime + 5 minutes, which is index 5 or 6 (5 * 51.7s = 258s = 4.3m)
    if (i === 5) {
      service = "payment-service";
      level = "ERROR";
      message = "DB connection pool exhausted (pool_size=10, waiting=47)";
    } else if (i === 6) {
      service = "payment-service";
      level = "ERROR";
      message = "Latency spike detected: 4200ms (threshold: 500ms)";
    } 
    // 2. Api-gateway errors 3-4 minutes later (around 16-17 minutes ago)
    // This corresponds to index 9 or 10 (9 * 51.7s = 465s = 7.7m from start, so 17.3m ago)
    else if (i === 9) {
      service = "api-gateway";
      level = "ERROR";
      message = "HTTP 503 from payment-service after 3 retries";
    } else if (i === 10) {
      service = "api-gateway";
      level = "WARN";
      message = "Circuit breaker OPEN for downstream: order-service";
    }
    // 3. Auth-service errors 8 minutes later than payment-service (around 12 minutes ago)
    // This corresponds to index 15 or 16 (15 * 51.7s = 775s = 12.9m from start, so 12.1m ago)
    else if (i === 15) {
      service = "auth-service";
      level = "ERROR";
      message = "JWT validation timeout after 5000ms";
    } else if (i === 16) {
      service = "auth-service";
      level = "ERROR";
      message = "JWT validation timeout after 5000ms";
    }
    // Fallback: populate other logs with a nice, realistic, staggered pattern
    else {
      // Rotate levels
      if (i % 7 === 0) {
        level = "WARN";
        message = `Minor resource threshold warning on ${service}`;
      } else if (i % 9 === 0) {
        level = "ERROR";
        message = `Connection pool limit exceeded temporarily on ${service}`;
      } else {
        level = "INFO";
        message = `${msgPool[i % msgPool.length]} on ${service}`;
      }
    }

    logs.push({
      timestamp,
      service,
      level,
      message
    });
  }

  return logs;
}

/**
 * Returns time-series metrics data for 5 services with 20 points over the past 25 minutes.
 * @param {string} incidentId - The incident ID.
 */
function generateMetrics(incidentId) {
  const now = Date.now();
  const startTime = now - 25 * 60 * 1000;
  const totalPoints = 20;
  const services = ["payment-service", "api-gateway", "auth-service", "order-service", "notification-service"];

  return services.map(service => {
    const error_rate = [];
    const latency_p99 = [];

    for (let i = 0; i < totalPoints; i++) {
      const timestamp = new Date(startTime + i * (25 * 60 * 1000 / (totalPoints - 1))).toISOString();
      let errVal = 0.01 + Math.random() * 0.02; // baseline error rate 1-3%
      let latVal = 60 + Math.random() * 40;     // baseline latency 60-100ms

      // Inject custom spike behaviors
      if (service === "payment-service") {
        // Spikes at index 4 (around 20 minutes ago)
        if (i === 4) {
          errVal = 0.85;
          latVal = 4200.0;
        } else if (i === 5) {
          errVal = 0.78;
          latVal = 3900.0;
        } else if (i === 6) {
          errVal = 0.60;
          latVal = 2800.0;
        } else if (i === 7) {
          errVal = 0.45;
          latVal = 1500.0;
        } else if (i > 7 && i < 15) {
          // Slow recovery
          const factor = (15 - i) / 8;
          errVal = 0.03 + factor * 0.35;
          latVal = 100 + factor * 1100;
        }
      } else if (service === "api-gateway") {
        // Spikes at index 7 (3-4 minutes later, so around 16 minutes ago)
        if (i === 7) {
          errVal = 0.48;
          latVal = 1800.0;
        } else if (i === 8) {
          errVal = 0.40;
          latVal = 1500.0;
        } else if (i === 9) {
          errVal = 0.30;
          latVal = 1100.0;
        } else if (i > 9 && i < 15) {
          const factor = (15 - i) / 6;
          errVal = 0.02 + factor * 0.20;
          latVal = 80 + factor * 800;
        }
      } else if (service === "auth-service") {
        // Spikes at index 10 (8 minutes later, so around 12 minutes ago)
        if (i === 10) {
          errVal = 0.35;
          latVal = 1200.0;
        } else if (i === 11) {
          errVal = 0.30;
          latVal = 1000.0;
        } else if (i === 12) {
          errVal = 0.20;
          latVal = 700.0;
        } else if (i > 12 && i < 17) {
          const factor = (17 - i) / 5;
          errVal = 0.01 + factor * 0.15;
          latVal = 70 + factor * 500;
        }
      } else if (service === "order-service") {
        // Slight cascade latency warning
        if (i === 8 || i === 9) {
          errVal = 0.08;
          latVal = 320.0;
        }
      }

      // Format values
      error_rate.push({ timestamp, value: parseFloat(errVal.toFixed(3)) });
      latency_p99.push({ timestamp, value: parseFloat(latVal.toFixed(1)) });
    }

    return {
      service,
      error_rate,
      latency_p99
    };
  });
}

module.exports = {
  generateIncident,
  generateLogs,
  generateMetrics
};
