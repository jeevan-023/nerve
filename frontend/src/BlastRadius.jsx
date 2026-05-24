import React, { useState } from 'react';

const SURROUNDING = [
  { id: 'api-gateway', angle: -90 },
  { id: 'auth-service', angle: 0 },
  { id: 'order-service', angle: 90 },
  { id: 'notification-service', angle: 180 },
];

const CENTER = { x: 400, y: 200 };
const RADIUS = 140;

function getNodeColor(score, isCenter) {
  if (isCenter) return '#ef4444';
  if (score >= 60) return '#dc2626';
  if (score >= 30) return '#eab308';
  return '#6b7280';
}

function getFailPercent(score, isCenter) {
  if (isCenter) return Math.max(score, 85);
  return Math.max(0, Math.min(100, score));
}

function BlastRadius({ blame, onServiceClick }) {
  const [tooltip, setTooltip] = useState(null);

  const blameMap = Object.fromEntries((blame || []).map(b => [b.service, b]));
  const centerBlame = blameMap['payment-service'] || { score: 90, confidence: 'high', reasons: ['Root failure node'] };

  const nodes = [
    { id: 'payment-service', x: CENTER.x, y: CENTER.y, radius: 32, isCenter: true, ...centerBlame },
    ...SURROUNDING.map(({ id, angle }) => {
      const rad = (angle * Math.PI) / 180;
      const entry = blameMap[id] || { score: 0, confidence: 'low', reasons: ['No impact detected'] };
      return {
        id,
        x: CENTER.x + RADIUS * Math.cos(rad),
        y: CENTER.y + RADIUS * Math.sin(rad),
        radius: 22,
        isCenter: false,
        ...entry,
      };
    }),
  ];

  const handleNodeHover = (node, event) => {
    const rect = event.currentTarget.closest('svg').getBoundingClientRect();
    const failPct = getFailPercent(node.score, node.isCenter);
    setTooltip({
      x: event.clientX - rect.left + 12,
      y: event.clientY - rect.top + 12,
      label: node.id,
      failPct,
    });
  };

  return (
    <div className="relative bg-[#0a0b10] border border-gray-800 rounded-xl overflow-hidden shadow-inner">
      <div className="absolute top-3 left-4 text-[10px] font-mono text-gray-500 uppercase tracking-widest pointer-events-none select-none flex items-center gap-1.5 z-10">
        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
        Blast Radius Topology — payment-service origin
      </div>

      <svg viewBox="0 0 800 400" className="w-full h-[400px]">
        <defs>
          <marker
            id="blast-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M2 1L8 5L2 9" fill="none" stroke="#ef4444" strokeWidth="1.5" />
          </marker>
          <filter id="center-glow">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {SURROUNDING.map(({ id, angle }) => {
          const rad = (angle * Math.PI) / 180;
          const tx = CENTER.x + (RADIUS - 28) * Math.cos(rad);
          const ty = CENTER.y + (RADIUS - 28) * Math.sin(rad);
          const sx = CENTER.x + 34 * Math.cos(rad);
          const sy = CENTER.y + 34 * Math.sin(rad);
          return (
            <line
              key={`link-${id}`}
              x1={sx}
              y1={sy}
              x2={tx}
              y2={ty}
              stroke="#475569"
              strokeWidth="1.5"
              strokeDasharray="5,4"
              markerEnd="url(#blast-arrow)"
            />
          );
        })}

        <circle
          cx={CENTER.x}
          cy={CENTER.y}
          r="32"
          fill="none"
          stroke="#ef4444"
          strokeWidth="2"
          className="blast-pulse-ring"
        />

        {nodes.map(node => (
          <g key={node.id}>
            <circle
              cx={node.x}
              cy={node.y}
              r={node.radius}
              fill={getNodeColor(node.score, node.isCenter)}
              stroke="#1e293b"
              strokeWidth="2.5"
              className="cursor-pointer transition-all duration-150 hover:brightness-125"
              style={node.isCenter ? { filter: 'url(#center-glow)' } : undefined}
              onMouseEnter={e => handleNodeHover(node, e)}
              onMouseMove={e => handleNodeHover(node, e)}
              onMouseLeave={() => setTooltip(null)}
              onClick={() => onServiceClick?.(node.id)}
            />
            <text
              x={node.x}
              y={node.y + node.radius + 14}
              textAnchor="middle"
              fill="#ffffff"
              fontSize="10"
              fontFamily="ui-monospace, monospace"
              fontWeight={node.isCenter ? 'bold' : 'normal'}
              className="pointer-events-none select-none"
            >
              {node.id.replace('-service', '')}
            </text>
          </g>
        ))}
      </svg>

      {tooltip && (
        <div
          className="absolute pointer-events-none z-50 bg-slate-900 border border-gray-700 rounded-lg px-3 py-2 text-[11px] text-white shadow-xl max-w-[200px]"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <div className="font-mono font-bold border-b border-gray-600 pb-1 mb-1">{tooltip.label}</div>
          <div className="text-red-400 font-semibold">{tooltip.failPct}% requests failing</div>
        </div>
      )}
    </div>
  );
}

export default BlastRadius;
