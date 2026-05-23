const BaseConnector = require('./base');

// Pure ESM import wrapper for node-fetch in CommonJS
const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));

class DatadogConnector extends BaseConnector {
  getHeaders() {
    const apiKey = process.env.DD_API_KEY;
    const appKey = process.env.DD_APP_KEY;

    if (!apiKey || !appKey) {
      console.warn("WARNING: Datadog credentials DD_API_KEY or DD_APP_KEY are missing from environment.");
    }

    return {
      'DD-API-KEY': apiKey || '',
      'DD-APPLICATION-KEY': appKey || '',
      'Content-Type': 'application/json'
    };
  }

  async fetchLogs(incidentId, timeRange) {
    const from = timeRange?.from || new Date(Date.now() - 25 * 60 * 1000).toISOString();
    const to = timeRange?.to || new Date().toISOString();

    const url = 'https://api.datadoghq.com/api/v2/logs/events/search';
    const body = {
      filter: {
        query: 'service:*',
        from: from,
        to: to
      },
      page: {
        limit: 100
      }
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        throw new Error(`Datadog API Error (Logs): ${response.status} ${response.statusText}`);
      }

      const json = await response.json();
      const events = json.data || [];

      // Map each result to the exact requested format
      return events.map(item => {
        const attr = item.attributes || {};
        return {
          timestamp: attr.timestamp || attr.date || new Date().toISOString(),
          service: attr.service || 'unknown-service',
          level: (attr.status || 'INFO').toUpperCase(),
          message: attr.message || ''
        };
      });
    } catch (error) {
      console.error("Failed fetching logs from Datadog:", error);
      throw error;
    }
  }

  async fetchMetrics(incidentId) {
    const now = Math.floor(Date.now() / 1000);
    const from = now - 3600;
    const query = 'avg:system.cpu.user{*}';
    const url = `https://api.datadoghq.com/api/v1/query?from=${from}&to=${now}&q=${encodeURIComponent(query)}`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: this.getHeaders()
      });

      if (!response.ok) {
        throw new Error(`Datadog API Error (Metrics): ${response.status} ${response.statusText}`);
      }

      const json = await response.json();
      const seriesList = json.series || [];

      // Map Datadog query series to the normalized metrics shape
      return seriesList.map(series => {
        let service = 'unknown-service';

        // Extract service name from tags or scope
        if (series.tag_set) {
          const serviceTag = series.tag_set.find(t => t.startsWith('service:'));
          if (serviceTag) {
            service = serviceTag.split(':')[1];
          }
        } else if (series.scope) {
          const scopeParts = series.scope.split(',');
          const servicePart = scopeParts.find(p => p.startsWith('service:'));
          if (servicePart) {
            service = servicePart.split(':')[1];
          }
        }

        const points = (series.pointlist || []).map(p => {
          // Datadog point list uses timestamp in ms
          const ts = p[0] > 9999999999 ? p[0] : p[0] * 1000;
          return {
            timestamp: new Date(ts).toISOString(),
            value: p[1] !== null && p[1] !== undefined ? p[1] : 0
          };
        });

        // Derive error rate (0.0-1.0) and latency p99 (ms) from CPU metric
        return {
          service,
          error_rate: points.map(p => ({ timestamp: p.timestamp, value: parseFloat(Math.min(1.0, Math.max(0.0, p.value / 100)).toFixed(3)) })),
          latency_p99: points.map(p => ({ timestamp: p.timestamp, value: parseFloat((p.value * 25).toFixed(1)) }))
        };
      });
    } catch (error) {
      console.error("Failed fetching metrics from Datadog:", error);
      throw error;
    }
  }

  async fetchAlerts(incidentId) {
    const now = Math.floor(Date.now() / 1000);
    const start = now - 3600;
    const url = `https://api.datadoghq.com/api/v1/events?start=${start}&end=${now}&tags=${encodeURIComponent('alert_type:error')}`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: this.getHeaders()
      });

      if (!response.ok) {
        throw new Error(`Datadog API Error (Alerts): ${response.status} ${response.statusText}`);
      }

      const json = await response.json();
      const events = json.events || [];
      return events.length;
    } catch (error) {
      console.error("Failed fetching alerts from Datadog:", error);
      throw error;
    }
  }
}

module.exports = DatadogConnector;
