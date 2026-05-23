import React, { useState, useEffect, useRef } from 'react';
import BlastRadius from './BlastRadius';

function App() {
  const API = import.meta.env.VITE_API_URL || 'http://localhost:3001';
  const [activeIncidentId, setActiveIncidentId] = useState('INC-001');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Toggle tab view: 'mitigation' or 'blast_radius'
  const [activeTab, setActiveTab] = useState('mitigation');

  // Conversational Chat Panel states
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);

  const chatEndRef = useRef(null);

  // Available Incidents List in sidebar
  const incidents = ['INC-001', 'INC-002', 'INC-003'];

  // Core Data Fetch Effect with AbortController
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);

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
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          setError(true);
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeIncidentId]);

  // Scroll to bottom of chat when messages update
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, chatLoading]);

  // Handle Interview Chat Message Send
  const handleSendChatMessage = async (e) => {
    e.preventDefault();
    if (!chatMessage.trim() || chatLoading) return;

    const userMsg = chatMessage.trim();
    setChatMessage('');
    setChatLoading(true);

    // Optimistically add user message to history
    const updatedHistory = [...chatHistory, { role: 'user', content: userMsg }];
    setChatHistory(updatedHistory);

    try {
      const response = await fetch(`${API}/api/incidents/${activeIncidentId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: userMsg,
          history: chatHistory
        })
      });

      if (!response.ok) throw new Error('Chat API failed');
      const resData = await response.json();

      setChatHistory(prev => [...prev, { role: 'assistant', content: resData.reply }]);
    } catch (err) {
      console.error(err);
      setChatHistory(prev => [
        ...prev,
        { role: 'assistant', content: 'NERVE encountered an error analyzing this incident. Please try again.' }
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleServiceClick = async (serviceName) => {
    setChatOpen(true);
    const queryMessage = `Describe the vulnerability and failure factors for service: ${serviceName}`;
    setChatMessage(queryMessage);

    // Appends to chat history
    setChatHistory(prev => [...prev, { role: 'user', content: queryMessage }]);
    setChatLoading(true);

    try {
      const response = await fetch(`${API}/api/incidents/${activeIncidentId}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          message: queryMessage,
          history: chatHistory
        })
      });

      if (!response.ok) throw new Error('Chat API failed');
      const resData = await response.json();
      setChatHistory(prev => [...prev, { role: 'assistant', content: resData.reply }]);
    } catch (err) {
      console.error(err);
      setChatHistory(prev => [
        ...prev,
        { role: 'assistant', content: 'NERVE encountered an error analyzing this service. Please try again.' }
      ]);
    } finally {
      setChatLoading(false);
    }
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

  return (
    <div className="min-h-screen flex bg-gray-950 text-gray-100 overflow-hidden font-sans">
      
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

          {/* Incidents Navigation List */}
          <nav className="p-4 flex flex-col gap-2">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest px-3 mb-1">
              Active Incidents
            </span>
            {incidents.map(id => {
              const isActive = activeIncidentId === id;
              return (
                <div
                  key={id}
                  onClick={() => setActiveIncidentId(id)}
                  className={`px-3 py-2.5 rounded text-sm transition-all cursor-pointer border-l-2 ${
                    isActive
                      ? 'bg-red-950/40 text-white font-semibold border-red-500'
                      : 'text-gray-400 border-transparent hover:bg-gray-800 hover:text-white'
                  }`}
                >
                  {id}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-800 text-[10px] font-mono text-gray-600">
          NERVE Platform v1.0.0
        </div>
      </aside>

      {/* 2. MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col overflow-y-auto relative bg-gray-955">
        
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

        {/* Diagnostic Dashboard Output */}
        {!loading && !error && data && (
          <div className="flex flex-col">
            
            {/* SECTION 1: Incident Header */}
            <section className="bg-gray-900 p-6 border-b border-gray-800 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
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
              <h2 className="text-2xl font-bold text-white leading-tight">
                {data.narrative.headline}
              </h2>
            </section>

            {/* TAB SELECTORS */}
            <div className="flex items-center gap-2 border-b border-gray-800 bg-gray-900/20 px-6 py-3">
              <button 
                onClick={() => setActiveTab('mitigation')} 
                className={`px-4 py-2 text-xs uppercase tracking-wider font-bold rounded-lg border transition-all cursor-pointer ${
                  activeTab === 'mitigation' 
                    ? 'bg-red-950/40 text-red-400 border-red-500/30' 
                    : 'bg-transparent text-gray-400 border-transparent hover:text-white hover:bg-gray-850'
                }`}
              >
                📋 Mitigation View
              </button>
              <button 
                onClick={() => setActiveTab('blast_radius')} 
                className={`px-4 py-2 text-xs uppercase tracking-wider font-bold rounded-lg border transition-all cursor-pointer ${
                  activeTab === 'blast_radius' 
                    ? 'bg-red-950/40 text-red-400 border-red-500/30' 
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
                  cascadeChain={data.timeline.cascadeChain} 
                  onServiceClick={handleServiceClick} 
                />
              </section>
            ) : (
              <>
                {/* SECTION 2: Blame Map */}
                <section className="p-6 border-b border-gray-800/50">
                  <h3 className="text-lg font-semibold text-white mb-4">
                    Blame map
                  </h3>
                  
                  <div className="flex flex-col gap-4 max-w-3xl">
                    {data.blame.map((item, idx) => {
                      const isTop = idx === 0;
                      return (
                        <div key={item.service} className="flex items-center gap-3">
                          {/* Service name */}
                          <span className="text-gray-300 w-36 text-sm truncate font-mono">
                            {item.service}
                          </span>
                          
                          {/* Bar container */}
                          <div className="flex-1 bg-gray-800 rounded h-3 overflow-hidden">
                            <div
                              className={`h-full rounded transition-all duration-500 ${
                                isTop ? 'bg-red-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${item.score}%` }}
                            />
                          </div>
                          
                          {/* Score Number */}
                          <span className="text-white text-sm w-8 text-right font-mono font-bold">
                            {item.score}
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
                          {/* Dot and Line wrapper */}
                          <div className="flex flex-col items-center flex-shrink-0 relative">
                            <div className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1.5 flex-shrink-0 z-10 shadow-[0_0_8px_rgba(239,68,68,0.5)] group-hover:scale-110 transition-transform" />
                            {!isLast && (
                              <div className="w-px bg-gray-800 absolute left-[4.5px] top-4 bottom-[-24px] z-0" />
                            )}
                          </div>

                          {/* Right Detail Card */}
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

                  {/* Fallback AI warning banner */}
                  {data.fixes.fallback && (
                    <div className="bg-amber-950/30 border border-amber-500/30 text-amber-400 px-4 py-3 rounded-lg text-sm flex items-center gap-2 mb-4 max-w-4xl animate-pulse-subtle">
                      <span>⚠️</span> AI generation failed — showing default steps
                    </div>
                  )}

                  {/* Steps grid */}
                  <div className="flex flex-col gap-3 max-w-4xl">
                    {data.fixes.steps.map(step => (
                      <div
                        key={step.rank}
                        className="bg-gray-900 border border-gray-850 hover:border-gray-800 rounded-lg p-4 relative group transition-all"
                      >
                        {/* Top Row */}
                        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                          {/* Rank circle */}
                          <div className="bg-red-600 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shrink-0">
                            {step.rank}
                          </div>

                          {/* Action description */}
                          <span className="text-white text-sm font-semibold flex-1">
                            {step.action}
                          </span>

                          {/* Priority badge */}
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded shrink-0 border ${
                            step.priority === 'immediate' ? 'bg-red-950/40 text-red-400 border-red-800/40' :
                            step.priority === 'short-term' ? 'bg-amber-950/40 text-amber-400 border-amber-800/40' :
                            'bg-gray-850 text-gray-400 border-gray-700/40'
                          }`}>
                            {step.priority}
                          </span>

                          {/* Duration */}
                          <span className="text-gray-400 text-xs font-mono shrink-0">
                            {step.estimatedMinutes}min
                          </span>
                        </div>

                        {/* Optional CLI Command Code block */}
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

      {/* 3. CONVERSATIONAL SIDE-PANEL (INTERVIEW INCIDENT CHAT PANEL) */}
      <div
        className={`fixed inset-y-0 right-0 w-[420px] max-w-full bg-gray-900 border-l border-gray-800 z-50 flex flex-col shadow-2xl transition-all duration-350 ${
          chatOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Chat Header */}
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

        {/* Chat Body Message Streams */}
        <section className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 font-sans text-xs">
          {/* Initial NERVE Prompt Instructions */}
          <div className="bg-gray-950/60 border border-gray-800 rounded p-3 text-slate-300 font-mono text-[10px] leading-relaxed">
            <span className="text-red-500 font-bold">NERVE AI active.</span> Ask natural language SRE questions regarding telemetry anomalies, cascading failure sequences, database locks, or exact mitigation rollouts for active incident <span className="text-white font-bold">{activeIncidentId}</span>.
          </div>

          {/* Historical thread */}
          {chatHistory.map((msg, index) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={index}
                className={`p-3 rounded border max-w-[85%] leading-relaxed ${
                  isUser
                    ? 'self-end bg-red-950/20 border-red-900/30 text-red-200 shadow-sm'
                    : 'bg-gray-950/60 border-gray-800 text-slate-200'
                }`}
              >
                {/* Message text */}
                <p className="whitespace-pre-wrap select-text break-words">
                  {msg.content}
                </p>
              </div>
            );
          })}

          {/* Typing Indicator */}
          {chatLoading && (
            <div className="bg-gray-950/60 border border-gray-850 p-3 rounded text-slate-400 font-mono text-[10px] animate-pulse flex items-center gap-1.5 self-start">
              <span className="w-1 h-1 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1 h-1 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1 h-1 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              <span>NERVE is compiling metrics...</span>
            </div>
          )}

          {/* Anchor to scroll */}
          <div ref={chatEndRef} />
        </section>

        {/* Chat Input Footer Form */}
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
              Ask
            </button>
          </div>
        </form>
      </div>

      {/* 4. FLOATING INTERVIEW BUTTON */}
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
