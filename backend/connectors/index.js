const DatadogConnector = require('./datadog');
const MockConnector = require('./mock');

/**
 * Connector factory function
 * @param {string} type - Connector type ('datadog' | 'mock')
 */
function getConnector(type) {
  if (type === 'datadog') {
    return new DatadogConnector();
  }
  return new MockConnector(); // default to mock data connector
}

module.exports = { getConnector };
