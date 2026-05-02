import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { 
  useGetGraphData, 
  getGetGraphDataQueryKey,
  useListObjectTypes,
  getListObjectTypesQueryKey 
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export default function Graph() {
  const [, setLocation] = useLocation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [hoveredNode, setHoveredNode] = useState<any | null>(null);
  
  const { data: types } = useListObjectTypes({
    query: { queryKey: getListObjectTypesQueryKey() }
  });

  const { data, isLoading } = useGetGraphData(
    { type: typeFilter !== "all" ? typeFilter : undefined }, 
    { query: { queryKey: getGetGraphDataQueryKey({ type: typeFilter !== "all" ? typeFilter : undefined }) } }
  );

  // Force-directed graph simulation
  useEffect(() => {
    if (!data || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Handle high DPI displays
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    // Initialize node positions randomly around center
    const nodes = data.nodes.map(n => ({
      ...n,
      x: width / 2 + (Math.random() - 0.5) * 100,
      y: height / 2 + (Math.random() - 0.5) * 100,
      vx: 0,
      vy: 0,
      radius: 15 + Math.min(n.linkCount || 0, 20),
    }));

    const edges = data.edges.map(e => ({
      ...e,
      source: nodes.find(n => n.id === e.source),
      target: nodes.find(n => n.id === e.target),
    })).filter(e => e.source && e.target); // Filter out edges with missing nodes

    // Simulation parameters
    const k = Math.sqrt((width * height) / nodes.length);
    const repulsion = 2000;
    const springLength = 100;
    const springStrength = 0.05;
    let damping = 0.8;
    
    let animationFrameId: number;

    const simulate = () => {
      // Repulsion
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const n1 = nodes[i];
          const n2 = nodes[j];
          const dx = n1.x - n2.x;
          const dy = n1.y - n2.y;
          let distance = Math.sqrt(dx * dx + dy * dy);
          
          if (distance === 0) { distance = 0.01; n1.x += 0.01; }
          
          if (distance < 300) {
            const force = repulsion / (distance * distance);
            const fx = (dx / distance) * force;
            const fy = (dy / distance) * force;
            
            n1.vx += fx;
            n1.vy += fy;
            n2.vx -= fx;
            n2.vy -= fy;
          }
        }
      }

      // Springs (Edges)
      edges.forEach(edge => {
        if (!edge.source || !edge.target) return;
        const dx = edge.target.x - edge.source.x;
        const dy = edge.target.y - edge.source.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance > 0) {
          const force = (distance - springLength) * springStrength;
          const fx = (dx / distance) * force;
          const fy = (dy / distance) * force;
          
          edge.source.vx += fx;
          edge.source.vy += fy;
          edge.target.vx -= fx;
          edge.target.vy -= fy;
        }
      });

      // Center gravity
      nodes.forEach(n => {
        n.vx += (width / 2 - n.x) * 0.01;
        n.vy += (height / 2 - n.y) * 0.01;
      });

      // Apply velocity and dampen
      nodes.forEach(n => {
        n.vx *= damping;
        n.vy *= damping;
        n.x += n.vx;
        n.y += n.vy;
        
        // Keep in bounds
        n.x = Math.max(n.radius, Math.min(width - n.radius, n.x));
        n.y = Math.max(n.radius, Math.min(height - n.radius, n.y));
      });

      // Draw
      ctx.clearRect(0, 0, width, height);

      // Draw edges
      ctx.lineWidth = 1;
      edges.forEach(edge => {
        if (!edge.source || !edge.target) return;
        ctx.beginPath();
        ctx.moveTo(edge.source.x, edge.source.y);
        ctx.lineTo(edge.target.x, edge.target.y);
        ctx.strokeStyle = "rgba(100, 116, 139, 0.3)";
        ctx.stroke();
      });

      // Draw nodes
      nodes.forEach(n => {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        
        // Use type color or default
        const typeInfo = types?.find(t => t.key === n.typeKey);
        const color = n.color || typeInfo?.color || "#eab308"; // fallback to amber
        
        ctx.fillStyle = n === hoveredNode ? "#ffffff" : color;
        ctx.fill();
        
        // Border based on status
        ctx.lineWidth = 2;
        ctx.strokeStyle = n.status === "critical" ? "#ef4444" : n.status === "warning" ? "#f59e0b" : "#1e293b";
        ctx.stroke();
        
        // Label (only if hovered or large enough)
        if (n.radius > 20 || n === hoveredNode) {
          ctx.fillStyle = "#f8fafc";
          ctx.font = "12px JetBrains Mono";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(n.label, n.x, n.y + n.radius + 12);
        }
      });

      // Cool down
      damping *= 0.999;
      
      if (damping > 0.1) {
        animationFrameId = requestAnimationFrame(simulate);
      }
    };

    simulate();

    // Interactions
    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      
      let found = null;
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const dx = n.x - mouseX;
        const dy = n.y - mouseY;
        if (dx * dx + dy * dy <= n.radius * n.radius) {
          found = n;
          break;
        }
      }
      
      if (found !== hoveredNode) {
        setHoveredNode(found);
        canvas.style.cursor = found ? 'pointer' : 'default';
        // Give a little kick to simulation on hover
        damping = Math.max(damping, 0.4);
        if (damping > 0.1 && !animationFrameId) {
          simulate();
        }
      }
    };

    const handleClick = (e: MouseEvent) => {
      if (hoveredNode) {
        setLocation(`/entities/${hoveredNode.objectId}`);
      }
    };

    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('click', handleClick);

    return () => {
      cancelAnimationFrame(animationFrameId);
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('click', handleClick);
    };
  }, [data, types, setLocation]); // Intentionally omitting hoveredNode from deps to avoid re-binding

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">Graph Explorer</h2>
        <div className="flex items-center gap-4">
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Filter by type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              {types?.map(t => (
                <SelectItem key={t.slug} value={t.slug}>
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color ?? "#64748b" }} />
                    {t.name}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Card className="border-border">
        <CardContent className="p-0 relative">
          {isLoading ? (
            <Skeleton className="h-[600px] w-full rounded-none" />
          ) : !data || data.nodes.length === 0 ? (
            <div className="h-[600px] flex items-center justify-center text-muted-foreground">
              No graph data available for the selected filters.
            </div>
          ) : (
            <>
              <canvas 
                ref={canvasRef} 
                className="w-full h-[600px] bg-[#0B0F19] rounded-b-xl"
                style={{ width: '100%', height: '600px' }}
              />
              
              {hoveredNode && (
                <div className="absolute top-4 right-4 bg-card/90 backdrop-blur border border-border p-4 rounded-md shadow-lg w-64 pointer-events-none">
                  <h4 className="font-bold text-lg mb-1">{hoveredNode.label}</h4>
                  <div className="text-sm font-mono text-primary mb-3">{hoveredNode.typeKey}</div>
                  
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="text-muted-foreground">Status:</div>
                    <div className={hoveredNode.status === 'critical' ? 'text-destructive' : ''}>{hoveredNode.status}</div>
                    
                    <div className="text-muted-foreground">Links:</div>
                    <div>{hoveredNode.linkCount}</div>
                    
                    <div className="text-muted-foreground">Risk:</div>
                    <div className={hoveredNode.riskScore > 70 ? 'text-destructive font-bold' : ''}>
                      {hoveredNode.riskScore ?? 'N/A'}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
      
      <div className="flex gap-4 text-sm text-muted-foreground justify-center">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full border-2 border-destructive bg-transparent" />
          <span>Critical Risk</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full border-2 border-warning bg-transparent" />
          <span>Warning</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-slate-700" />
          <span>Node Size = Links</span>
        </div>
      </div>
    </div>
  );
}
