// Load dotenv at the very top of server.js
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { generateIncident, generateLogs, generateMetrics } = require('./mockData');

const app = express();
const PORT = process.env.PORT || 3001;

// CORS configuration enabling origin http://localhost:5173
app.use(cors({
  origin: 'http://localhost:5173',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Main incident telemetry endpoint
app.get('/api/incidents/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const { getConnector } = require('./connectors');
    const connector = getConnector(process.env.CONNECTOR_TYPE);

    const fromTime = new Date(Date.now() - 25 * 60 * 1000).toISOString();
    const toTime = new Date().toISOString();

    const [logs, metrics, alertCount] = await Promise.all([
      connector.fetchLogs(id, { from: fromTime, to: toTime }),
      connector.fetchMetrics(id),
      connector.fetchAlerts(id)
    ]);

    const incidentBase = generateIncident(id);
    const incident = {
      ...incidentBase,
      alertCount
    };

    res.json({
      incident,
      logs,
      metrics
    });
  } catch (error) {
    console.error(`Error generating incident telemetry data for [${id}]:`, error);
    res.status(500).json({ error: 'Internal Server Error', details: error.message });
  }
});

// Endpoint to execute SRE Diagnostic AI agents and generate fixes
async function handleFixRequest(req, res) {
  const { id } = req.params;
  try {
    const { getConnector } = require('./connectors');
    const connector = getConnector(process.env.CONNECTOR_TYPE);

    const fromTime = new Date(Date.now() - 25 * 60 * 1000).toISOString();
    const toTime = new Date().toISOString();

    const [logs, metrics, alertCount] = await Promise.all([
      connector.fetchLogs(id, { from: fromTime, to: toTime }),
      connector.fetchMetrics(id),
      connector.fetchAlerts(id)
    ]);

    const incidentBase = generateIncident(id);
    const incident = {
      ...incidentBase,
      alertCount
    };

    // 1. Execute Cascade Timeline Agent
    const { runTimelineAgent } = require('./agents/timelineAgent');
    const timeline = await runTimelineAgent({ logs, metrics, alerts: alertCount });

    // 2. Execute Root Cause Blame Agent
    const { runBlameAgent } = require('./agents/blameAgent');
    const blame = await runBlameAgent({
      timelineResult: timeline,
      metrics,
      logs,
      incidentStartAt: incident.startedAt
    });

    // 3. Execute Anthropic AI Fix Agent
    const { runFixAgent } = require('./agents/fixAgent');
    const fixes = await runFixAgent({
      blameResults: blame,
      timelineResult: timeline,
      incidentTitle: incident.title
    });

    // 4. Synthesize Narrative SRE Briefing Explanation
    const { synthesize } = require('./agents/narrativeSynthesizer');
    const narrative = synthesize({ timeline, blame, fixes, incident });

    // Store in the chatAgent's incidentCache for natural language interview sessions
    const { incidentCache } = require('./agents/chatAgent');
    incidentCache.set(id, { timeline, blame, narrative, incident });

    res.json({
      incident,
      timeline,
      blame,
      fixes,
      narrative
    });
  } catch (error) {
    console.error(`Error resolving incident fix analysis for [${id}]:`, error);
    res.status(500).json({ error: 'Internal Server Error', details: error.message });
  }
}

app.post('/api/incidents/:id/fix', handleFixRequest);
app.get('/api/incidents/:id/fix', handleFixRequest);

// Endpoint to enable natural language incident interviews (chat)
app.post('/api/incidents/:id/chat', async (req, res) => {
  const { id } = req.params;
  const { message, history } = req.body;

  try {
    const { incidentCache, runChatAgent } = require('./agents/chatAgent');
    
    // Check cache first; if miss, run full SRE diagnostics pipeline
    if (!incidentCache.has(id)) {
      console.log(`Cache miss for incident [${id}]. Initializing telemetry diagnostics pipeline...`);
      const { getConnector } = require('./connectors');
      const connector = getConnector(process.env.CONNECTOR_TYPE);

      const fromTime = new Date(Date.now() - 25 * 60 * 1000).toISOString();
      const toTime = new Date().toISOString();

      const [logs, metrics, alertCount] = await Promise.all([
        connector.fetchLogs(id, { from: fromTime, to: toTime }),
        connector.fetchMetrics(id),
        connector.fetchAlerts(id)
      ]);

      const incidentBase = generateIncident(id);
      const incident = {
        ...incidentBase,
        alertCount
      };

      const { runTimelineAgent } = require('./agents/timelineAgent');
      const timeline = await runTimelineAgent({ logs, metrics, alerts: alertCount });

      const { runBlameAgent } = require('./agents/blameAgent');
      const blame = await runBlameAgent({
        timelineResult: timeline,
        metrics,
        logs,
        incidentStartAt: incident.startedAt
      });

      const { runFixAgent } = require('./agents/fixAgent');
      const fixes = await runFixAgent({
        blameResults: blame,
        timelineResult: timeline,
        incidentTitle: incident.title
      });

      const { synthesize } = require('./agents/narrativeSynthesizer');
      const narrative = synthesize({ timeline, blame, fixes, incident });

      incidentCache.set(id, { timeline, blame, narrative, incident });
    }

    // Call conversational AI agent
    const chatResult = await runChatAgent({ incidentId: id, message, history });
    res.json(chatResult);
  } catch (error) {
    console.error(`Error processing interview query for incident [${id}]:`, error);
    res.json({ reply: "NERVE encountered an error analyzing this incident. Please try again." });
  }
});

// Streaming chat endpoint for real-time AI responses
app.post('/api/incidents/:id/chat/stream', async (req, res) => {
  const { id } = req.params;
  const { message, history } = req.body;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const { incidentCache, streamChatAgent } = require('./agents/chatAgent');

    if (!incidentCache.has(id)) {
      const { getConnector } = require('./connectors');
      const connector = getConnector(process.env.CONNECTOR_TYPE);

      const fromTime = new Date(Date.now() - 25 * 60 * 1000).toISOString();
      const toTime = new Date().toISOString();

      const [logs, metrics, alertCount] = await Promise.all([
        connector.fetchLogs(id, { from: fromTime, to: toTime }),
        connector.fetchMetrics(id),
        connector.fetchAlerts(id)
      ]);

      const incidentBase = generateIncident(id);
      const incident = { ...incidentBase, alertCount };

      const { runTimelineAgent } = require('./agents/timelineAgent');
      const timeline = await runTimelineAgent({ logs, metrics, alerts: alertCount });

      const { runBlameAgent } = require('./agents/blameAgent');
      const blame = await runBlameAgent({
        timelineResult: timeline,
        metrics,
        logs,
        incidentStartAt: incident.startedAt
      });

      const { runFixAgent } = require('./agents/fixAgent');
      const fixes = await runFixAgent({
        blameResults: blame,
        timelineResult: timeline,
        incidentTitle: incident.title
      });

      const { synthesize } = require('./agents/narrativeSynthesizer');
      const narrative = synthesize({ timeline, blame, fixes, incident });

      incidentCache.set(id, { timeline, blame, narrative, incident });
    }

    await streamChatAgent({
      incidentId: id,
      message,
      history,
      onChunk: (text) => {
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    });

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (error) {
    console.error(`Error streaming interview query for incident [${id}]:`, error);
    res.write(`data: ${JSON.stringify({ text: 'NERVE encountered an error analyzing this incident. Please try again.', done: true })}\n\n`);
    res.end();
  }
});

// Diagnostic endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', service: 'NERVE-TELEMETRY-ENGINE' });
});

// Production API health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    connector: process.env.CONNECTOR_TYPE || 'mock',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Start the server
app.listen(PORT, () => {
  console.log(`NERVE mock data server running on port ${PORT}`);
});
