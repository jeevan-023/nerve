class BaseConnector {
  async fetchLogs(incidentId, timeRange) { throw new Error('Not implemented'); }
  async fetchMetrics(incidentId) { throw new Error('Not implemented'); }
  async fetchAlerts(incidentId) { throw new Error('Not implemented'); }
}
module.exports = BaseConnector;
