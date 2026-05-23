// Pure ESM import wrapper for node-fetch in CommonJS
const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));

/**
 * runFixAgent calls the Anthropic API to generate specific recovery steps.
 * Falls back to standard SRE commands if API keys are missing or calls fail.
 */
async function runFixAgent({ blameResults, timelineResult, incidentTitle }) {
  const top2 = (blameResults || []).slice(0, 2);

  const prompt = `You are an expert SRE. Here is an incident summary:
  Title: ${incidentTitle}
  Root cause services: ${top2.map(s => s.service + ' (score: ' + s.score + ')').join(', ')}
  Cascade chain: ${timelineResult.cascadeChain.join(' → ')}
  Duration: ${timelineResult.durationMinutes} minutes

  Return ONLY a raw JSON array. No markdown, no backticks, no explanation, no preamble.
  Each element: { "rank": number, "action": string, "command": string or null, "estimatedMinutes": number, "priority": "immediate"|"short-term"|"post-mortem" }
  Maximum 6 steps. Order by urgency. Commands should be exact bash or kubectl commands.`;

  let steps = [];
  let fallback = false;

  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    // Return early fallback if API key is not in environment to avoid redundant network attempts
    console.warn("ANTHROPIC_API_KEY is not defined in environment. Triggering baseline fallback mitigations.");
    steps = [
      { rank: 1, action: 'Check service logs for errors', command: 'kubectl logs -n production deployment/payment-service --tail=100', estimatedMinutes: 5, priority: 'immediate' },
      { rank: 2, action: 'Restart affected deployment', command: 'kubectl rollout restart deployment/payment-service -n production', estimatedMinutes: 3, priority: 'immediate' }
    ];
    fallback = true;
    return { steps, fallback };
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        system: 'You are an SRE expert. Return only a raw JSON array, no markdown, no backticks, nothing else.',
        messages: [{ role: 'user', content: prompt }]
      })
    });

    if (!response.ok) {
      throw new Error(`Anthropic API Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const raw = data.content[0].text;
    const cleaned = raw.replace(/```json|```/g, '').trim();
    steps = JSON.parse(cleaned);
    fallback = false;
  } catch (error) {
    console.error("AI fix generation failed. Falling back to SRE templates:", error);
    steps = [
      { rank: 1, action: 'Check service logs for errors', command: 'kubectl logs -n production deployment/payment-service --tail=100', estimatedMinutes: 5, priority: 'immediate' },
      { rank: 2, action: 'Restart affected deployment', command: 'kubectl rollout restart deployment/payment-service -n production', estimatedMinutes: 3, priority: 'immediate' }
    ];
    fallback = true;
  }

  return { steps, fallback };
}

module.exports = {
  runFixAgent
};
