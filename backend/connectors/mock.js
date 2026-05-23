const BaseConnector = require('./base');
const { generateLogs, generateMetrics, generateIncident } = require('../mockData');

class MockConnector extends BaseConnector {
  async fetchLogs(incidentId) {
    return generateLogs(incidentId);
  }

  async fetchMetrics(incidentId) {
    return generateMetrics(incidentId);
  }

  async fetchAlerts(incidentId) {
    return generateIncident(incidentId).alertCount;
  }
}

module.exports = MockConnector;
