/**
 * narrativeSynthesizer.js
 * Synchronously generates high-fidelity SRE briefings by compiling diagnostic agent outputs.
 * Written in CommonJS format.
 */

/**
 * Synthesizes a structured narrative story based on agent results.
 * @param {Object} input - { timeline, blame, fixes, incident }
 */
function synthesize({ timeline, blame, fixes, incident }) {
  // Guard against empty blame array, missing timeline, or null firstFailure
  if (!timeline || !timeline.firstFailure || !blame || blame.length === 0 || !incident) {
    return {
      headline: 'Incident analysis incomplete',
      story: 'Insufficient data to generate narrative.',
      actOfBlame: '',
      impactSummary: '',
      confidenceScore: 0,
      chapters: []
    };
  }

  const top = blame[0];

  // 1. Compile Headline
  const headline = `${top.service} caused a ${timeline.durationMinutes}-minute ${incident.severity} outage`;

  // 2. Compile Story
  const topTwo = blame.slice(0, 2).map(b => b.service).join(' and ');
  const time = new Date(timeline.firstFailure.at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const chain = timeline.cascadeChain.join(' → ');
  const story = `At ${time}, ${timeline.firstFailure.service} began emitting errors: "${timeline.firstFailure.description}". Within ${timeline.durationMinutes} minutes, the failure cascaded through ${chain}. Root cause analysis identified ${topTwo} as primary contributors. The incident affected ${incident.affectedServices.length} services across ${incident.region}.`;

  // 3. Compile Act of Blame
  const firstReason = top.reasons && top.reasons.length > 0 ? top.reasons[0] : 'anomalous telemetry indicators';
  const actOfBlame = `${top.service} is the primary suspect with a blame score of ${top.score}/100 (${top.confidence} confidence): ${firstReason}.`;

  // 4. Compile Impact Summary
  const errorCount = timeline.events ? timeline.events.length : 0;
  const impactSummary = `${incident.affectedServices.length} services affected, ${errorCount} error events logged, ${timeline.durationMinutes} minutes total duration`;

  // 5. Compile Confidence Score
  const topThree = blame.slice(0, 3);
  const sumScore = topThree.reduce((sum, b) => sum + b.score, 0);
  const confidenceScore = Math.round(sumScore / Math.min(blame.length, 3));

  // 6. Compile Chapters
  const chapters = (timeline.events || []).map(e => ({
    time: new Date(e.at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    title: `${e.service} — ${e.type}`,
    detail: e.description
  }));

  return {
    headline,
    story,
    actOfBlame,
    impactSummary,
    confidenceScore,
    chapters
  };
}

module.exports = {
  synthesize
};
