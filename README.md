# NERVE

## What is NERVE
NERVE (Narrative Engine for Real-time Vulnerability Explanation) is an AI-powered SRE tool that analyzes incidents, identifies root causes, and generates a readable incident story with a ranked fix playbook — all in under 30 seconds.

## Architecture
- **Timeline Agent**: reconstructs the event sequence from logs
- **Blame Agent**: scores each service for fault likelihood
- **Fix Agent**: calls Claude API to generate a ranked remediation playbook
- **Narrative Synthesizer**: merges all outputs into a human-readable incident story
- **Chat Agent**: lets SREs interview the incident in natural language

## Quick start
```bash
git clone <repo>
cd nerve
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY
docker-compose up --build
# Open http://localhost:5173
```

## Connecting to real Datadog
1. Get your API key: https://app.datadoghq.com/account/settings#api
2. Get your Application key: https://app.datadoghq.com/access/application-keys
3. In `.env`: set `DD_API_KEY`, `DD_APP_KEY`, and `CONNECTOR_TYPE=datadog`
4. Restart: `docker-compose restart nerve-backend`

## How to add a new connector (e.g. New Relic)
1. Create `connectors/newrelic.js` extending `BaseConnector` from `connectors/base.js`
2. Implement `fetchLogs`, `fetchMetrics`, `fetchAlerts` returning the normalized shape
3. Add `'newrelic'` case to the `getConnector` factory in `connectors/index.js`
4. Set `CONNECTOR_TYPE=newrelic` in `.env`

## Example chat questions
- "What caused this outage?"
- "Which team owns the root cause service?"
- "What kubectl commands should I run right now?"
- "What's the blast radius of this failure?"
- "Write a post-mortem summary for this incident"

## Known limitations
- Mock data covers 4 services; real connector results vary by your setup
- Incident cache is in-memory and resets on backend restart
- Fix playbook requires a valid `ANTHROPIC_API_KEY`; falls back to 2 generic steps
- No authentication on API endpoints — add middleware before production use
