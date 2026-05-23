import React, { useEffect, useRef } from 'react';

function BlastRadius({ blame, cascadeChain, onServiceClick }) {
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const tooltipRef = useRef(null);

  useEffect(() => {
    // Dynamic load D3 v7
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/d3/7.8.5/d3.min.js';
    script.onload = () => initSimulation();
    document.head.appendChild(script);

    return () => {
      document.head.removeChild(script);
    };
  }, [blame, cascadeChain]);

  const initSimulation = () => {
    if (!window.d3 || !svgRef.current || !containerRef.current) return;

    const d3 = window.d3;
    const width = containerRef.current.offsetWidth || 800;
    const height = 400;

    // Clear previous SVG content on re-render
    d3.select(svgRef.current).selectAll('*').remove();

    // 1. Build graph nodes and links
    const nodes = blame.map(b => ({
      id: b.service,
      score: b.score,
      confidence: b.confidence,
      reasons: b.reasons,
      radius: 20 + Math.round(b.score / 10)
    }));

    // Find links in order of cascadeChain failures
    const links = cascadeChain.slice(1).map((svc, i) => ({
      source: cascadeChain[i],
      target: svc
    }));

    const svg = d3.select(svgRef.current)
      .attr('width', width)
      .attr('height', height);

    // 3. Add arrow marker to defs
    svg.append('defs').append('marker')
      .attr('id', 'blast-arrow')
      .attr('viewBox', '0 0 10 10')
      .attr('refX', 8)
      .attr('refY', 5)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto-start-reverse')
      .append('path')
      .attr('d', 'M2 1L8 5L2 9')
      .attr('fill', 'none')
      .attr('stroke', '#9ca3af')
      .attr('stroke-width', 1.5);

    // 4. Run force simulation
    const sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(120))
      .force('charge', d3.forceManyBody().strength(-250))
      .force('center', d3.forceCenter(width / 2, 200))
      .force('collision', d3.forceCollide().radius(d => d.radius + 10));

    // 5. Draw links (lines with arrow marker)
    const linkElements = svg.append('g')
      .selectAll('line')
      .data(links)
      .enter()
      .append('line')
      .attr('stroke', '#4b5563')
      .attr('stroke-width', 1.5)
      .attr('marker-end', 'url(#blast-arrow)');

    // 5. Draw node circles
    const nodeElements = svg.append('g')
      .selectAll('circle')
      .data(nodes)
      .enter()
      .append('circle')
      .attr('r', d => d.radius)
      .attr('fill', d => {
        if (d.score >= 60) return '#dc2626'; // red
        if (d.score >= 30) return '#d97706'; // amber
        return '#4b5563';                    // gray
      })
      .attr('stroke', '#1f2937')
      .attr('stroke-width', 2)
      .attr('cursor', 'pointer')
      .style('transition', 'fill 0.15s');

    // 5. Draw node labels
    const labelElements = svg.append('g')
      .selectAll('text')
      .data(nodes)
      .enter()
      .append('text')
      .text(d => d.id.replace('-service', ''))
      .attr('fill', '#ffffff')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, monospace')
      .attr('text-anchor', 'middle')
      .attr('dy', d => d.radius + 14)
      .attr('cursor', 'pointer');

    // 6. Tooltip and click handlers
    nodeElements
      .on('mouseover', (event, d) => {
        if (!tooltipRef.current) return;
        
        // Show tooltip
        tooltipRef.current.style.display = 'block';
        tooltipRef.current.innerHTML = `
          <div style="font-weight: bold; color: #f8fafc; font-family: monospace; border-bottom: 1px solid #475569; padding-bottom: 4px; margin-bottom: 4px;">${d.id}</div>
          <div style="margin-bottom: 2px;">Score: <span style="font-weight: bold; color: #ef4444">${d.score}</span></div>
          <div style="margin-bottom: 2px;">Confidence: <span style="font-weight: bold; text-transform: uppercase;">${d.confidence}</span></div>
          <div style="font-size: 10px; color: #94a3b8; font-style: italic; line-height: 1.2;">Reason: ${d.reasons[0] || 'N/A'}</div>
        `;
      })
      .on('mousemove', (event) => {
        if (!tooltipRef.current) return;
        tooltipRef.current.style.left = (event.offsetX + 12) + 'px';
        tooltipRef.current.style.top = (event.offsetY + 12) + 'px';
      })
      .on('mouseout', () => {
        if (tooltipRef.current) {
          tooltipRef.current.style.display = 'none';
        }
      })
      .on('click', (event, d) => {
        // 7. On node click: triggers click handler
        if (typeof onServiceClick === 'function') {
          onServiceClick(d.id);
        }
      });

    // Also enable hover triggers on text labels
    labelElements.on('click', (event, d) => {
      if (typeof onServiceClick === 'function') {
        onServiceClick(d.id);
      }
    });

    // Drag support (optional but extremely premium)
    const drag = d3.drag()
      .on('start', (event, d) => {
        if (!event.active) sim.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on('end', (event, d) => {
        if (!event.active) sim.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      });

    nodeElements.call(drag);

    // 8. On each simulation tick: update link and circle coords
    sim.on('tick', () => {
      linkElements
        .attr('x1', d => d.source.x)
        .attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x)
        .attr('y2', d => d.target.y);

      nodeElements
        .attr('cx', d => d.x)
        .attr('cy', d => d.y);

      labelElements
        .attr('x', d => d.x)
        .attr('y', d => d.y);
    });
  };

  return (
    <div 
      ref={containerRef}
      style={{ position: 'relative', background: '#0a0b10', border: '1px solid #1f2937', borderRadius: 12, overflow: 'hidden' }}
      className="shadow-inner"
    >
      {/* Title info bar */}
      <div className="absolute top-3 left-4 text-[10px] font-mono text-gray-500 uppercase tracking-widest pointer-events-none select-none flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
        D3 Topology Force Directed Graph (Drag to reposition)
      </div>

      <svg ref={svgRef} style={{ width: '100%', height: 400 }} />
      
      {/* Absolute positioned Tooltip */}
      <div 
        ref={tooltipRef} 
        style={{ 
          display: 'none', 
          position: 'absolute',
          background: '#0f172a', 
          border: '1px solid #1f2937', 
          borderRadius: 8,
          padding: '10px 14px', 
          color: 'white', 
          fontSize: 11, 
          pointerEvents: 'none', 
          maxWidth: 220,
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
          zIndex: 50
        }} 
      />
    </div>
  );
}

export default BlastRadius;
