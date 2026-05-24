import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Link, useLocation } from "wouter";
import {
  useGetGraphData,
  getGetGraphDataQueryKey,
  useListObjectTypes,
  getListObjectTypesQueryKey,
  useGetObject,
  getGetObjectQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge, ObjectTypeBadge, RiskScore } from "@/components/shared";
import {
  RotateCcw, Crosshair, Filter, AlertTriangle, ArrowRight,
  X, ZoomIn, ZoomOut, Maximize2, ExternalLink, ChevronRight,
  Activity, Factory, ShieldAlert, ClipboardList,
} from "lucide-react";

type GraphNode = {
  id: string;
  objectId: number;
  label: string;
  typeKey: string;
  status: string;
  color: string;
  riskScore?: number | null;
  linkCount?: number | null;
  // runtime
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
};

type GraphEdge = {
  id: string;
  source: string;
  target: string;
  linkTypeKey: string;
  label: string;
  // runtime
  sourceNode?: GraphNode;
  targetNode?: GraphNode;
};

const STATUS_BORDER: Record<string, string> = {
  critical: "#ef4444",
  down: "#ef4444",
  blocked: "#f97316",
  warning: "#f59e0b",
  delayed: "#f59e0b",
  inactive: "#475569",
  archived: "#475569",
  active: "#22c55e",
};

const RISK_COLORS = ["#22c55e", "#84cc16", "#f59e0b", "#f97316", "#ef4444"];
function riskColor(score: number | null | undefined): string {
  if (score == null) return RISK_COLORS[0];
  const idx = Math.min(Math.floor(score / 20), 4);
  return RISK_COLORS[idx];
}

// ─── Node detail panel ────────────────────────────────────────────────────────
function NodeDetailPanel({
  node,
  onClose,
  focusMode,
  onToggleFocus,
}: {
  node: GraphNode;
  onClose: () => void;
  focusMode: boolean;
  onToggleFocus: () => void;
}) {
  const { data: entity } = useGetObject(node.objectId, {
    query: { queryKey: getGetObjectQueryKey(node.objectId) },
  });

  const allLinks = useMemo(() => {
    if (!entity) return [];
    return [...(entity.outboundLinks ?? []), ...(entity.inboundLinks ?? [])];
  }, [entity]);

  const risks = allLinks.filter((l) => {
    const peer = l.fromObjectId === entity?.id ? l.toObject : l.fromObject;
    return peer && ["risk", "incident"].includes(peer.typeKey);
  });
  const orders = allLinks.filter((l) => {
    const peer = l.fromObjectId === entity?.id ? l.toObject : l.fromObject;
    return peer && ["production_order", "work_order", "project"].includes(peer.typeKey);
  });
  const upstreamDeps = entity?.inboundLinks ?? [];
  const downstreamAffected = entity?.outboundLinks ?? [];

  const isHighRisk = (node.riskScore ?? 0) >= 70;
  const isBadStatus = ["critical", "down", "blocked"].includes(node.status);

  return (
    <div className="absolute top-3 right-3 w-72 bg-card/95 backdrop-blur border border-border rounded-lg shadow-2xl overflow-hidden z-20">
      {/* Header */}
      <div className="flex items-start gap-2 p-3 border-b border-border" style={{ borderLeftColor: node.color, borderLeftWidth: 3 }}>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1 flex-wrap">
            <StatusBadge status={node.status} />
            {isHighRisk && <AlertTriangle className="w-3 h-3 text-red-400 shrink-0" />}
          </div>
          <h4 className="text-sm font-bold leading-tight">{node.label}</h4>
          <ObjectTypeBadge typeKey={node.typeKey} color={node.color} />
        </div>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-2 gap-0 border-b border-border">
        <div className="p-2.5 border-r border-border">
          <div className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">Risk Score</div>
          <div className="flex items-center gap-1 mt-0.5">
            <RiskScore score={node.riskScore} />
          </div>
        </div>
        <div className="p-2.5">
          <div className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">Connections</div>
          <div className="text-sm font-mono font-bold mt-0.5">{node.linkCount ?? 0}</div>
        </div>
      </div>

      {/* Impact focus toggle */}
      <div className="p-2.5 border-b border-border">
        <Button
          size="sm"
          variant={focusMode ? "default" : "outline"}
          className="w-full h-7 text-xs font-mono"
          onClick={onToggleFocus}
        >
          <Crosshair className="w-3.5 h-3.5 mr-1.5" />
          {focusMode ? "Exit Impact Focus" : "Focus on Impact"}
        </Button>
        {focusMode && (
          <p className="text-[10px] text-muted-foreground mt-1.5">
            Graph is dimmed — only connected nodes are highlighted.
          </p>
        )}
      </div>

      {/* Impact analysis */}
      {entity && (
        <div className="divide-y divide-border max-h-64 overflow-y-auto">
          {/* Blocked status warning */}
          {isBadStatus && (
            <div className="p-2.5 bg-red-900/10 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
              <p className="text-[10px] text-red-300 leading-tight">{entity.description}</p>
            </div>
          )}

          {/* Active risks */}
          {risks.length > 0 && (
            <div className="p-2.5">
              <div className="flex items-center gap-1.5 mb-1.5">
                <ShieldAlert className="w-3 h-3 text-red-400" />
                <span className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">Active Risks ({risks.length})</span>
              </div>
              {risks.slice(0, 3).map((l) => {
                const peer = l.fromObjectId === entity.id ? l.toObject : l.fromObject;
                if (!peer) return null;
                return (
                  <Link key={l.id} href={`/entities/${peer.id}`} className="flex items-center gap-1.5 text-[11px] hover:text-primary hover:underline py-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
                    <span className="truncate">{peer.name}</span>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Affected orders */}
          {orders.length > 0 && (
            <div className="p-2.5">
              <div className="flex items-center gap-1.5 mb-1.5">
                <ClipboardList className="w-3 h-3 text-violet-400" />
                <span className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">Orders Affected ({orders.length})</span>
              </div>
              {orders.slice(0, 3).map((l) => {
                const peer = l.fromObjectId === entity.id ? l.toObject : l.fromObject;
                if (!peer) return null;
                return (
                  <Link key={l.id} href={`/entities/${peer.id}`} className="flex items-center gap-1.5 text-[11px] hover:text-primary hover:underline py-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" />
                    <span className="truncate">{peer.name}</span>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Upstream */}
          {upstreamDeps.length > 0 && (
            <div className="p-2.5">
              <div className="flex items-center gap-1.5 mb-1.5">
                <ArrowRight className="w-3 h-3 text-blue-400 rotate-180" />
                <span className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">Depends On ({upstreamDeps.length})</span>
              </div>
              {upstreamDeps.slice(0, 3).map((l) => (
                <div key={l.id} className="text-[11px] text-muted-foreground py-0.5 truncate">
                  <Badge variant="outline" className="font-mono text-[8px] mr-1">{l.linkTypeLabel}</Badge>
                  {l.toObject?.name ?? `#${l.toObjectId}`}
                </div>
              ))}
            </div>
          )}

          {/* Downstream */}
          {downstreamAffected.length > 0 && (
            <div className="p-2.5">
              <div className="flex items-center gap-1.5 mb-1.5">
                <ArrowRight className="w-3 h-3 text-violet-400" />
                <span className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">Affects ({downstreamAffected.length})</span>
              </div>
              {downstreamAffected.slice(0, 3).map((l) => (
                <div key={l.id} className="text-[11px] text-muted-foreground py-0.5 truncate">
                  <Badge variant="outline" className="font-mono text-[8px] mr-1">{l.linkTypeLabel}</Badge>
                  {l.toObject?.name ?? `#${l.toObjectId}`}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Footer link */}
      <div className="p-2.5 border-t border-border">
        <Link href={`/entities/${node.objectId}`} className="flex items-center gap-1.5 text-xs text-primary hover:underline font-mono">
          <ExternalLink className="w-3 h-3" /> Open Full Entity Detail
        </Link>
      </div>
    </div>
  );
}

// ─── Edge detail popup ────────────────────────────────────────────────────────
function EdgePopup({ edge, x, y, onClose }: { edge: GraphEdge; x: number; y: number; onClose: () => void }) {
  return (
    <div
      className="absolute bg-card/95 backdrop-blur border border-border rounded-lg p-3 shadow-xl z-30 w-56 pointer-events-none"
      style={{ left: x + 10, top: y - 20 }}
    >
      <div className="text-[10px] font-mono text-muted-foreground mb-1">Relationship</div>
      <Badge variant="outline" className="font-mono text-[9px] text-primary border-primary/30 mb-2">{edge.label}</Badge>
      <div className="text-xs">
        <span className="text-muted-foreground">{edge.sourceNode?.label}</span>
        <ArrowRight className="w-3 h-3 inline mx-1 text-primary" />
        <span className="text-muted-foreground">{edge.targetNode?.label}</span>
      </div>
    </div>
  );
}

// ─── Main graph component ─────────────────────────────────────────────────────
export default function Graph() {
  const [, setLocation] = useLocation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>([]);
  const animRef = useRef<number>(0);
  const dampRef = useRef<number>(0.85);
  const viewRef = useRef({ offsetX: 0, offsetY: 0, scale: 1 });
  const draggingRef = useRef<GraphNode | null>(null);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [riskOnly, setRiskOnly] = useState(false);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [hoveredEdge, setHoveredEdge] = useState<{ edge: GraphEdge; x: number; y: number } | null>(null);
  const [initialized, setInitialized] = useState(false);

  const { data: types } = useListObjectTypes({ query: { queryKey: getListObjectTypesQueryKey() } });
  const { data, isLoading } = useGetGraphData(
    {
      type: typeFilter !== "all" ? typeFilter : undefined,
      status: statusFilter !== "all" ? statusFilter : undefined,
    },
    {
      query: {
        queryKey: getGetGraphDataQueryKey({
          type: typeFilter !== "all" ? typeFilter : undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
        }),
      },
    }
  );

  // Collect connected node IDs for focus mode
  const connectedIds = useMemo(() => {
    if (!selectedNode || !focusMode) return null;
    const ids = new Set<string>([selectedNode.id]);
    edgesRef.current.forEach((e) => {
      if (e.source === selectedNode.id || e.target === selectedNode.id) {
        ids.add(e.source);
        ids.add(e.target);
      }
    });
    return ids;
  }, [selectedNode, focusMode]);

  // Canvas → world transform
  const toWorld = useCallback((cx: number, cy: number) => {
    const { offsetX, offsetY, scale } = viewRef.current;
    return { x: (cx - offsetX) / scale, y: (cy - offsetY) / scale };
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { offsetX, offsetY, scale } = viewRef.current;
    const w = canvas.width / window.devicePixelRatio;
    const h = canvas.height / window.devicePixelRatio;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    const nodes = nodesRef.current;
    const edges = edgesRef.current;

    // Draw edges
    edges.forEach((edge) => {
      const src = edge.sourceNode;
      const tgt = edge.targetNode;
      if (!src || !tgt) return;

      const isConnected = !connectedIds || connectedIds.has(edge.source) && connectedIds.has(edge.target);
      const alpha = isConnected ? 0.5 : 0.08;

      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(tgt.x, tgt.y);
      ctx.strokeStyle = `rgba(100,116,139,${alpha})`;
      ctx.lineWidth = 1 / scale;
      ctx.stroke();

      // Arrow head at midpoint
      const mx = (src.x + tgt.x) / 2;
      const my = (src.y + tgt.y) / 2;
      const angle = Math.atan2(tgt.y - src.y, tgt.x - src.x);
      const aLen = 6 / scale;

      if (isConnected) {
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - aLen * Math.cos(angle - 0.4), my - aLen * Math.sin(angle - 0.4));
        ctx.lineTo(mx - aLen * Math.cos(angle + 0.4), my - aLen * Math.sin(angle + 0.4));
        ctx.closePath();
        ctx.fillStyle = `rgba(100,116,139,${alpha + 0.2})`;
        ctx.fill();

        // Edge label at midpoint (only if zoomed in enough)
        if (scale > 0.8 && isConnected) {
          ctx.fillStyle = `rgba(148,163,184,${alpha})`;
          ctx.font = `${9 / scale}px JetBrains Mono, monospace`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(edge.label, mx, my - 8 / scale);
        }
      }
    });

    // Draw nodes
    nodes.forEach((n) => {
      const isSelected = selectedNode?.id === n.id;
      const isHovered = hoveredNode?.id === n.id;
      const inFocus = !connectedIds || connectedIds.has(n.id);
      const alpha = inFocus ? 1 : 0.2;

      ctx.globalAlpha = alpha;

      // Glow for selected
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + 6 / scale, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(99,102,241,0.2)";
        ctx.fill();
      }

      // Fill
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.fillStyle = isHovered || isSelected ? "#fff" : n.color;
      ctx.fill();

      // Status border
      const borderColor = STATUS_BORDER[n.status] ?? "#1e293b";
      ctx.lineWidth = (isSelected ? 3 : 2) / scale;
      ctx.strokeStyle = isSelected ? "#6366f1" : borderColor;
      ctx.stroke();

      // Risk score ring for high-risk
      if ((n.riskScore ?? 0) >= 70 && inFocus) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + 3 / scale, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(239,68,68,0.5)";
        ctx.lineWidth = 1.5 / scale;
        ctx.setLineDash([3 / scale, 3 / scale]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Label
      if (scale > 0.5 || isHovered || isSelected) {
        const label = n.label.length > 18 ? n.label.slice(0, 16) + "…" : n.label;
        ctx.fillStyle = inFocus ? "#f1f5f9" : "rgba(241,245,249,0.3)";
        ctx.font = `${Math.max(9, 11 / scale)}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(label, n.x, n.y + n.radius + 3 / scale);
      }

      ctx.globalAlpha = 1;
    });

    ctx.restore();
  }, [selectedNode, hoveredNode, connectedIds]);

  // Physics loop
  const simulate = useCallback(() => {
    const nodes = nodesRef.current;
    const edges = edgesRef.current;
    const damp = dampRef.current;

    // Repulsion
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]; const b = nodes[j];
        if (a === draggingRef.current || b === draggingRef.current) continue;
        let dx = a.x - b.x; let dy = a.y - b.y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
        if (dist < 350) {
          const force = 2200 / (dist * dist);
          a.vx += (dx / dist) * force;
          a.vy += (dy / dist) * force;
          b.vx -= (dx / dist) * force;
          b.vy -= (dy / dist) * force;
        }
      }
    }

    // Springs
    edges.forEach((edge) => {
      const src = edge.sourceNode; const tgt = edge.targetNode;
      if (!src || !tgt || src === draggingRef.current || tgt === draggingRef.current) return;
      const dx = tgt.x - src.x; const dy = tgt.y - src.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const force = (dist - 120) * 0.04;
      const fx = (dx / dist) * force; const fy = (dy / dist) * force;
      src.vx += fx; src.vy += fy;
      tgt.vx -= fx; tgt.vy -= fy;
    });

    // Center gravity
    nodes.forEach((n) => {
      if (n === draggingRef.current) return;
      n.vx += (0 - n.x) * 0.005;
      n.vy += (0 - n.y) * 0.005;
      n.vx *= damp; n.vy *= damp;
      n.x += n.vx; n.y += n.vy;
    });

    dampRef.current = Math.max(0.01, damp * 0.998);
    draw();

    if (dampRef.current > 0.05) {
      animRef.current = requestAnimationFrame(simulate);
    }
  }, [draw]);

  const kickSim = useCallback(() => {
    if (dampRef.current < 0.3) {
      dampRef.current = 0.6;
      cancelAnimationFrame(animRef.current);
      animRef.current = requestAnimationFrame(simulate);
    }
  }, [simulate]);

  // Initialize graph when data arrives
  useEffect(() => {
    if (!data || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.scale(dpr, dpr);

    const W = rect.width; const H = rect.height;
    const cx = W / 2; const cy = H / 2;

    // Apply risk-only filter client-side
    const visibleNodes = riskOnly
      ? data.nodes.filter((n) => n.typeKey === "risk" || n.typeKey === "incident" || (n.riskScore ?? 0) >= 60)
      : data.nodes;
    const visibleIds = new Set(visibleNodes.map((n) => n.id));
    const visibleEdges = data.edges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target));

    const angle = (2 * Math.PI) / visibleNodes.length;
    const initR = Math.min(W, H) * 0.35;

    nodesRef.current = visibleNodes.map((n, i) => ({
      ...n,
      color: n.color ?? "#6B7280",
      x: cx + initR * Math.cos(i * angle) + (Math.random() - 0.5) * 20,
      y: cy + initR * Math.sin(i * angle) + (Math.random() - 0.5) * 20,
      vx: 0, vy: 0,
      radius: Math.max(12, Math.min(24, 10 + (n.linkCount ?? 0) * 1.2)),
    }));

    const nodeMap = new Map(nodesRef.current.map((n) => [n.id, n]));
    edgesRef.current = visibleEdges.map((e) => ({
      ...e,
      sourceNode: nodeMap.get(e.source),
      targetNode: nodeMap.get(e.target),
    }));

    // Center the view
    viewRef.current = { offsetX: W / 2, offsetY: H / 2, scale: 1 };
    dampRef.current = 0.85;
    cancelAnimationFrame(animRef.current);
    animRef.current = requestAnimationFrame(simulate);
    setInitialized(true);
    setSelectedNode(null);
    setHoveredNode(null);
    setFocusMode(false);
  }, [data, riskOnly]);

  // Re-draw when selection or focus changes (without re-running physics)
  useEffect(() => {
    draw();
  }, [selectedNode, hoveredNode, focusMode, draw]);

  // Canvas resize observer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const obs = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.scale(dpr, dpr);
      draw();
    });
    obs.observe(canvas);
    return () => obs.disconnect();
  }, [draw]);

  // ─── Mouse interactions ─────────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !initialized) return;

    const getNode = (cx: number, cy: number) => {
      const { x, y } = toWorld(cx, cy);
      for (let i = nodesRef.current.length - 1; i >= 0; i--) {
        const n = nodesRef.current[i];
        const dx = n.x - x; const dy = n.y - y;
        if (dx * dx + dy * dy <= (n.radius + 4) * (n.radius + 4)) return n;
      }
      return null;
    };

    const getEdge = (cx: number, cy: number): { edge: GraphEdge; x: number; y: number } | null => {
      const { x, y } = toWorld(cx, cy);
      for (const e of edgesRef.current) {
        const src = e.sourceNode; const tgt = e.targetNode;
        if (!src || !tgt) continue;
        const mx = (src.x + tgt.x) / 2; const my = (src.y + tgt.y) / 2;
        const dx = mx - x; const dy = my - y;
        if (dx * dx + dy * dy < 100) return { edge: e, x: cx, y: cy };
      }
      return null;
    };

    const onMouseDown = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left; const cy = e.clientY - rect.top;
      const node = getNode(cx, cy);
      if (node) {
        draggingRef.current = node;
        dragStartRef.current = { x: cx, y: cy };
      } else {
        isPanningRef.current = true;
        panStartRef.current = { x: cx, y: cy, ox: viewRef.current.offsetX, oy: viewRef.current.offsetY };
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left; const cy = e.clientY - rect.top;

      if (draggingRef.current) {
        const { x, y } = toWorld(cx, cy);
        draggingRef.current.x = x;
        draggingRef.current.y = y;
        draggingRef.current.vx = 0;
        draggingRef.current.vy = 0;
        dampRef.current = 0.6;
        if (!animRef.current) animRef.current = requestAnimationFrame(simulate);
        draw();
        return;
      }

      if (isPanningRef.current) {
        const { x: sx, y: sy, ox, oy } = panStartRef.current;
        viewRef.current.offsetX = ox + (cx - sx);
        viewRef.current.offsetY = oy + (cy - sy);
        draw();
        return;
      }

      const node = getNode(cx, cy);
      setHoveredNode((prev) => (prev?.id === node?.id ? prev : node));
      canvas.style.cursor = node ? "pointer" : "grab";

      if (!node) {
        const edgeHit = getEdge(cx, cy);
        setHoveredEdge(edgeHit);
      } else {
        setHoveredEdge(null);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left; const cy = e.clientY - rect.top;
      const dx = Math.abs(cx - dragStartRef.current.x);
      const dy = Math.abs(cy - dragStartRef.current.y);

      if (draggingRef.current && dx < 5 && dy < 5) {
        // Click — select node
        const clicked = draggingRef.current;
        setSelectedNode((prev) => prev?.id === clicked.id ? null : clicked);
        setFocusMode(false);
      }
      draggingRef.current = null;
      isPanningRef.current = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left; const cy = e.clientY - rect.top;
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      const { offsetX, offsetY, scale } = viewRef.current;
      const newScale = Math.max(0.2, Math.min(5, scale * delta));
      viewRef.current.offsetX = cx - (cx - offsetX) * (newScale / scale);
      viewRef.current.offsetY = cy - (cy - offsetY) * (newScale / scale);
      viewRef.current.scale = newScale;
      draw();
    };

    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("mouseup", onMouseUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("mouseup", onMouseUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [initialized, toWorld, draw, simulate]);

  // Cleanup on unmount
  useEffect(() => () => cancelAnimationFrame(animRef.current), []);

  const resetView = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = canvas.getBoundingClientRect().width;
    const H = canvas.getBoundingClientRect().height;
    viewRef.current = { offsetX: W / 2, offsetY: H / 2, scale: 1 };
    dampRef.current = 0.5;
    cancelAnimationFrame(animRef.current);
    animRef.current = requestAnimationFrame(simulate);
  };

  const zoom = (factor: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = canvas.getBoundingClientRect().width / 2;
    const H = canvas.getBoundingClientRect().height / 2;
    const { offsetX, offsetY, scale } = viewRef.current;
    const newScale = Math.max(0.2, Math.min(5, scale * factor));
    viewRef.current.offsetX = W - (W - offsetX) * (newScale / scale);
    viewRef.current.offsetY = H - (H - offsetY) * (newScale / scale);
    viewRef.current.scale = newScale;
    draw();
  };

  const nodeCount = nodesRef.current.length;
  const edgeCount = edgesRef.current.length;

  return (
    <div className="space-y-4">
      {/* Header + controls */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Ontology Graph</h2>
          <p className="text-xs text-muted-foreground font-mono">{nodeCount} nodes · {edgeCount} edges</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setSelectedNode(null); }}>
            <SelectTrigger className="h-8 w-[150px] text-xs"><SelectValue placeholder="All Types" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Types</SelectItem>
              {types?.map((t) => (
                <SelectItem key={t.slug} value={t.slug} className="text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color ?? "#64748b" }} />
                    {t.name}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setSelectedNode(null); }}>
            <SelectTrigger className="h-8 w-[130px] text-xs"><SelectValue placeholder="All Statuses" /></SelectTrigger>
            <SelectContent>
              {["all", "active", "warning", "critical", "down", "blocked", "delayed", "inactive"].map((s) => (
                <SelectItem key={s} value={s} className="text-xs font-mono">{s === "all" ? "All Statuses" : s}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            size="sm" variant={riskOnly ? "default" : "outline"}
            className="h-8 text-xs"
            onClick={() => { setRiskOnly((v) => !v); setSelectedNode(null); }}
          >
            <ShieldAlert className="w-3.5 h-3.5 mr-1" />
            {riskOnly ? "Risk Only" : "Risk Focus"}
          </Button>

          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => zoom(1.3)} title="Zoom in">
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => zoom(0.77)} title="Zoom out">
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={resetView} title="Reset view">
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          </div>

          {selectedNode && (
            <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground" onClick={() => { setSelectedNode(null); setFocusMode(false); }}>
              <X className="w-3.5 h-3.5 mr-1" /> Deselect
            </Button>
          )}
        </div>
      </div>

      {/* Canvas */}
      <Card className="relative overflow-hidden" style={{ height: 600 }}>
        {isLoading ? (
          <Skeleton className="h-full w-full rounded-none" />
        ) : (
          <>
            <canvas
              ref={canvasRef}
              className="w-full h-full bg-[#080c14] block"
              style={{ cursor: "grab" }}
            />

            {/* Node detail panel */}
            {selectedNode && (
              <NodeDetailPanel
                node={selectedNode}
                onClose={() => { setSelectedNode(null); setFocusMode(false); }}
                focusMode={focusMode}
                onToggleFocus={() => setFocusMode((v) => !v)}
              />
            )}

            {/* Edge popup */}
            {hoveredEdge && !selectedNode && (
              <EdgePopup edge={hoveredEdge.edge} x={hoveredEdge.x} y={hoveredEdge.y} onClose={() => setHoveredEdge(null)} />
            )}

            {/* Hover tooltip (when not clicked) */}
            {hoveredNode && !selectedNode && (
              <div className="absolute bottom-3 left-3 bg-card/90 backdrop-blur border border-border rounded-md px-3 py-2 pointer-events-none text-xs space-y-1">
                <div className="font-medium truncate max-w-[240px]">{hoveredNode.label}</div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <span className="font-mono">{hoveredNode.typeKey}</span>
                  <span>·</span>
                  <StatusBadge status={hoveredNode.status} />
                  {hoveredNode.riskScore != null && (
                    <><span>·</span><RiskScore score={hoveredNode.riskScore} /></>
                  )}
                </div>
                <div className="text-[10px] text-muted-foreground/60">Click to inspect · Drag to move · Scroll to zoom</div>
              </div>
            )}

            {/* Instructions when idle */}
            {!hoveredNode && !selectedNode && initialized && (
              <div className="absolute bottom-3 left-3 text-[10px] font-mono text-muted-foreground/40 pointer-events-none">
                Click node to inspect · Drag to move · Scroll/pinch to zoom · Drag canvas to pan
              </div>
            )}
          </>
        )}
      </Card>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-6 gap-y-2 px-1">
        <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground self-center">Legend:</div>

        <div className="flex items-center gap-4 flex-wrap">
          {[
            { label: "Active", color: "#22c55e" },
            { label: "Warning", color: "#f59e0b" },
            { label: "Critical / Down", color: "#ef4444" },
            { label: "Blocked", color: "#f97316" },
            { label: "Inactive", color: "#475569" },
          ].map(({ label, color }) => (
            <div key={label} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full border-2" style={{ borderColor: color, backgroundColor: "transparent" }} />
              <span className="text-[10px] text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-1.5 ml-2">
          <div className="w-3 h-3 rounded-full border border-dashed border-red-500 bg-transparent" />
          <span className="text-[10px] text-muted-foreground">High Risk (≥70)</span>
        </div>

        <div className="text-[10px] text-muted-foreground ml-auto">
          Node size = connection count
        </div>
      </div>

      {/* Type legend */}
      {types && (
        <div className="flex flex-wrap gap-2 px-1">
          {types.slice(0, 12).map((t) => (
            <div key={t.slug} className="flex items-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.color ?? "#64748b" }} />
              <span className="text-[10px] text-muted-foreground">{t.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
