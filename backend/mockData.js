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
  if (id === 'INC-002') {
    return {
      id,
      title: "Auth token validation timeouts causing login failures",
      severity: "P2",
      startedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      affectedServices: ["auth-service", "api-gateway"],
      alertCount: 28,
      region: "us-west-2"
    };
  } else if (id === 'INC-003') {
    return {
      id,
      title: "API Gateway rate limiter blocking downstream requests",
      severity: "P3",
      startedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
      affectedServices: ["api-gateway", "order-service"],
      alertCount: 14,
      region: "eu-central-1"
    };
  }
  // Default INC-001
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

    // Differentiate logs based on incidentId!
    if (incidentId === 'INC-002') {
      // INC-002: Auth token validation timeouts login failures
      // 1. Auth-service failure at index 5/6 (20 min ago)
      if (i === 5) {
        service = "auth-service";
        level = "CRITICAL";
        message = "JWT verification server connection timeout (auth_replica_2)";
      } else if (i === 6) {
        service = "auth-service";
        level = "ERROR";
        message = "Validation timeout after 5000ms: JWT verify";
      }
      // 2. Api-gateway failure 3-4 minutes later (index 9/10)
      else if (i === 9) {
        service = "api-gateway";
        level = "ERROR";
        message = "HTTP 504 Gateway Timeout on POST /api/auth/validate";
      } else if (i === 10) {
        service = "api-gateway";
        level = "WARN";
        message = "Gateway circuit tripped: auth-service degraded";
      }
      // 3. Info log sequence (index 12)
      else if (i === 12) {
        service = "api-gateway";
        level = "INFO";
        message = "Auth service timeout retry threshold exceeded: switching to offline auth replica";
      }
      // 4. Order-service degraded downstream index 15/16
      else if (i === 15) {
        service = "order-service";
        level = "ERROR";
        message = "Unauthorized downstream requests blocked: auth token validation failed";
      } else if (i === 16) {
        service = "order-service";
        level = "ERROR";
        message = "Connection rejected: security validation failure on auth handshake";
      }
      else {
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
    } else if (incidentId === 'INC-003') {
      // INC-003: API Gateway rate limiter throttle requests
      // 1. Api-gateway failure at index 5/6 (20 min ago)
      if (i === 5) {
        service = "api-gateway";
        level = "CRITICAL";
        message = "Gateway rate limiter configuration parsing fault (RateLimiterConfigException)";
      } else if (i === 6) {
        service = "api-gateway";
        level = "ERROR";
        message = "Http 429 Too Many Requests: global threshold rate exceeded";
      }
      // 2. Order-service connection issues 3-4 minutes later
      else if (i === 9) {
        service = "order-service";
        level = "ERROR";
        message = "HTTP 502 Bad Gateway from upstream api-gateway on checkout POST";
      } else if (i === 10) {
        service = "order-service";
        level = "WARN";
        message = "Rate throttle limit reached: order checkout processing throttled";
      }
      // 3. Info log sequence (index 12)
      else if (i === 12) {
        service = "order-service";
        level = "INFO";
        message = "Traffic throttling applied: delay queue configured with 2000ms delay";
      }
      // 4. Payment-service connection pool degraded index 15/16
      else if (i === 15) {
        service = "payment-service";
        level = "ERROR";
        message = "Transaction validation request dropped: gateway throttle block";
      } else if (i === 16) {
        service = "payment-service";
        level = "ERROR";
        message = "Rate throttle overflow on incoming validation webhook";
      }
      else {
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
    } else {
      // Default: INC-001 (Payment service degradation)
      if (i === 5) {
        service = "payment-service";
        level = "CRITICAL";
        message = "DB connection pool exhausted (pool_size=10, waiting=47)";
      } else if (i === 6) {
        service = "payment-service";
        level = "ERROR";
        message = "Latency spike detected: 4200ms (threshold: 500ms)";
      } 
      else if (i === 9) {
        service = "api-gateway";
        level = "ERROR";
        message = "HTTP 503 from payment-service after 3 retries";
      } else if (i === 10) {
        service = "api-gateway";
        level = "WARN";
        message = "Circuit breaker OPEN for downstream: order-service";
      }
      else if (i === 12) {
        service = "api-gateway";
        level = "INFO";
        message = "Downstream query retry threshold exceeded: retrying route payment-service";
      }
      else if (i === 15) {
        service = "auth-service";
        level = "ERROR";
        message = "JWT validation timeout after 5000ms";
      } else if (i === 16) {
        service = "auth-service";
        level = "ERROR";
        message = "JWT validation timeout after 5000ms";
      }
      else {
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

      // Inject custom spike behaviors depending on the active incident!
      if (incidentId === 'INC-002') {
        // Auth Incident (INC-002) - Primary suspect: auth-service
        if (service === "auth-service") {
          if (i === 4) {
            errVal = 0.78;
            latVal = 3800.0;
          } else if (i === 5) {
            errVal = 0.72;
            latVal = 3500.0;
          } else if (i === 6) {
            errVal = 0.55;
            latVal = 2600.0;
          } else if (i > 6 && i < 14) {
            const factor = (14 - i) / 8;
            errVal = 0.03 + factor * 0.30;
            latVal = 90 + factor * 1200;
          }
        } else if (service === "api-gateway") {
          if (i === 7) {
            errVal = 0.40;
            latVal = 1400.0;
          } else if (i === 8) {
            errVal = 0.30;
            latVal = 1100.0;
          }
        }
      } else if (incidentId === 'INC-003') {
        // Gateway Incident (INC-003) - Primary suspect: api-gateway
        if (service === "api-gateway") {
          if (i === 4) {
            errVal = 0.72;
            latVal = 2900.0;
          } else if (i === 5) {
            errVal = 0.65;
            latVal = 2500.0;
          } else if (i === 6) {
            errVal = 0.45;
            latVal = 1900.0;
          } else if (i > 6 && i < 14) {
            const factor = (14 - i) / 8;
            errVal = 0.02 + factor * 0.25;
            latVal = 80 + factor * 900;
          }
        } else if (service === "order-service") {
          if (i === 7) {
            errVal = 0.35;
            latVal = 950.0;
          }
        }
      } else {
        // Payment Incident (INC-001) - Primary suspect: payment-service
        if (service === "payment-service") {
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
            const factor = (15 - i) / 8;
            errVal = 0.03 + factor * 0.35;
            latVal = 100 + factor * 1100;
          }
        } else if (service === "api-gateway") {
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
          if (i === 8 || i === 9) {
            errVal = 0.08;
            latVal = 320.0;
          }
        }
      }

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
