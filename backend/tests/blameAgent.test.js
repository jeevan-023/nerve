const { runBlameAgent } = require('../agents/blameAgent');

describe('NERVE Blame Agent', () => {

  test('clear single culprit', async () => {
    const incidentStartAt = '2026-05-23T16:00:00.000Z';
    const incidentStartMs = new Date(incidentStartAt).getTime();

    // 1. payment-service is firstFailure and early cascade index 0
    const timelineResult = {
      firstFailure: { service: 'payment-service', at: incidentStartAt, description: 'DB error' },
      cascadeChain: ['payment-service']
    };

    // 2. Metrics showing high error rate (0.85 > 0.05) and high latency (4200 > 2000) during incident
    const metrics = [
      {
        service: 'payment-service',
        error_rate: [{ timestamp: incidentStartAt, value: 0.85 }],
        latency_p99: [{ timestamp: incidentStartAt, value: 4200.0 }]
      }
    ];

    // 3. 15 ERROR logs during the incident
    const logs = Array.from({ length: 15 }, (_, i) => ({
      timestamp: new Date(incidentStartMs + i * 1000).toISOString(),
      service: 'payment-service',
      level: 'ERROR',
      message: `Fatal check failure #${i}`
    }));

    // Add 1 pre-incident error to avoid the -10 deduction
    logs.push({
      timestamp: new Date(incidentStartMs - 10000).toISOString(),
      service: 'payment-service',
      level: 'ERROR',
      message: 'Initial startup warn-error'
    });

    const results = await runBlameAgent({ timelineResult, metrics, logs, incidentStartAt });

    const paymentBlame = results.find(r => r.service === 'payment-service');
    expect(paymentBlame).toBeDefined();
    // Expected score: +40 (firstFailure) +20 (early cascade) +15 (error rate) +15 (latency) +10 (15 errors > 10) = 100
    expect(paymentBlame.score).toBe(100);
    expect(paymentBlame.confidence).toBe('high');
  });

  test('split blame', async () => {
    const incidentStartAt = '2026-05-23T16:00:00.000Z';
    const incidentStartMs = new Date(incidentStartAt).getTime();

    // None is root culprit
    const timelineResult = {
      firstFailure: { service: 'unrelated-service', at: incidentStartAt, description: 'Root failure' },
      cascadeChain: ['unrelated-service', 'service-a'] // service-a is early cascade (+20)
    };

    // service-a: high latency (+15), zero pre-errors (-10) -> score: 20 + 15 - 10 = 25
    // service-b: high error rate (+15), zero pre-errors (-10) -> score: 15 - 10 = 5
    // service-c: high latency (+15), has pre-errors (0) -> score: 15
    const metrics = [
      {
        service: 'service-a',
        error_rate: [],
        latency_p99: [{ timestamp: incidentStartAt, value: 2500 }]
      },
      {
        service: 'service-b',
        error_rate: [{ timestamp: incidentStartAt, value: 0.12 }],
        latency_p99: []
      },
      {
        service: 'service-c',
        error_rate: [],
        latency_p99: [{ timestamp: incidentStartAt, value: 3000 }]
      }
    ];

    const logs = [
      // service-c has pre-incident errors to avoid the -10 deduction
      {
        timestamp: new Date(incidentStartMs - 5000).toISOString(),
        service: 'service-c',
        level: 'ERROR',
        message: 'Pre-incident anomaly'
      }
    ];

    const results = await runBlameAgent({ timelineResult, metrics, logs, incidentStartAt });

    // Verify all three are in results (plus unrelated-service which is in cascadeChain)
    const serviceA = results.find(r => r.service === 'service-a');
    const serviceB = results.find(r => r.service === 'service-b');
    const serviceC = results.find(r => r.service === 'service-c');

    expect(serviceA).toBeDefined();
    expect(serviceB).toBeDefined();
    expect(serviceC).toBeDefined();

    // Expected scores:
    // service-a: 20 (cascade index 1) + 15 (latency > 2000) - 10 (no pre errors) = 25
    // service-c: 15 (latency > 2000) - 0 (has pre errors) = 15
    // service-b: 15 (error rate > 0.05) - 10 (no pre errors) = 5
    expect(serviceA.score).toBe(25);
    expect(serviceC.score).toBe(15);
    expect(serviceB.score).toBe(5);

    // Verify sorted by score desc
    expect(results[0].score).toBeLessThan(60);
    
    // Check that service-a is positioned higher than service-c, which is higher than service-b
    const idxA = results.findIndex(r => r.service === 'service-a');
    const idxC = results.findIndex(r => r.service === 'service-c');
    const idxB = results.findIndex(r => r.service === 'service-b');
    expect(idxA).toBeLessThan(idxC);
    expect(idxC).toBeLessThan(idxB);
  });

});
