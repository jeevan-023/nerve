const { runTimelineAgent } = require('../agents/timelineAgent');

describe('NERVE Timeline Agent', () => {
  
  test('single service failure', async () => {
    const baseTime = Date.now();
    const logs = Array.from({ length: 5 }, (_, i) => ({
      timestamp: new Date(baseTime + i * 20 * 1000).toISOString(), // every 20 seconds, total 80s (1.3m)
      service: 'db-service',
      level: 'ERROR',
      message: `DB write timed out: write-replica #${i}`
    }));

    const result = await runTimelineAgent({ logs, metrics: [], alerts: [] });

    expect(result.firstFailure).toBeDefined();
    expect(result.firstFailure.service).toBe('db-service');
    expect(result.cascadeChain).toEqual(['db-service']);
    expect(result.durationMinutes).toBeGreaterThan(0);
    expect(result.durationMinutes).toBe(1.3); // (80s / 60) = 1.3333 -> 1.3
  });

  test('cascade of 3 services', async () => {
    const baseTime = Date.now();
    const logs = [
      {
        timestamp: new Date(baseTime).toISOString(), // T+0s
        service: 'db-service',
        level: 'ERROR',
        message: 'Connection pool exhausted'
      },
      {
        timestamp: new Date(baseTime + 30 * 1000).toISOString(), // T+30s
        service: 'api-gateway',
        level: 'ERROR',
        message: 'HTTP 503 downstream gateway error'
      },
      {
        timestamp: new Date(baseTime + 55 * 1000).toISOString(), // T+55s
        service: 'frontend',
        level: 'ERROR',
        message: 'Transaction failed (503)'
      }
    ];

    const result = await runTimelineAgent({ logs, metrics: [], alerts: [] });

    expect(result.firstFailure.service).toBe('db-service');
    expect(result.cascadeChain).toEqual(['db-service', 'api-gateway', 'frontend']);
    expect(result.durationMinutes).toBe(0.9); // (55s / 60) = 0.916 -> 0.9
  });

  test('empty logs', async () => {
    const result = await runTimelineAgent({ logs: [], metrics: [], alerts: [] });
    
    expect(result).toEqual({
      events: [],
      firstFailure: null,
      cascadeChain: [],
      durationMinutes: 0
    });
  });

});
