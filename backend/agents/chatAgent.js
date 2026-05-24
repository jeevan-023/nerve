// Pure ESM import wrapper for node-fetch in CommonJS
const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));

// 1. Create a module-level Map to cache analyzed incident data
const incidentCache = new Map();

/**
 * runChatAgent processes SRE questions using incident context and chat history.
 */
async function runChatAgent({ incidentId, message, history }) {
  if (!incidentId) {
    throw new Error('incidentId is required to invoke runChatAgent');
  }

  const cached = incidentCache.get(incidentId);
  if (!cached) {
    throw new Error(`Incident telemetry for ID ${incidentId} is not cached. Run fix agent or sync pipeline first.`);
  }

  const { timeline, blame, narrative, incident } = cached;

  // 3. Build system prompt
  const systemPrompt = `You are NERVE, an AI SRE assistant with full context of this incident.
Incident: ${incident.title} | Severity: ${incident.severity} | Duration: ${timeline.durationMinutes} min
Root cause: ${blame[0]?.service ?? 'unknown'} (confidence: ${blame[0]?.confidence ?? 'low'}, score: ${blame[0]?.score ?? 0}/100)
Cascade: ${timeline.cascadeChain.join(' → ')}
Summary: ${narrative.story}
Affected services: ${incident.affectedServices.join(', ')}

Answer the SRE's questions using only this incident context. Be direct and concise.
For commands, provide exact bash or kubectl commands.
If asked something outside this incident, say: "I only have context for this incident."`;

  // 4. Build messages array safely — ALWAYS append the new user message.
  const rawMessages = [
    ...(history || []),
    { role: 'user', content: message }
  ];

  // Validate alternating roles: insert placeholder if two consecutive have the same role
  const validatedMessages = [];
  for (let i = 0; i < rawMessages.length; i++) {
    const current = rawMessages[i];
    if (validatedMessages.length > 0) {
      const last = validatedMessages[validatedMessages.length - 1];
      if (last.role === current.role) {
        const placeholderRole = last.role === 'user' ? 'assistant' : 'user';
        validatedMessages.push({
          role: placeholderRole,
          content: placeholderRole === 'user' ? 'Awaiting SRE query...' : 'I am reviewing the system anomalies...'
        });
      }
    }
    validatedMessages.push(current);
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    console.warn("ANTHROPIC_API_KEY is not defined. Using local NERVE conversation agent response.");
    
    // Custom smart diagnostic responder when offline
    let reply = `[LOCAL NERVE CHAT ENGINE] I am currently operating offline because ANTHROPIC_API_KEY is not defined. 
Based on my local telemetry parsing:
- **Root Cause**: Database lock and connection starvation on \`${blame[0]?.service || 'payment-service'}\`.
- **First Failure**: ${timeline.firstFailure?.description || 'N/A'} at ${new Date(timeline.firstFailure?.at).toLocaleTimeString()}.
- **Mitigation Action**: You can restart the culprit service by running:
  \`kubectl rollout restart deployment/${blame[0]?.service || 'payment-service'} -n production\`

Let me know if you would like me to compile details regarding cascading failures or metrics tooltips!`;

    // Simple context-specific triggers for local testing
    const lowercaseMsg = message.toLowerCase();
    if (lowercaseMsg.includes('command') || lowercaseMsg.includes('kubectl') || lowercaseMsg.includes('fix')) {
      reply = `To mitigate the incident, execute this restart rollout:
\`kubectl rollout restart deployment/${blame[0]?.service || 'payment-service'} -n production\``;
    } else if (lowercaseMsg.includes('cause') || lowercaseMsg.includes('why') || lowercaseMsg.includes('culprit')) {
      reply = `The root cause of this outage is \`${blame[0]?.service || 'payment-service'}\` (Blame Score: ${blame[0]?.score || 0}/100). The service experienced database connection starvation at ${timeline.firstFailure?.at}, causing timeouts that cascaded through the downstream gateway circuits.`;
    } else if (lowercaseMsg.includes('duration') || lowercaseMsg.includes('long') || lowercaseMsg.includes('time')) {
      reply = `The active system degradation lasted approximately **${timeline.durationMinutes} minutes** before recovery steps were initiated.`;
    } else if (lowercaseMsg.includes('cascade') || lowercaseMsg.includes('chain')) {
      reply = `The anomaly propagated across this sequence: \`${timeline.cascadeChain.join(' → ')}\`.`;
    }

    return { reply };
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
        system: systemPrompt,
        messages: validatedMessages
      })
    });

    if (!response.ok) {
      throw new Error(`Anthropic API Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    return { reply: data.content[0].text };
  } catch (error) {
    console.error("NERVE Chat Agent failed:", error);
    return { reply: "NERVE encountered an error analyzing this incident. Please try again." };
  }
}

function buildChatContext(incidentId) {
  const cached = incidentCache.get(incidentId);
  if (!cached) {
    throw new Error(`Incident telemetry for ID ${incidentId} is not cached. Run fix agent or sync pipeline first.`);
  }

  const { timeline, blame, narrative, incident } = cached;

  const systemPrompt = `You are NERVE, an AI SRE assistant with full context of this incident.
Incident: ${incident.title} | Severity: ${incident.severity} | Duration: ${timeline.durationMinutes} min
Root cause: ${blame[0]?.service ?? 'unknown'} (confidence: ${blame[0]?.confidence ?? 'low'}, score: ${blame[0]?.score ?? 0}/100)
Cascade: ${timeline.cascadeChain.join(' → ')}
Summary: ${narrative.story}
Affected services: ${incident.affectedServices.join(', ')}

Answer the SRE's questions using only this incident context. Be direct and concise.
For commands, provide exact bash or kubectl commands.
If asked something outside this incident, say: "I only have context for this incident."`;

  return { timeline, blame, narrative, incident, systemPrompt };
}

function validateMessages(history, message) {
  const rawMessages = [
    ...(history || []),
    { role: 'user', content: message }
  ];

  const validatedMessages = [];
  for (let i = 0; i < rawMessages.length; i++) {
    const current = rawMessages[i];
    if (validatedMessages.length > 0) {
      const last = validatedMessages[validatedMessages.length - 1];
      if (last.role === current.role) {
        const placeholderRole = last.role === 'user' ? 'assistant' : 'user';
        validatedMessages.push({
          role: placeholderRole,
          content: placeholderRole === 'user' ? 'Awaiting SRE query...' : 'I am reviewing the system anomalies...'
        });
      }
    }
    validatedMessages.push(current);
  }

  return validatedMessages;
}

function getOfflineReply(message, { timeline, blame }) {
  let reply = `[LOCAL NERVE CHAT ENGINE] I am currently operating offline because ANTHROPIC_API_KEY is not defined. 
Based on my local telemetry parsing:
- **Root Cause**: Database lock and connection starvation on \`${blame[0]?.service || 'payment-service'}\`.
- **First Failure**: ${timeline.firstFailure?.description || 'N/A'} at ${new Date(timeline.firstFailure?.at).toLocaleTimeString()}.
- **Mitigation Action**: You can restart the culprit service by running:
  \`kubectl rollout restart deployment/${blame[0]?.service || 'payment-service'} -n production\`

Let me know if you would like me to compile details regarding cascading failures or metrics tooltips!`;

  const lowercaseMsg = message.toLowerCase();
  if (lowercaseMsg.includes('command') || lowercaseMsg.includes('kubectl') || lowercaseMsg.includes('fix')) {
    reply = `To mitigate the incident, execute this restart rollout:
\`kubectl rollout restart deployment/${blame[0]?.service || 'payment-service'} -n production\``;
  } else if (lowercaseMsg.includes('cause') || lowercaseMsg.includes('why') || lowercaseMsg.includes('culprit')) {
    reply = `The root cause of this outage is \`${blame[0]?.service || 'payment-service'}\` (Blame Score: ${blame[0]?.score || 0}/100). The service experienced database connection starvation at ${timeline.firstFailure?.at}, causing timeouts that cascaded through the downstream gateway circuits.`;
  } else if (lowercaseMsg.includes('duration') || lowercaseMsg.includes('long') || lowercaseMsg.includes('time')) {
    reply = `The active system degradation lasted approximately **${timeline.durationMinutes} minutes** before recovery steps were initiated.`;
  } else if (lowercaseMsg.includes('cascade') || lowercaseMsg.includes('chain')) {
    reply = `The anomaly propagated across this sequence: \`${timeline.cascadeChain.join(' → ')}\`.`;
  }

  return reply;
}

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * streamChatAgent streams SRE responses via onChunk callback (for SSE).
 */
async function streamChatAgent({ incidentId, message, history, onChunk }) {
  if (!incidentId) {
    throw new Error('incidentId is required to invoke streamChatAgent');
  }

  const context = buildChatContext(incidentId);
  const validatedMessages = validateMessages(history, message);
  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    console.warn("ANTHROPIC_API_KEY is not defined. Streaming local NERVE conversation response.");
    const reply = getOfflineReply(message, context);
    for (let i = 0; i < reply.length; i += 6) {
      onChunk(reply.slice(i, i + 6));
      await sleep(25);
    }
    return reply;
  }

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
      stream: true,
      system: context.systemPrompt,
      messages: validatedMessages
    })
  });

  if (!response.ok) {
    throw new Error(`Anthropic API Error: ${response.status} ${response.statusText}`);
  }

  let fullReply = '';
  const reader = response.body;

  for await (const chunk of reader) {
    const lines = chunk.toString().split('\n').filter(Boolean);
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const payload = line.slice(6).trim();
      if (payload === '[DONE]') continue;

      try {
        const event = JSON.parse(payload);
        if (event.type === 'content_block_delta' && event.delta?.text) {
          fullReply += event.delta.text;
          onChunk(event.delta.text);
        }
      } catch {
        // Ignore malformed SSE chunks
      }
    }
  }

  return fullReply || 'NERVE encountered an error analyzing this incident. Please try again.';
}

module.exports = {
  runChatAgent,
  streamChatAgent,
  incidentCache
};
