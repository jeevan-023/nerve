import React, { useState, useEffect, useRef, useMemo } from 'react';
import BlastRadius from './BlastRadius';

const ERROR_RATE_SERIES = {
  payment: [2, 3, 4, 5, 58, 52, 45, 38, 28, 18, 12, 8, 5, 4, 3, 2],
  gateway: [2, 2, 3, 4, 12, 28, 35, 40, 32, 22, 15, 10, 6, 4, 3, 2],
  auth: [1, 2, 2, 3, 4, 5, 6, 8, 22, 28, 25, 18, 12, 8, 5, 3],
};

const CHART_LEFT = 50;
const CHART_RIGHT = 780;
const CHART_TOP = 20;
const CHART_BOTTOM = 170;
const CHART_HEIGHT = CHART_BOTTOM - CHART_TOP;

function scaleY(value, yMax) {
  return CHART_BOTTOM - (value / yMax) * CHART_HEIGHT;
}

function buildLinePath(values, yMax) {
  const step = (CHART_RIGHT - CHART_LEFT) / (values.length - 1);
  return values.map((v, i) => {
    const x = CHART_LEFT + i * step;
    const y = scaleY(v, yMax);
    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');
}

function buildAreaPath(values, yMax) {
  const line = buildLinePath(values, yMax);
  const lastX = CHART_RIGHT;
  return `${line} L ${lastX} ${CHART_BOTTOM} L ${CHART_LEFT} ${CHART_BOTTOM} Z`;
}

const INCIDENT_LIST = [
  { id: 'INC-001', title: 'Payment DB pool exhaustion', severity: 'P1' },
  { id: 'INC-002', title: 'Auth token validation timeouts', severity: 'P2' },
  { id: 'INC-003', title: 'Gateway rate limiter fault', severity: 'P3' },
];

const INCIDENT_CONTEXT = {
  'INC-001': 'payment-service DB pool exhausted',
  'INC-002': 'auth-service JWT validation timeouts',
  'INC-003': 'api-gateway rate limiter blocking requests',
};

const INITIAL_SERVICES = [
  { name: 'payment-service', status: 'Degraded', desc: 'P1 Anomaly - DB starvation', color: 'bg-red-500', glow: 'shadow-[0_0_12px_rgba(239,68,68,0.5)]', badgeColor: 'text-red-400 border-red-500/20 bg-red-950/20', latency: 4200, uptime: 99.21, incidentId: 'INC-001', healthy: false },
  { name: 'api-gateway', status: 'Warning', desc: '503 Gateway Circuit Open', color: 'bg-amber-500', glow: 'shadow-[0_0_12px_rgba(245,158,11,0.5)]', badgeColor: 'text-amber-400 border-amber-500/20 bg-amber-950/20', latency: 1100, uptime: 98.74, incidentId: 'INC-001', healthy: false },
  { name: 'auth-service', status: 'Warning', desc: 'JWT Validation Latency Spikes', color: 'bg-amber-500', glow: 'shadow-[0_0_12px_rgba(245,158,11,0.5)]', badgeColor: 'text-amber-400 border-amber-500/20 bg-amber-950/20', latency: 980, uptime: 99.08, incidentId: 'INC-002', healthy: false },
  { name: 'order-service', status: 'Operational', desc: 'All transactions running normally', color: 'bg-emerald-500', glow: 'shadow-[0_0_12px_rgba(16,185,129,0.5)]', badgeColor: 'text-emerald-400 border-emerald-500/20 bg-emerald-950/20', latency: 95, uptime: 99.97, healthy: true },
  { name: 'notification-service', status: 'Operational', desc: 'Email/SMS webhook dispatchers green', color: 'bg-emerald-500', glow: 'shadow-[0_0_12px_rgba(16,185,129,0.5)]', badgeColor: 'text-emerald-400 border-emerald-500/20 bg-emerald-950/20', latency: 72, uptime: 99.99, healthy: true },
];

function clampScore(score) {
  return Math.max(0, Math.min(100, score ?? 0));
}

function App() {
  const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';
  
  // Set default page view to 'home'
  const [activeIncidentId, setActiveIncidentId] = useState('home');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false); // Default false for home page
  const [error, setError] = useState(false);

  // Toggle tab view: 'mitigation' or 'blast_radius'
  const [activeTab, setActiveTab] = useState('mitigation');

  // Conversational Chat Panel states
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);

  // Staggered blame bar animation state
  const [animateBlame, setAnimateBlame] = useState(false);

  const [serviceHealth, setServiceHealth] = useState(INITIAL_SERVICES);
  const [dashboardStats, setDashboardStats] = useState({
    activeIncidents: 3,
    mttr: 14.2,
    servicesAffected: 4,
    totalServices: 5,
    alertVolume: 47,
    resolvedToday: 89,
  });
  const [healthTooltip, setHealthTooltip] = useState(null);

  const chatEndRef = useRef(null);

  const chartYMax = useMemo(() => {
    const allValues = [
      ...ERROR_RATE_SERIES.payment,
      ...ERROR_RATE_SERIES.gateway,
      ...ERROR_RATE_SERIES.auth,
    ];
    const dataMax = Math.max(...allValues);
    return Math.ceil(dataMax * 1.1);
  }, []);

  const yAxisTicks = useMemo(() => {
    const step = chartYMax / 4;
    return [chartYMax, chartYMax - step, chartYMax - step * 2, chartYMax - step * 3, 0];
  }, [chartYMax]);

  // Core Data Fetch Effect with AbortController
  useEffect(() => {
    if (activeIncidentId === 'home') {
      setData(null);
      setLoading(false);
      setError(false);
      setAnimateBlame(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(false);
    setAnimateBlame(false);

    fetch(`${API}/api/incidents/${activeIncidentId}/fix`, {
      signal: controller.signal
    })
      .then(r => {
        if (!r.ok) throw new Error('API failure');
        return r.json();
      })
      .then(d => {
        setData(d);
        setLoading(false);
        // Reset chat history when changing active incident
        setChatHistory([]);
        // Trigger staggered bars slide-in animation
        setTimeout(() => setAnimateBlame(true), 100);
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          setError(true);
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeIncidentId, API]);

  useEffect(() => {
    if (activeIncidentId !== 'home') {
      setActiveTab('mitigation');
    }
  }, [activeIncidentId]);

  // Live dashboard simulation — update latency & stats every 8 seconds
  useEffect(() => {
    if (activeIncidentId !== 'home') return undefined;

    const interval = setInterval(() => {
      setServiceHealth(prev => {
        const idx = Math.floor(Math.random() * prev.length);
        return prev.map((svc, i) => {
          if (i !== idx) return svc;
          const delta = Math.round(Math.random() * 180 - 90);
          return {
            ...svc,
            latency: Math.max(40, Math.round(svc.latency + delta)),
            desc: svc.healthy
              ? svc.desc
              : `${svc.status} — p99 latency ${Math.max(40, Math.round(svc.latency + delta))}ms`,
          };
        });
      });

      setDashboardStats(prev => ({
        ...prev,
        mttr: parseFloat((prev.mttr + (Math.random() * 0.6 - 0.3)).toFixed(1)),
        alertVolume: Math.max(40, prev.alertVolume + Math.floor(Math.random() * 5 - 2)),
      }));
    }, 8000);

    return () => clearInterval(interval);
  }, [activeIncidentId]);

  // Reset chat when switching incidents
  useEffect(() => {
    setChatHistory([]);
  }, [activeIncidentId]);

  // Scroll to bottom of chat when messages update
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, chatLoading]);

  // Global Keyboard Shortcut Listener for pressing 'I' or 'i' to toggle chat
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore key shortcut if user is actively writing in input or textbox
      if (
        document.activeElement.tagName === 'INPUT' ||
        document.activeElement.tagName === 'TEXTAREA' ||
        document.activeElement.isContentEditable
      ) {
        return;
      }

      if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setChatOpen(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Pre-load Incident Context into SRE Chat window upon opening
  useEffect(() => {
    if (chatOpen && chatHistory.length === 0) {
      if (activeIncidentId === 'home') {
        setChatHistory([
          {
            role: 'assistant',
            content: 'NERVE Mission Control active. Select an incident in the sidebar to load telemetry context, or ask general SRE questions.'
          }
        ]);
      } else {
        const context = INCIDENT_CONTEXT[activeIncidentId] || 'incident telemetry loaded';
        setChatHistory([
          {
            role: 'assistant',
            content: `Incident ${activeIncidentId} context loaded. ${context}. Ask me anything.`
          }
        ]);
      }
    }
  }, [chatOpen, activeIncidentId]);

  const streamChatResponse = async (incidentId, userMsg, historyBeforeSend) => {
    setChatLoading(true);
    setChatHistory(prev => [...prev, { role: 'assistant', content: '' }]);

    try {
      const response = await fetch(`${API}/api/incidents/${incidentId}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMsg, history: historyBeforeSend }),
      });

      if (!response.ok) throw new Error('Chat stream failed');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullReply = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const payload = JSON.parse(line.slice(6));
            if (payload.text) {
              fullReply += payload.text;
              const snapshot = fullReply;
              setChatHistory(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: 'assistant', content: snapshot };
                return updated;
              });
            }
          } catch {
            // Ignore malformed SSE chunks
          }
        }
      }

      if (!fullReply) {
        setChatHistory(prev => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: 'assistant',
            content: 'NERVE encountered an error analyzing this incident. Please try again.',
          };
          return updated;
        });
      }
    } catch (err) {
      console.error(err);
      setChatHistory(prev => {
        const updated = [...prev];
        if (updated[updated.length - 1]?.role === 'assistant' && updated[updated.length - 1]?.content === '') {
          updated[updated.length - 1] = {
            role: 'assistant',
            content: 'NERVE encountered an error analyzing this incident. Please try again.',
          };
        } else {
          updated.push({
            role: 'assistant',
            content: 'NERVE encountered an error analyzing this incident. Please try again.',
          });
        }
        return updated;
      });
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendChatMessage = async (e) => {
    e.preventDefault();
    if (!chatMessage.trim() || chatLoading) return;

    const userMsg = chatMessage.trim();
    setChatMessage('');
    const historyBeforeSend = chatHistory;
    setChatHistory(prev => [...prev, { role: 'user', content: userMsg }]);

    const incidentId = activeIncidentId === 'home' ? 'INC-001' : activeIncidentId;
    await streamChatResponse(incidentId, userMsg, historyBeforeSend);
  };

  const handleServiceClick = async (serviceName) => {
    setChatOpen(true);
    const queryMessage = `Describe the vulnerability and failure factors for service: ${serviceName}`;
    const historyBeforeSend = chatHistory;
    setChatHistory(prev => [...prev, { role: 'user', content: queryMessage }]);
    setChatMessage('');

    const incidentId = activeIncidentId === 'home' ? 'INC-001' : activeIncidentId;
    await streamChatResponse(incidentId, queryMessage, historyBeforeSend);
  };

  const handleServiceCardClick = (svc) => {
    if (svc.healthy) return;
    setActiveIncidentId(svc.incidentId);
  };

  // Inline Copy-to-Clipboard logic
  const CopyButton = ({ text }) => {
    const [copied, setCopied] = useState(false);

    const handleCopy = () => {
      navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };

    return (
      <button
        onClick={handleCopy}
        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity bg-gray-900 hover:bg-gray-800 border border-gray-700 text-gray-300 text-[10px] font-mono px-2 py-1 rounded shadow cursor-pointer"
      >
        {copied ? 'Copied!' : 'Copy'}
      </button>
    );
  };

  // Render Premium SRE Home Dashboard Page
  const renderHomeDashboard = () => {
    const stats = [
      {
        title: "Active Incidents",
        value: String(dashboardStats.activeIncidents),
        subtext: "1 high-priority outage",
        color: "text-red-500",
        borderColor: "border-red-500/20",
        icon: "🚨",
        glowColor: "rgba(239, 68, 68, 0.12)"
      },
      {
        title: "MTTR (Mean Time to Resolution)",
        value: `${dashboardStats.mttr} min`,
        subtext: "-3.1 min (last 7 days)",
        color: "text-amber-500",
        borderColor: "border-amber-500/20",
        icon: "⏱️",
        glowColor: "rgba(245, 158, 11, 0.12)"
      },
      {
        title: "Services Affected",
        value: `${dashboardStats.servicesAffected} / ${dashboardStats.totalServices}`,
        subtext: "api-gateway, payment, auth...",
        color: "text-purple-500",
        borderColor: "border-purple-500/20",
        icon: "🔌",
        glowColor: "rgba(168, 85, 247, 0.12)"
      },
      {
        title: "Alert Volume",
        value: String(dashboardStats.alertVolume),
        subtext: `${dashboardStats.resolvedToday} resolved today`,
        color: "text-blue-500",
        borderColor: "border-blue-500/20",
        icon: "🔔",
        glowColor: "rgba(59, 130, 246, 0.12)"
      }
    ];

    const paymentPeakIdx = ERROR_RATE_SERIES.payment.indexOf(Math.max(...ERROR_RATE_SERIES.payment));
    const gatewayPeakIdx = ERROR_RATE_SERIES.gateway.indexOf(Math.max(...ERROR_RATE_SERIES.gateway));
    const authPeakIdx = ERROR_RATE_SERIES.auth.indexOf(Math.max(...ERROR_RATE_SERIES.auth));
    const step = (CHART_RIGHT - CHART_LEFT) / (ERROR_RATE_SERIES.payment.length - 1);
    const peakX = (idx) => CHART_LEFT + idx * step;

    return (
      <div className="p-6 flex flex-col gap-6 select-none animate-[fadeIn_0.5s_ease-out]">
        
        {/* Header Title */}
        <div className="border-b border-gray-800 pb-5">
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            📊 NERVE SRE Mission Control
          </h2>
          <p className="text-xs text-gray-400 mt-1 font-mono uppercase tracking-wider">
            Real-time multi-service telemetry overview and anomaly diagnostic console
          </p>
        </div>

        {/* 4 Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {stats.map((stat, i) => (
            <div 
              key={i} 
              className={`bg-gray-900/60 backdrop-blur border ${stat.borderColor} rounded-xl p-5 relative overflow-hidden group hover:scale-[1.02] transition-all duration-300`}
              style={{ boxShadow: `0 4px 20px ${stat.glowColor}` }}
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-white/5 to-transparent rounded-full -mr-8 -mt-8 group-hover:scale-110 transition-transform duration-500" />
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono font-bold text-gray-400 uppercase tracking-wider">{stat.title}</span>
                <span className="text-xl">{stat.icon}</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className={`text-3xl font-extrabold font-mono ${stat.color} tracking-tight`}>{stat.value}</span>
              </div>
              <p className="text-[10px] text-gray-500 mt-1.5 font-mono leading-relaxed">{stat.subtext}</p>
            </div>
          ))}
        </div>

        {/* Error Rate Chart Panel (last 60 min) */}
        <div className="bg-gray-900/40 border border-gray-850 rounded-xl p-5 shadow-lg relative">
          <div className="flex items-center justify-between border-b border-gray-800/60 pb-3 mb-5">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">📈 Multi-Service Anomaly Error Rates (Last 60 Min)</h3>
              <p className="text-[10px] text-gray-500 mt-0.5">Real-time error rate telemetry (%) across payment, auth, gateway, and order deployment sectors</p>
            </div>
            <div className="flex items-center gap-4 flex-wrap text-[10px] font-mono">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 bg-red-500 rounded-full" /> payment-service</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 bg-amber-500 rounded-full" /> api-gateway</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 bg-purple-500 rounded-full" /> auth-service</span>
            </div>
          </div>

          <div className="relative w-full h-[240px] mt-2 overflow-hidden">
            <svg className="w-full h-full" viewBox="0 0 800 220" preserveAspectRatio="none">
              <defs>
                <linearGradient id="payment-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.4"/>
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.0"/>
                </linearGradient>
                <linearGradient id="gateway-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.3"/>
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0"/>
                </linearGradient>
                <linearGradient id="auth-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#a855f7" stopOpacity="0.2"/>
                  <stop offset="100%" stopColor="#a855f7" stopOpacity="0.0"/>
                </linearGradient>
              </defs>

              {yAxisTicks.slice(0, 4).map((tick, i) => (
                <line
                  key={`grid-h-${i}`}
                  x1={CHART_LEFT}
                  y1={scaleY(tick, chartYMax)}
                  x2={CHART_RIGHT}
                  y2={scaleY(tick, chartYMax)}
                  className="stroke-gray-800/40"
                  strokeWidth="1"
                  strokeDasharray="3,3"
                />
              ))}
              <line x1={CHART_LEFT} y1={CHART_BOTTOM} x2={CHART_RIGHT} y2={CHART_BOTTOM} className="stroke-gray-800/60" strokeWidth="1" />

              {[170, 290, 410, 530, 650].map(x => (
                <line key={`grid-v-${x}`} x1={x} y1={CHART_TOP} x2={x} y2={CHART_BOTTOM} className="stroke-gray-850/40" strokeWidth="1" strokeDasharray="3,3" />
              ))}

              {yAxisTicks.map((tick, i) => (
                <text key={`ylabel-${i}`} x="40" y={scaleY(tick, chartYMax) + 4} className="fill-gray-600 font-mono text-[9px]" textAnchor="end">
                  {Math.round(tick)}%
                </text>
              ))}

              <path d={buildAreaPath(ERROR_RATE_SERIES.payment, chartYMax)} fill="url(#payment-grad)" />
              <path d={buildLinePath(ERROR_RATE_SERIES.payment, chartYMax)} fill="none" className="stroke-red-500" strokeWidth="2.5" />

              <path d={buildAreaPath(ERROR_RATE_SERIES.gateway, chartYMax)} fill="url(#gateway-grad)" />
              <path d={buildLinePath(ERROR_RATE_SERIES.gateway, chartYMax)} fill="none" className="stroke-amber-500" strokeWidth="2" />

              <path d={buildAreaPath(ERROR_RATE_SERIES.auth, chartYMax)} fill="url(#auth-grad)" />
              <path d={buildLinePath(ERROR_RATE_SERIES.auth, chartYMax)} fill="none" className="stroke-purple-500" strokeWidth="1.5" />

              <circle cx={peakX(paymentPeakIdx)} cy={scaleY(ERROR_RATE_SERIES.payment[paymentPeakIdx], chartYMax)} r="5" className="fill-red-500 stroke-gray-900" strokeWidth="1.5" />
              <circle cx={peakX(paymentPeakIdx)} cy={scaleY(ERROR_RATE_SERIES.payment[paymentPeakIdx], chartYMax)} r="10" className="fill-none stroke-red-500/40 animate-ping" strokeWidth="1" />
              <circle cx={peakX(gatewayPeakIdx)} cy={scaleY(ERROR_RATE_SERIES.gateway[gatewayPeakIdx], chartYMax)} r="4.5" className="fill-amber-500 stroke-gray-900" strokeWidth="1.5" />
              <circle cx={peakX(authPeakIdx)} cy={scaleY(ERROR_RATE_SERIES.auth[authPeakIdx], chartYMax)} r="4" className="fill-purple-500 stroke-gray-900" strokeWidth="1.5" />

              <g className="live-pulse-line">
                <line x1={CHART_LEFT} y1={CHART_TOP} x2={CHART_LEFT} y2={CHART_BOTTOM} stroke="#22d3ee" strokeWidth="1.5" strokeOpacity="0.7" />
              </g>
            </svg>

            <div className="flex justify-between pl-[40px] pr-[10px] mt-2 text-[9px] font-mono text-gray-500">
              <span>60m ago</span>
              <span>50m ago</span>
              <span>40m ago</span>
              <span>30m ago</span>
              <span>20m ago</span>
              <span>Now</span>
            </div>
          </div>
        </div>

        {/* Service Health Grid with Colored Status Dots */}
        <div className="bg-gray-900/40 border border-gray-850 rounded-xl p-5 shadow-lg">
          <div className="border-b border-gray-800/60 pb-3 mb-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">🩺 Service Health Matrix</h3>
            <p className="text-[10px] text-gray-500 mt-0.5">Current operational state and diagnostic logs across key SRE deployment nodes</p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {serviceHealth.map(svc => (
              <div
                key={svc.name}
                role="button"
                tabIndex={0}
                onClick={() => handleServiceCardClick(svc)}
                onKeyDown={e => { if (e.key === 'Enter') handleServiceCardClick(svc); }}
                onMouseEnter={() => svc.healthy && setHealthTooltip(svc.name)}
                onMouseLeave={() => setHealthTooltip(null)}
                className={`bg-black/20 border border-gray-850 p-4 rounded-xl transition-all flex flex-col gap-2 relative overflow-hidden group ${
                  svc.healthy ? 'cursor-default' : 'cursor-pointer hover:border-red-500/40 hover:bg-red-950/10'
                }`}
              >
                {healthTooltip === svc.name && svc.healthy && (
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 bg-gray-900 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono px-2 py-1 rounded shadow-lg whitespace-nowrap">
                    {svc.uptime}% uptime (30d)
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-white truncate max-w-[120px]">{svc.name.replace('-service', '')}</span>
                  <span className={`w-2.5 h-2.5 rounded-full ${svc.color} ${svc.glow}`} />
                </div>
                <div className={`text-[9px] font-mono font-bold uppercase tracking-wider py-0.5 px-2 rounded border self-start ${svc.badgeColor}`}>
                  {svc.status}
                </div>
                <p className="text-[10px] text-slate-400 leading-normal font-sans mt-1">
                  {svc.desc}
                </p>
                <p className="text-[9px] font-mono text-gray-500">p99: {svc.latency}ms</p>
              </div>
            ))}
          </div>
        </div>

        {/* Call to Triage active ticket */}
        <div className="bg-gray-900/30 border border-gray-850 rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="max-w-xl">
            <h4 className="text-sm font-bold text-white font-mono flex items-center gap-1.5">
              <span>🚨</span> Triage Active Outage In Progress
            </h4>
            <p className="text-xs text-gray-400 mt-1 leading-relaxed">
              NERVE has successfully mapped the checkout failure sequence. Timelines and automated blame maps are pre-compiled for INC-001, INC-002, and INC-003. Select an incident in the sidebar to review root causes and deploy playbooks immediately.
            </p>
          </div>
          <button
            onClick={() => setActiveIncidentId('INC-001')}
            className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-5 py-2.5 rounded-lg select-none transition-all shadow-[0_0_15px_rgba(239,68,68,0.25)] shrink-0 cursor-pointer hover:scale-105"
          >
            Investigate INC-001 →
          </button>
        </div>

      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-gray-955 text-gray-100 overflow-hidden font-sans">
      
      {/* 1. SIDEBAR (bg-gray-900, w-60) */}
      <aside className="w-60 bg-gray-900 border-r border-gray-800 flex flex-col justify-between shrink-0 select-none">
        <div>
          {/* Header */}
          <div className="p-6 border-b border-gray-800">
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <span className="text-red-500">⚡</span> NERVE
            </h1>
            <p className="text-gray-400 text-xs mt-1 font-mono tracking-wider uppercase">
              Incident Analyzer
            </p>
          </div>

          {/* Navigation Sections */}
          <nav className="p-4 flex flex-col gap-2">
            {/* Global dashboard link */}
            <div
              onClick={() => setActiveIncidentId('home')}
              className={`px-3 py-2.5 rounded text-sm transition-all cursor-pointer border-l-2 mb-3 flex items-center gap-2 ${
                activeIncidentId === 'home'
                  ? 'bg-red-955/40 text-white font-semibold border-red-500'
                  : 'text-gray-400 border-transparent hover:bg-gray-800 hover:text-white'
              }`}
            >
              <span>📊</span> Dashboard Home
            </div>

            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest px-3 mb-1">
              Active Incidents
            </span>
            {INCIDENT_LIST.map(inc => {
              const isActive = activeIncidentId === inc.id;
              return (
                <div
                  key={inc.id}
                  onClick={() => setActiveIncidentId(inc.id)}
                  className={`px-3 py-2.5 rounded text-sm transition-all cursor-pointer border-l-2 ${
                    isActive
                      ? 'bg-red-955/40 text-white font-semibold border-red-500'
                      : 'text-gray-400 border-transparent hover:bg-gray-800 hover:text-white'
                  }`}
                >
                  <div className="font-mono">{inc.id}</div>
                  <div className="text-[10px] text-gray-500 mt-0.5 truncate">{inc.title}</div>
                  <span className={`text-[9px] font-bold mt-1 inline-block px-1.5 py-0.5 rounded ${
                    inc.severity === 'P1' ? 'bg-red-900/40 text-red-400' :
                    inc.severity === 'P2' ? 'bg-amber-900/40 text-amber-400' :
                    'bg-yellow-900/40 text-yellow-400'
                  }`}>{inc.severity}</span>
                </div>
              );
            })}
          </nav>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-800 text-[10px] font-mono text-gray-600">
          NERVE Platform v1.0.0
          <div className="mt-1 text-[9px] text-gray-700">Press "I" to Chat</div>
        </div>
      </aside>

      {/* 2. MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col overflow-y-auto relative bg-gray-950">
        
        {/* Loading Spinner */}
        {loading && (
          <div className="flex-1 flex flex-col items-center justify-center py-20 gap-4">
            <div className="animate-spin border-4 border-t-transparent border-red-500 rounded-full w-10 h-10" />
            <p className="text-xs font-mono text-gray-500 uppercase tracking-widest">
              NERVE compiling incident diagnostics...
            </p>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="p-6">
            <div className="bg-red-900/30 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg text-sm font-medium">
              NERVE could not analyze this incident. Check backend connection.
            </div>
          </div>
        )}

        {/* Home Dashboard View */}
        {!loading && !error && activeIncidentId === 'home' && renderHomeDashboard()}

        {/* Detailed Anomaly Diagnostics Output */}
        {!loading && !error && activeIncidentId !== 'home' && data && (
          <div className="flex flex-col">
            
            {/* SECTION 1: Incident Header */}
            <section className="bg-gray-900 p-6 border-b border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              
              {/* Left Side: Headline and Badges */}
              <div className="flex-1 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-white text-xs font-mono font-bold px-2 py-1 rounded bg-gray-800 border border-gray-700">
                    {data.incident.id}
                  </span>
                  <span className={`text-white text-xs font-bold px-2 py-1 rounded tracking-wider ${
                    data.incident.severity === 'P1' ? 'bg-red-600' :
                    data.incident.severity === 'P2' ? 'bg-amber-600' : 'bg-yellow-600'
                  }`}>
                    SEVERITY {data.incident.severity}
                  </span>
                  <span className="text-gray-400 text-sm font-mono">
                    Region: {data.incident.region}
                  </span>
                  <span className="text-gray-500 text-sm hidden sm:inline">•</span>
                  <span className="text-gray-400 text-sm font-mono">
                    Started: {new Date(data.incident.startedAt).toLocaleString('en-US')}
                  </span>
                </div>
                
                <div className="flex items-center gap-4 mt-1">
                  {(() => {
                    const confidenceScore = data.narrative?.confidenceScore ?? 92;
                    return (
                  <div className="relative flex items-center justify-center shrink-0 w-14 h-14 bg-gray-950 border border-gray-800 rounded-lg p-1 shadow-[0_0_15px_rgba(16,185,129,0.1)]">
                    <svg className="w-full h-full transform -rotate-90">
                      <circle
                        cx="24"
                        cy="24"
                        r="18"
                        className="stroke-gray-800 fill-none"
                        strokeWidth="3.5"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r="18"
                        className="stroke-emerald-500 fill-none"
                        strokeWidth="3.5"
                        strokeDasharray={2 * Math.PI * 18}
                        strokeDashoffset={2 * Math.PI * 18 - (confidenceScore / 100) * (2 * Math.PI * 18)}
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="absolute flex flex-col items-center justify-center">
                      <span className="text-[10px] font-mono font-bold text-emerald-400">{confidenceScore}%</span>
                    </div>
                  </div>
                    );
                  })()}

                  <div>
                    <div className="text-[9px] font-mono font-bold text-slate-500 uppercase tracking-widest leading-none mb-1">NERVE Confidence Ring</div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white leading-tight">
                      {data.narrative.headline}
                    </h2>
                  </div>
                </div>

              </div>

              {/* Right Side: Quick Action Button */}
              <button 
                onClick={() => setChatOpen(true)}
                className="bg-red-955/40 hover:bg-red-900/30 text-red-400 border border-red-500/30 font-semibold px-4 py-2.5 rounded-lg text-xs uppercase tracking-wider shrink-0 transition-all cursor-pointer flex items-center gap-2 self-start sm:self-center"
              >
                <span>💬</span> Interview Outage
              </button>
            </section>

            {/* TAB SELECTORS */}
            <div className="flex items-center gap-2 border-b border-gray-800 bg-gray-900/20 px-6 py-3">
              <button 
                onClick={() => setActiveTab('mitigation')} 
                className={`px-4 py-2 text-xs uppercase tracking-wider font-bold rounded-lg border transition-all cursor-pointer ${
                  activeTab === 'mitigation' 
                    ? 'bg-red-955/40 text-red-400 border-red-500/30' 
                    : 'bg-transparent text-gray-400 border-transparent hover:text-white hover:bg-gray-850'
                }`}
              >
                📋 Mitigation View
              </button>
              <button 
                onClick={() => setActiveTab('blast_radius')} 
                className={`px-4 py-2 text-xs uppercase tracking-wider font-bold rounded-lg border transition-all cursor-pointer ${
                  activeTab === 'blast_radius' 
                    ? 'bg-red-955/40 text-red-400 border-red-500/30' 
                    : 'bg-transparent text-gray-400 border-transparent hover:text-white hover:bg-gray-850'
                }`}
              >
                💥 Blast Radius View
              </button>
            </div>

            {activeTab === 'blast_radius' ? (
              <section className="p-6">
                <h3 className="text-lg font-semibold text-white mb-4">
                  Blast Radius Topology Simulation
                </h3>
                <BlastRadius 
                  blame={data.blame} 
                  onServiceClick={handleServiceClick} 
                />
              </section>
            ) : (
              <>
                {/* SECTION 2: Blame Map with Slide-in Staggered Animations */}
                <section className="p-6 border-b border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-4">
                    Blame map
                  </h3>
                  
                  <div className="flex flex-col gap-4 max-w-3xl">
                    {data.blame.map((item, idx) => {
                      const isTop = idx === 0;
                      const score = clampScore(item.score);
                      return (
                        <div key={item.service} className="flex items-center gap-3">
                          <span className="text-gray-300 w-36 text-sm truncate font-mono">
                            {item.service}
                          </span>
                          <div className="flex-1 bg-gray-800 rounded h-3 overflow-hidden">
                            <div
                              className={`h-full rounded transition-all duration-[1s] ease-[cubic-bezier(0.16,1,0.3,1)] ${
                                isTop ? 'bg-red-500' : 'bg-amber-500'
                              }`}
                              style={{
                                width: animateBlame ? `${score}%` : '0%',
                                transitionDelay: `${idx * 100}ms`
                              }}
                            />
                          </div>
                          <span className="text-white text-sm w-8 text-right font-mono font-bold">
                            {score}
                          </span>
                          
                          {/* Confidence Badge */}
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border shrink-0 ${
                            item.confidence === 'high' ? 'bg-green-950/40 text-green-300 border-green-800/40' :
                            item.confidence === 'medium' ? 'bg-amber-950/40 text-amber-300 border-amber-800/40' :
                            'bg-gray-800 text-gray-400 border-gray-700/40'
                          }`}>
                            {item.confidence}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* SECTION 3: Incident Story */}
                <section className="p-6 bg-gray-900 border-b border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-3">
                    Telemetry Narrative briefing
                  </h3>
                  <p className="text-gray-300 leading-relaxed mb-6 text-sm max-w-4xl">
                    {data.narrative.story}
                  </p>

                  <span className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-4 block font-mono">
                    Timeline
                  </span>

                  {/* Vertical timeline */}
                  <div className="flex flex-col relative pl-4 max-w-4xl">
                    {data.narrative.chapters.map((ch, idx) => {
                      const isLast = idx === data.narrative.chapters.length - 1;
                      return (
                        <div key={idx} className="flex gap-4 mb-5 relative group">
                          <div className="flex flex-col items-center flex-shrink-0 relative">
                            <div className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1.5 flex-shrink-0 z-10 shadow-[0_0_8px_rgba(239,68,68,0.5)] group-hover:scale-110 transition-transform" />
                            {!isLast && (
                              <div className="w-px bg-gray-800 absolute left-[4.5px] top-4 bottom-[-24px] z-0" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0 bg-black/20 hover:bg-black/30 transition-colors p-3 rounded border border-gray-850/50">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[10px] text-gray-500 font-mono font-bold shrink-0">
                                {ch.time}
                              </span>
                              <span className="text-xs font-mono font-extrabold text-white">
                                {ch.title}
                              </span>
                            </div>
                            <p className="text-xs text-gray-400 mt-1.5 leading-relaxed break-words font-sans">
                              {ch.detail}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* SECTION 4: Fix Playbook */}
                <section className="p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">
                    Remediation playbook
                  </h3>

                  {data.fixes.fallback && (
                    <div className="bg-amber-950/30 border border-amber-500/30 text-amber-400 px-4 py-3 rounded-lg text-sm flex items-center gap-2 mb-4 max-w-4xl animate-pulse-subtle">
                      <span>⚠️</span> AI generation failed — showing default steps
                    </div>
                  )}

                  <div className="flex flex-col gap-3 max-w-4xl">
                    {data.fixes.steps.map(step => (
                      <div
                        key={step.rank}
                        className="bg-gray-900 border border-gray-850 hover:border-gray-800 rounded-lg p-4 relative group transition-all"
                      >
                        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                          <div className="bg-red-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shrink-0">
                            {step.rank}
                          </div>

                          <span className="text-white text-sm font-semibold flex-1">
                            {step.action}
                          </span>

                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shrink-0 border ${
                            step.priority === 'immediate' ? 'bg-red-950/40 text-red-400 border-red-800/40' :
                            step.priority === 'short-term' ? 'bg-amber-950/40 text-amber-400 border-amber-800/40' :
                            'bg-gray-850 text-gray-400 border-gray-700/40'
                          }`}>
                            {step.priority}
                          </span>

                          <span className="text-gray-400 text-xs font-mono shrink-0">
                            {step.estimatedMinutes}min
                          </span>
                        </div>

                        {step.command && (
                          <div className="bg-gray-950 border border-gray-850 rounded-lg p-3.5 mt-3 relative overflow-hidden">
                            <code className="font-mono text-emerald-400 text-xs select-all block break-all whitespace-pre-wrap pr-12">
                              {step.command}
                            </code>
                            <CopyButton text={step.command} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

          </div>
        )}
      </main>

      {/* 3. CONVERSATIONAL INTERVIEW TERMINAL */}
      <div
        className={`fixed inset-y-0 right-0 w-[360px] max-w-full bg-gray-900 border-l border-gray-800 z-50 flex flex-col shadow-2xl transition-transform duration-300 ${
          chatOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <header className="p-4 border-b border-gray-800 bg-gray-900/60 backdrop-blur flex items-center justify-between select-none">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping shrink-0" />
            <h4 className="text-sm font-bold text-white uppercase tracking-widest font-mono">
              NERVE Interview Terminal
            </h4>
          </div>
          <button
            onClick={() => setChatOpen(false)}
            className="text-gray-400 hover:text-white text-xl font-mono p-1 rounded hover:bg-gray-800 cursor-pointer"
          >
            ×
          </button>
        </header>

        <section className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 font-sans text-xs">
          <div className="bg-gray-955/60 border border-gray-800 rounded p-3 text-slate-300 font-mono text-[10px] leading-relaxed">
            <span className="text-red-500 font-bold">NERVE AI active.</span> Ask natural language SRE questions regarding telemetry anomalies, cascading failure sequences, database locks, or exact mitigation rollouts for active incident <span className="text-white font-bold">{activeIncidentId}</span>.
          </div>

          {chatHistory.map((msg, index) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={index}
                className={`p-3 rounded border max-w-[85%] leading-relaxed ${
                  isUser
                    ? 'self-end bg-red-955/20 border-red-900/30 text-red-200 shadow-sm'
                    : 'bg-gray-955/60 border-gray-800 text-slate-200'
                }`}
              >
                <p className="whitespace-pre-wrap select-text break-words">
                  {msg.content}
                </p>
              </div>
            );
          })}

          {chatLoading && (
            <div className="bg-gray-955/60 border border-gray-850 p-3 rounded text-slate-400 font-mono text-[10px] flex items-center gap-2 self-start">
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full typing-dot" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full typing-dot" style={{ animationDelay: '200ms' }} />
              <span className="w-1.5 h-1.5 bg-slate-400 rounded-full typing-dot" style={{ animationDelay: '400ms' }} />
            </div>
          )}

          <div ref={chatEndRef} />
        </section>

        <form onSubmit={handleSendChatMessage} className="p-3 border-t border-gray-800 bg-gray-900">
          <div className="flex gap-2">
            <input
              type="text"
              value={chatMessage}
              onChange={e => setChatMessage(e.target.value)}
              placeholder="Grep incident details..."
              disabled={chatLoading}
              className="flex-1 bg-gray-950 border border-gray-800 rounded px-3 py-2 text-xs font-mono focus:outline-none focus:border-red-500 text-white disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatMessage.trim()}
              className="bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-4 py-2 rounded transition-all disabled:opacity-50 select-none shadow-[0_0_10px_rgba(239,68,68,0.2)]"
            >
              Send
            </button>
          </div>
        </form>
      </div>

      {/* 4. FLOATING INTERVIEW BUTTON CONNECTED TO PRE-LOADED CONTEXT */}
      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          className="fixed bottom-6 right-6 z-40 bg-red-600 hover:bg-red-700 text-white font-semibold px-5 py-3.5 rounded-full shadow-[0_4px_20px_rgba(239,68,68,0.4)] flex items-center gap-2 transition-all transform hover:scale-105 active:scale-95 cursor-pointer"
        >
          <span>Interview incident</span>
          <span className="font-mono">→</span>
        </button>
      )}

    </div>
  );
}

export default App;
