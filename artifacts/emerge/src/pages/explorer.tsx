import { useState, useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Slider } from "@/components/ui/slider";
import { useToast } from "@/hooks/use-toast";
import { useDebounce } from "@/hooks/use-debounce";
import {
  StatusBadge, PriorityBadge, ObjectTypeBadge, RiskScore, EmptyState, LoadingState,
} from "@/components/shared";
import { cn } from "@/lib/utils";
import {
  Search, SlidersHorizontal, LayoutGrid, Table2, X, ChevronDown,
  ChevronRight, ExternalLink, GitBranch, Activity, ClipboardList,
  Plus, Bookmark, Download, GitMerge, BarChart3, Shield, AlertTriangle,
  Link2, Link2Off, CheckSquare, Telescope, RefreshCw, ArrowUpDown,
  Info, Zap, Network,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ExplorerObject {
  id: number;
  name: string;
  description: string | null;
  externalId: string | null;
  typeKey: string;
  typeLabel: string;
  typeColor: string;
  status: string;
  lifecycleState: string;
  priority: string | null;
  owner: string | null;
  location: string | null;
  riskScore: number;
  confidenceScore: number;
  linkCount: number;
  tagsJson: string[];
  createdAt: string;
  updatedAt: string;
}

interface SearchResult {
  objects: ExplorerObject[];
  total: number;
  limit: number;
  offset: number;
  sortBy: string;
  sortOrder: string;
}

interface SummaryResult {
  total: number;
  byType: { typeKey: string; label: string; count: number; color: string }[];
  byStatus: { status: string; count: number }[];
  byPriority: { priority: string; count: number }[];
  highRiskCount: number;
  highRiskObjects: { id: number; name: string; riskScore: number; typeKey: string }[];
  blockedDownDelayedCount: number;
  blockedDownDelayedObjects: { id: number; name: string; status: string; typeKey: string }[];
  lowConfidenceCount: number;
  isolatedCount: number;
}

interface FilterOptions {
  objectTypes: { slug: string; name: string; color: string; icon: string | null }[];
  statuses: string[];
  priorities: string[];
  owners: string[];
  locations: string[];
}

interface CompareObject {
  id: number;
  name: string;
  typeKey: string;
  typeLabel: string;
  typeColor: string;
  status: string;
  lifecycleState: string;
  priority: string | null;
  owner: string | null;
  location: string | null;
  externalId: string | null;
  riskScore: number;
  confidenceScore: number;
  linkCount: number;
  inboundCount: number;
  outboundCount: number;
  openRiskCount: number;
  recentAuditCount: number;
  recentAuditEvents: { summary: string; eventType: string; createdAt: string }[];
  tags: string[];
  description: string | null;
}

interface FilterState {
  types: string[];
  statuses: string[];
  priorities: string[];
  owners: string[];
  locations: string[];
  minConfidence: number;
  maxConfidence: number;
  hasIncomingLinks: string;
  hasOutgoingLinks: string;
  hasOpenRisks: string;
  hasAuditEvents: string;
  isMissingDeps: string;
}

// ── API ───────────────────────────────────────────────────────────────────────

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function buildSearchParams(
  search: string,
  filters: FilterState,
  sortBy: string,
  sortOrder: string,
  page: number,
  pageSize: number
) {
  const p = new URLSearchParams();
  if (search) p.set("search", search);
  if (filters.types.length) p.set("types", filters.types.join(","));
  if (filters.statuses.length) p.set("statuses", filters.statuses.join(","));
  if (filters.priorities.length) p.set("priorities", filters.priorities.join(","));
  if (filters.owners.length) p.set("owners", filters.owners.join(","));
  if (filters.locations.length) p.set("locations", filters.locations.join(","));
  if (filters.minConfidence > 0) p.set("minConfidence", String(filters.minConfidence));
  if (filters.maxConfidence < 100) p.set("maxConfidence", String(filters.maxConfidence));
  if (filters.hasIncomingLinks !== "any") p.set("hasIncomingLinks", filters.hasIncomingLinks);
  if (filters.hasOutgoingLinks !== "any") p.set("hasOutgoingLinks", filters.hasOutgoingLinks);
  if (filters.hasOpenRisks !== "any") p.set("hasOpenRisks", filters.hasOpenRisks);
  if (filters.hasAuditEvents !== "any") p.set("hasAuditEvents", filters.hasAuditEvents);
  if (filters.isMissingDeps !== "any") p.set("isMissingDeps", filters.isMissingDeps);
  p.set("sortBy", sortBy);
  p.set("sortOrder", sortOrder);
  p.set("limit", String(pageSize));
  p.set("offset", String(page * pageSize));
  return p.toString();
}

const DEFAULT_FILTERS: FilterState = {
  types: [], statuses: [], priorities: [], owners: [], locations: [],
  minConfidence: 0, maxConfidence: 100,
  hasIncomingLinks: "any", hasOutgoingLinks: "any",
  hasOpenRisks: "any", hasAuditEvents: "any", isMissingDeps: "any",
};

const PAGE_SIZE = 50;

// ── Helpers ───────────────────────────────────────────────────────────────────

function activeFilterCount(f: FilterState): number {
  let n = f.types.length + f.statuses.length + f.priorities.length +
    f.owners.length + f.locations.length;
  if (f.minConfidence > 0 || f.maxConfidence < 100) n++;
  if (f.hasIncomingLinks !== "any") n++;
  if (f.hasOutgoingLinks !== "any") n++;
  if (f.hasOpenRisks !== "any") n++;
  if (f.hasAuditEvents !== "any") n++;
  if (f.isMissingDeps !== "any") n++;
  return n;
}

function exportCsv(objects: ExplorerObject[]) {
  const headers = ["id", "externalId", "name", "type", "status", "priority", "owner", "location", "riskScore", "confidenceScore", "linkCount", "tags"];
  const rows = objects.map((o) => [
    o.id, o.externalId ?? "", `"${o.name.replace(/"/g, '""')}"`, o.typeKey,
    o.status, o.priority ?? "", o.owner ?? "", o.location ?? "",
    o.riskScore, o.confidenceScore, o.linkCount,
    (o.tagsJson ?? []).join("|"),
  ]);
  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `object-export-${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Sub-components ────────────────────────────────────────────────────────────

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-mono border border-primary/20">
      {label}
      <button onClick={onRemove} className="hover:text-red-400 ml-0.5"><X className="w-2.5 h-2.5" /></button>
    </span>
  );
}

function BoolSelect({
  value, onChange, label,
}: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-7 text-[11px] font-mono w-[120px]">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="any">Any</SelectItem>
        <SelectItem value="true">Yes</SelectItem>
        <SelectItem value="false">No</SelectItem>
      </SelectContent>
    </Select>
  );
}

function ObjectRow({
  obj, selected, onToggle, onDetail, onGraph, onAudit,
}: {
  obj: ExplorerObject;
  selected: boolean;
  onToggle: () => void;
  onDetail: () => void;
  onGraph: () => void;
  onAudit: () => void;
}) {
  return (
    <tr className={cn(
      "border-b border-border/40 hover:bg-white/[0.02] transition-colors group",
      selected && "bg-primary/5 border-primary/20"
    )}>
      <td className="pl-4 pr-2 py-2.5 w-8">
        <Checkbox checked={selected} onCheckedChange={onToggle} className="border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary" />
      </td>
      <td className="pr-3 py-2.5 min-w-0">
        <div className="flex flex-col gap-0.5">
          <button onClick={onDetail} className="text-left text-sm font-medium text-foreground hover:text-primary transition-colors truncate max-w-[260px]">
            {obj.name}
          </button>
          {obj.externalId && (
            <span className="text-[10px] font-mono text-muted-foreground/60">{obj.externalId}</span>
          )}
        </div>
      </td>
      <td className="pr-3 py-2.5 w-36">
        <ObjectTypeBadge typeKey={obj.typeKey} typeLabel={obj.typeLabel} color={obj.typeColor} />
      </td>
      <td className="pr-3 py-2.5 w-28">
        <StatusBadge status={obj.status} />
      </td>
      <td className="pr-3 py-2.5 w-24">
        {obj.priority ? <PriorityBadge priority={obj.priority} /> : <span className="text-muted-foreground/30 text-xs">—</span>}
      </td>
      <td className="pr-3 py-2.5 w-32 text-xs text-muted-foreground truncate max-w-[130px]">
        {obj.owner ?? <span className="text-muted-foreground/30">—</span>}
      </td>
      <td className="pr-3 py-2.5 w-16 text-center">
        <RiskScore score={obj.riskScore} />
      </td>
      <td className="pr-3 py-2.5 w-16 text-center">
        <span className={cn("font-mono text-xs", obj.confidenceScore < 60 ? "text-amber-400" : "text-muted-foreground")}>
          {obj.confidenceScore}%
        </span>
      </td>
      <td className="pr-3 py-2.5 w-14 text-center">
        <span className="font-mono text-xs text-muted-foreground">{obj.linkCount}</span>
      </td>
      <td className="pr-4 py-2.5 w-28">
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={onDetail} title="Detail" className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button onClick={onGraph} title="View in Graph" className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
            <Network className="w-3.5 h-3.5" />
          </button>
          <button onClick={onAudit} title="Audit Trail" className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
            <ClipboardList className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
}

function ObjectCard({
  obj, selected, onToggle, onDetail, onGraph,
}: {
  obj: ExplorerObject;
  selected: boolean;
  onToggle: () => void;
  onDetail: () => void;
  onGraph: () => void;
}) {
  return (
    <Card className={cn(
      "relative cursor-pointer transition-all border hover:border-primary/30",
      selected ? "border-primary/40 bg-primary/5" : "border-border/40"
    )}>
      <CardContent className="p-4">
        <div className="flex items-start gap-2 mb-2">
          <Checkbox checked={selected} onCheckedChange={onToggle}
            className="mt-0.5 border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary" />
          <div className="flex-1 min-w-0">
            <button onClick={onDetail} className="text-left text-sm font-semibold text-foreground hover:text-primary transition-colors leading-snug line-clamp-2">
              {obj.name}
            </button>
            {obj.externalId && <p className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">{obj.externalId}</p>}
          </div>
          <RiskScore score={obj.riskScore} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
          <ObjectTypeBadge typeKey={obj.typeKey} typeLabel={obj.typeLabel} color={obj.typeColor} />
          <StatusBadge status={obj.status} />
          {obj.priority && <PriorityBadge priority={obj.priority} />}
        </div>
        {(obj.owner || obj.location) && (
          <p className="text-[11px] text-muted-foreground truncate mb-2">
            {[obj.owner, obj.location].filter(Boolean).join(" · ")}
          </p>
        )}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span className="flex items-center gap-1"><Link2 className="w-3 h-3" />{obj.linkCount}</span>
            <span className={obj.confidenceScore < 60 ? "text-amber-400" : ""}>{obj.confidenceScore}%</span>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={onDetail} title="Detail" className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
              <ExternalLink className="w-3 h-3" />
            </button>
            <button onClick={onGraph} title="Graph" className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
              <Network className="w-3 h-3" />
            </button>
          </div>
        </div>
        {(obj.tagsJson ?? []).length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {obj.tagsJson.slice(0, 3).map((t) => (
              <span key={t} className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-muted/30 text-muted-foreground border border-border/30">{t}</span>
            ))}
            {obj.tagsJson.length > 3 && <span className="text-[9px] font-mono text-muted-foreground/50">+{obj.tagsJson.length - 3}</span>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SummaryStrip({ summary, loading }: { summary: SummaryResult | undefined; loading: boolean }) {
  if (loading) return <div className="flex gap-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-7 w-24" />)}</div>;
  if (!summary) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
      <span className="px-2.5 py-1 rounded bg-muted/30 border border-border/40 text-foreground font-semibold">
        {summary.total} objects
      </span>
      {summary.byType.slice(0, 4).map((t) => (
        <span key={t.typeKey} className="px-2.5 py-1 rounded bg-muted/20 border border-border/30 text-muted-foreground flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color }} />
          {t.label}: {t.count}
        </span>
      ))}
      {summary.highRiskCount > 0 && (
        <span className="px-2.5 py-1 rounded bg-red-500/10 border border-red-500/20 text-red-400 flex items-center gap-1">
          <Shield className="w-3 h-3" />{summary.highRiskCount} high-risk
        </span>
      )}
      {summary.blockedDownDelayedCount > 0 && (
        <span className="px-2.5 py-1 rounded bg-orange-500/10 border border-orange-500/20 text-orange-400 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" />{summary.blockedDownDelayedCount} blocked/down
        </span>
      )}
      {summary.lowConfidenceCount > 0 && (
        <span className="px-2.5 py-1 rounded bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center gap-1">
          <Info className="w-3 h-3" />{summary.lowConfidenceCount} low-conf
        </span>
      )}
      {summary.isolatedCount > 0 && (
        <span className="px-2.5 py-1 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center gap-1">
          <Link2Off className="w-3 h-3" />{summary.isolatedCount} isolated
        </span>
      )}
    </div>
  );
}

function DetailDrawerContent({ objectId, onNavigate }: { objectId: number; onNavigate: (path: string) => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ["explorer-detail", objectId],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/objects/${objectId}`);
      if (!r.ok) throw new Error("Failed to load object");
      return r.json() as Promise<ExplorerObject & {
        outboundLinks: any[];
        inboundLinks: any[];
        recentActions: any[];
      }>;
    },
    staleTime: 30_000,
  });

  if (isLoading) return <LoadingState rows={5} />;
  if (!data) return <EmptyState title="Object not found" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <ObjectTypeBadge typeKey={data.typeKey} typeLabel={data.typeLabel} color={data.typeColor} />
        <StatusBadge status={data.status} />
        {data.priority && <PriorityBadge priority={data.priority} />}
      </div>
      {data.description && <p className="text-sm text-muted-foreground leading-relaxed">{data.description}</p>}

      <div className="grid grid-cols-2 gap-3">
        {[
          ["External ID", data.externalId],
          ["Owner", data.owner],
          ["Location", data.location],
          ["Risk Score", data.riskScore],
          ["Confidence", `${data.confidenceScore}%`],
          ["Links", data.linkCount],
        ].map(([label, value]) =>
          value != null ? (
            <div key={label as string} className="space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-mono">{label as string}</p>
              <p className="text-sm font-medium text-foreground">{String(value)}</p>
            </div>
          ) : null
        )}
      </div>

      {(data.tagsJson ?? []).length > 0 && (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-mono mb-2">Tags</p>
          <div className="flex flex-wrap gap-1">
            {data.tagsJson.map((t: string) => (
              <span key={t} className="px-2 py-0.5 rounded text-[10px] font-mono bg-muted/30 text-muted-foreground border border-border/30">{t}</span>
            ))}
          </div>
        </div>
      )}

      {data.outboundLinks?.length > 0 && (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-mono mb-2">Outbound Links ({data.outboundLinks.length})</p>
          <div className="space-y-1">
            {data.outboundLinks.slice(0, 6).map((l: any) => (
              <div key={l.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className="text-[9px] font-mono px-1.5 py-0 border-primary/20 text-primary/60">{l.linkTypeKey}</Badge>
                <span className="truncate">{l.toObject?.name ?? `#${l.toObjectId}`}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {data.inboundLinks?.length > 0 && (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-mono mb-2">Inbound Links ({data.inboundLinks.length})</p>
          <div className="space-y-1">
            {data.inboundLinks.slice(0, 6).map((l: any) => (
              <div key={l.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="truncate">{l.fromObject?.name ?? `#${l.fromObjectId}`}</span>
                <Badge variant="outline" className="text-[9px] font-mono px-1.5 py-0 border-primary/20 text-primary/60">{l.linkTypeKey}</Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {data.recentActions?.length > 0 && (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 font-mono mb-2">Recent Audit Events</p>
          <div className="space-y-1.5">
            {data.recentActions.slice(0, 4).map((a: any) => (
              <div key={a.id} className="text-xs text-muted-foreground leading-snug">
                <Badge variant="outline" className="text-[9px] font-mono px-1.5 py-0 mr-1.5 border-border/50">{a.eventType}</Badge>
                {a.summary}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="pt-2 flex flex-col gap-2">
        <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs" onClick={() => onNavigate(`/entities/${objectId}`)}>
          <ExternalLink className="w-3.5 h-3.5" /> Open Full Detail
        </Button>
        <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs" onClick={() => onNavigate("/graph")}>
          <Network className="w-3.5 h-3.5" /> View in Graph
        </Button>
        <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs" onClick={() => onNavigate("/audit")}>
          <ClipboardList className="w-3.5 h-3.5" /> View Audit Trail
        </Button>
        <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs" onClick={() => onNavigate("/actions")}>
          <Zap className="w-3.5 h-3.5" /> Create Action
        </Button>
        <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs" onClick={() => onNavigate("/risks")}>
          <Shield className="w-3.5 h-3.5" /> Run Risk Scan
        </Button>
      </div>
    </div>
  );
}

function ComparePanel({
  objectIds,
  onClose,
}: {
  objectIds: number[];
  onClose: () => void;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["explorer-compare", objectIds.sort().join(",")],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/explorer/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objectIds }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error((err as any).error ?? "Compare failed");
      }
      return r.json() as Promise<{ compared: CompareObject[]; generatedAt: string }>;
    },
    enabled: objectIds.length >= 2,
    staleTime: 30_000,
  });

  const fields: { label: string; key: keyof CompareObject; render?: (v: any) => React.ReactNode }[] = [
    { label: "Type", key: "typeLabel" },
    { label: "Status", key: "status", render: (v) => <StatusBadge status={v} /> },
    { label: "Priority", key: "priority", render: (v) => v ? <PriorityBadge priority={v} /> : <span className="text-muted-foreground/40">—</span> },
    { label: "Owner", key: "owner", render: (v) => v ?? <span className="text-muted-foreground/40">—</span> },
    { label: "Location", key: "location", render: (v) => v ?? <span className="text-muted-foreground/40">—</span> },
    { label: "Risk Score", key: "riskScore", render: (v) => <RiskScore score={v} /> },
    { label: "Confidence", key: "confidenceScore", render: (v) => <span className={cn("font-mono text-xs", v < 60 ? "text-amber-400" : "text-muted-foreground")}>{v}%</span> },
    { label: "Total Links", key: "linkCount", render: (v) => <span className="font-mono text-xs text-muted-foreground">{v}</span> },
    { label: "Inbound Links", key: "inboundCount", render: (v) => <span className="font-mono text-xs text-muted-foreground">{v}</span> },
    { label: "Outbound Links", key: "outboundCount", render: (v) => <span className="font-mono text-xs text-muted-foreground">{v}</span> },
    { label: "Open Risks", key: "openRiskCount", render: (v) => <span className={cn("font-mono text-xs", v > 0 ? "text-red-400" : "text-muted-foreground")}>{v}</span> },
    { label: "Audit Events", key: "recentAuditCount", render: (v) => <span className="font-mono text-xs text-muted-foreground">{v}</span> },
    { label: "Tags", key: "tags", render: (v: string[]) => v?.length ? v.slice(0, 3).join(", ") : <span className="text-muted-foreground/40">—</span> },
  ];

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto bg-background border-border">
        <DialogHeader>
          <DialogTitle className="font-mono tracking-tight flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-primary" />
            Object Comparison — {objectIds.length} objects
          </DialogTitle>
        </DialogHeader>
        {isLoading && <LoadingState rows={6} />}
        {error && <p className="text-sm text-destructive py-4">Failed to load comparison: {(error as Error).message}</p>}
        {data && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 pr-4 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-32">Property</th>
                  {data.compared.map((obj) => (
                    <th key={obj.id} className="text-left py-2 pr-4 min-w-[160px]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: obj.typeColor }} />
                        <span className="font-semibold text-foreground text-xs truncate">{obj.name}</span>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fields.map((field) => (
                  <tr key={field.key} className="border-b border-border/30 hover:bg-white/[0.015]">
                    <td className="py-2.5 pr-4 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">{field.label}</td>
                    {data.compared.map((obj) => (
                      <td key={obj.id} className="py-2.5 pr-4">
                        {field.render ? field.render(obj[field.key]) : <span className="text-sm text-foreground">{String(obj[field.key] ?? "—")}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-b border-border/30">
                  <td className="py-2.5 pr-4 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Recent Activity</td>
                  {data.compared.map((obj) => (
                    <td key={obj.id} className="py-2.5 pr-4 align-top">
                      {obj.recentAuditEvents.length === 0
                        ? <span className="text-muted-foreground/40 text-xs">None</span>
                        : <div className="space-y-1">
                          {obj.recentAuditEvents.map((a, i) => (
                            <div key={i} className="text-[10px] text-muted-foreground leading-snug">
                              <Badge variant="outline" className="text-[8px] font-mono px-1 py-0 border-border/50 mr-1">{a.eventType}</Badge>
                              {a.summary.length > 40 ? a.summary.slice(0, 40) + "…" : a.summary}
                            </div>
                          ))}
                        </div>
                      }
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SaveViewDialog({
  open,
  onOpenChange,
  filters,
  search,
  sortBy,
  sortOrder,
  viewMode,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  filters: FilterState;
  search: string;
  sortBy: string;
  sortOrder: string;
  viewMode: string;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const { toast } = useToast();
  const mutation = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${BASE}/api/saved-views`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          viewType: "explorer",
          configJson: { filters, search, sortBy, sortOrder, viewMode },
        }),
      });
      if (!r.ok) throw new Error("Failed to save");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Exploration saved", description: `"${name}" saved to Saved Views.` });
      setName("");
      onOpenChange(false);
      onSaved();
    },
    onError: (err) => toast({ title: "Save failed", description: (err as Error).message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-background border-border max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-mono tracking-tight flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-primary" />
            Save Exploration
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">Save the current search, filters, sort, and view mode as a named exploration.</p>
        <Input
          placeholder="Exploration name..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="font-mono text-sm"
          onKeyDown={(e) => e.key === "Enter" && name.trim() && mutation.mutate()}
        />
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button size="sm" onClick={() => mutation.mutate()} disabled={!name.trim() || mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function ObjectExplorer() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState("riskScore");
  const [sortOrder, setSortOrder] = useState("desc");
  const [viewMode, setViewMode] = useState<"table" | "card">("table");
  const [page, setPage] = useState(0);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [detailId, setDetailId] = useState<number | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [saveViewOpen, setSaveViewOpen] = useState(false);

  const queryParams = useMemo(
    () => buildSearchParams(debouncedSearch, filters, sortBy, sortOrder, page, PAGE_SIZE),
    [debouncedSearch, filters, sortBy, sortOrder, page]
  );

  const { data: searchResult, isLoading: searchLoading, isFetching } = useQuery<SearchResult>({
    queryKey: ["explorer-search", queryParams],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/explorer/search?${queryParams}`);
      if (!r.ok) throw new Error("Search failed");
      return r.json();
    },
    staleTime: 20_000,
    placeholderData: (prev) => prev,
  });

  const summaryParams = useMemo(
    () => buildSearchParams(debouncedSearch, filters, "riskScore", "desc", 0, 500).replace(/&(limit|offset|sortBy|sortOrder)=[^&]*/g, ""),
    [debouncedSearch, filters]
  );
  const { data: summary, isLoading: summaryLoading } = useQuery<SummaryResult>({
    queryKey: ["explorer-summary", summaryParams],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/explorer/summary?${summaryParams}`);
      if (!r.ok) throw new Error("Summary failed");
      return r.json();
    },
    staleTime: 20_000,
  });

  const { data: filterOptions } = useQuery<FilterOptions>({
    queryKey: ["explorer-filter-options"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/explorer/filter-options`);
      if (!r.ok) throw new Error("Failed to load filter options");
      return r.json();
    },
    staleTime: 60_000,
  });

  const objects = searchResult?.objects ?? [];
  const total = searchResult?.total ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const filterCount = activeFilterCount(filters);
  const selectedList = objects.filter((o) => selectedIds.has(o.id));

  const setFilter = useCallback(<K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(0);
    setSelectedIds(new Set());
  }, []);

  const clearFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setSearch("");
    setPage(0);
    setSelectedIds(new Set());
  }, []);

  const toggleSelect = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    if (selectedIds.size === objects.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(objects.map((o) => o.id)));
    }
  }, [selectedIds, objects]);

  const handleNavigate = useCallback((path: string) => {
    setDetailId(null);
    navigate(path);
  }, [navigate]);

  const handleExportCsv = useCallback(() => {
    const toExport = selectedList.length > 0 ? selectedList : objects;
    exportCsv(toExport);
    toast({ title: `Exported ${toExport.length} objects`, description: "CSV download started." });
  }, [selectedList, objects, toast]);

  const loadSavedView = useCallback((configJson: Record<string, unknown>) => {
    if (configJson.filters) setFilters(configJson.filters as FilterState);
    if (configJson.search) setSearch(configJson.search as string);
    if (configJson.sortBy) setSortBy(configJson.sortBy as string);
    if (configJson.sortOrder) setSortOrder(configJson.sortOrder as string);
    if (configJson.viewMode) setViewMode(configJson.viewMode as "table" | "card");
    setPage(0);
  }, []);

  const { data: savedViews } = useQuery({
    queryKey: ["saved-views"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/saved-views`);
      if (!r.ok) throw new Error("Failed to load saved views");
      return r.json() as Promise<{ id: number; name: string; viewType: string; configJson: Record<string, unknown> }[]>;
    },
    staleTime: 30_000,
  });

  const explorerViews = savedViews?.filter((v) => v.viewType === "explorer") ?? [];

  return (
    <div className="space-y-5 pb-24">

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Telescope className="w-5 h-5 text-primary" />
            Object Explorer
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Search, filter, compare, and analyze every entity in the ontology.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {explorerViews.length > 0 && (
            <Select onValueChange={(id) => {
              const v = explorerViews.find((s) => String(s.id) === id);
              if (v) loadSavedView(v.configJson);
            }}>
              <SelectTrigger className="h-8 text-xs w-40">
                <SelectValue placeholder="Saved Explorations" />
              </SelectTrigger>
              <SelectContent>
                {explorerViews.map((v) => (
                  <SelectItem key={v.id} value={String(v.id)} className="text-xs">{v.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={() => setSaveViewOpen(true)}>
            <Bookmark className="w-3.5 h-3.5" /> Save
          </Button>
          <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={() => {
            qc.invalidateQueries({ queryKey: ["explorer-search"] });
            qc.invalidateQueries({ queryKey: ["explorer-summary"] });
          }}>
            <RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} />
          </Button>
          <div className="flex items-center rounded border border-border overflow-hidden">
            <button
              className={cn("px-2.5 py-1.5 text-xs transition-colors", viewMode === "table" ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted/30")}
              onClick={() => setViewMode("table")}
            ><Table2 className="w-3.5 h-3.5" /></button>
            <button
              className={cn("px-2.5 py-1.5 text-xs transition-colors", viewMode === "card" ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted/30")}
              onClick={() => setViewMode("card")}
            ><LayoutGrid className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50" />
        <Input
          placeholder="Search by name, description, external ID, owner, location, tags, or properties..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          className="pl-9 pr-4 h-10 font-mono text-sm bg-card/50 border-border/60"
        />
        {search && (
          <button className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setSearch("")}>
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick filter row */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Type */}
        <Select value={filters.types[0] ?? "all"} onValueChange={(v) => setFilter("types", v === "all" ? [] : [v])}>
          <SelectTrigger className="h-8 text-xs w-40">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {filterOptions?.objectTypes.map((t) => (
              <SelectItem key={t.slug} value={t.slug}>
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color }} />
                  {t.name}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Status */}
        <Select value={filters.statuses[0] ?? "all"} onValueChange={(v) => setFilter("statuses", v === "all" ? [] : [v])}>
          <SelectTrigger className="h-8 text-xs w-36">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {filterOptions?.statuses.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Priority */}
        <Select value={filters.priorities[0] ?? "all"} onValueChange={(v) => setFilter("priorities", v === "all" ? [] : [v])}>
          <SelectTrigger className="h-8 text-xs w-32">
            <SelectValue placeholder="All Priorities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Priorities</SelectItem>
            {filterOptions?.priorities.map((p) => (
              <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Owner */}
        <Select value={filters.owners[0] ?? "all"} onValueChange={(v) => setFilter("owners", v === "all" ? [] : [v])}>
          <SelectTrigger className="h-8 text-xs w-40">
            <SelectValue placeholder="Any Owner" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any Owner</SelectItem>
            {filterOptions?.owners.map((o) => (
              <SelectItem key={o as string} value={o as string}>{o as string}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          size="sm"
          variant={advancedOpen ? "default" : "outline"}
          className="h-8 text-xs gap-1.5"
          onClick={() => setAdvancedOpen((v) => !v)}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Filters
          {filterCount > 0 && (
            <Badge variant="outline" className="ml-0.5 px-1 py-0 h-4 text-[9px] font-mono bg-primary/15 text-primary border-primary/30">
              {filterCount}
            </Badge>
          )}
        </Button>

        {(filterCount > 0 || search) && (
          <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground gap-1 hover:text-foreground" onClick={clearFilters}>
            <X className="w-3 h-3" /> Clear all
          </Button>
        )}

        {/* Sort */}
        <div className="ml-auto flex items-center gap-2">
          <Select value={sortBy} onValueChange={(v) => { setSortBy(v); setPage(0); }}>
            <SelectTrigger className="h-8 text-xs w-36">
              <ArrowUpDown className="w-3 h-3 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="riskScore">Risk Score</SelectItem>
              <SelectItem value="name">Name</SelectItem>
              <SelectItem value="status">Status</SelectItem>
              <SelectItem value="priority">Priority</SelectItem>
              <SelectItem value="confidence">Confidence</SelectItem>
              <SelectItem value="linkCount">Link Count</SelectItem>
              <SelectItem value="updatedAt">Last Updated</SelectItem>
              <SelectItem value="createdAt">Created At</SelectItem>
            </SelectContent>
          </Select>
          <button
            className="h-8 w-8 flex items-center justify-center rounded border border-border/50 hover:bg-muted/30 text-muted-foreground"
            onClick={() => setSortOrder((v) => v === "asc" ? "desc" : "asc")}
            title={sortOrder === "asc" ? "Ascending" : "Descending"}
          >
            <ChevronDown className={cn("w-4 h-4 transition-transform", sortOrder === "asc" && "rotate-180")} />
          </button>
        </div>
      </div>

      {/* Advanced filter panel */}
      <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
        <CollapsibleContent>
          <Card className="border-border/40 bg-card/30">
            <CardContent className="p-4">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Location</label>
                  <Select value={filters.locations[0] ?? "all"} onValueChange={(v) => setFilter("locations", v === "all" ? [] : [v])}>
                    <SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Any" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Any location</SelectItem>
                      {filterOptions?.locations.map((l) => (
                        <SelectItem key={l as string} value={l as string}>{l as string}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Confidence ({filters.minConfidence}–{filters.maxConfidence}%)</label>
                  <div className="pt-1">
                    <Slider
                      min={0} max={100} step={5}
                      value={[filters.minConfidence, filters.maxConfidence]}
                      onValueChange={([min, max]) => { setFilter("minConfidence", min); setFilter("maxConfidence", max); }}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Has Incoming Links</label>
                  <BoolSelect value={filters.hasIncomingLinks} onChange={(v) => setFilter("hasIncomingLinks", v)} label="Any" />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Has Outgoing Links</label>
                  <BoolSelect value={filters.hasOutgoingLinks} onChange={(v) => setFilter("hasOutgoingLinks", v)} label="Any" />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Has Open Risks</label>
                  <BoolSelect value={filters.hasOpenRisks} onChange={(v) => setFilter("hasOpenRisks", v)} label="Any" />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Has Audit Events</label>
                  <BoolSelect value={filters.hasAuditEvents} onChange={(v) => setFilter("hasAuditEvents", v)} label="Any" />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Isolated (No Links)</label>
                  <BoolSelect value={filters.isMissingDeps} onChange={(v) => setFilter("isMissingDeps", v)} label="Any" />
                </div>
              </div>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>

      {/* Active filter chips */}
      {filterCount > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {filters.types.map((t) => <FilterChip key={`t-${t}`} label={`type: ${t}`} onRemove={() => setFilter("types", filters.types.filter((x) => x !== t))} />)}
          {filters.statuses.map((s) => <FilterChip key={`s-${s}`} label={`status: ${s}`} onRemove={() => setFilter("statuses", filters.statuses.filter((x) => x !== s))} />)}
          {filters.priorities.map((p) => <FilterChip key={`p-${p}`} label={`priority: ${p}`} onRemove={() => setFilter("priorities", filters.priorities.filter((x) => x !== p))} />)}
          {filters.owners.map((o) => <FilterChip key={`o-${o}`} label={`owner: ${o}`} onRemove={() => setFilter("owners", filters.owners.filter((x) => x !== o))} />)}
          {filters.locations.map((l) => <FilterChip key={`l-${l}`} label={`location: ${l}`} onRemove={() => setFilter("locations", filters.locations.filter((x) => x !== l))} />)}
          {(filters.minConfidence > 0 || filters.maxConfidence < 100) && (
            <FilterChip label={`conf: ${filters.minConfidence}–${filters.maxConfidence}%`} onRemove={() => { setFilter("minConfidence", 0); setFilter("maxConfidence", 100); }} />
          )}
          {filters.hasIncomingLinks !== "any" && <FilterChip label={`incoming links: ${filters.hasIncomingLinks}`} onRemove={() => setFilter("hasIncomingLinks", "any")} />}
          {filters.hasOutgoingLinks !== "any" && <FilterChip label={`outgoing links: ${filters.hasOutgoingLinks}`} onRemove={() => setFilter("hasOutgoingLinks", "any")} />}
          {filters.hasOpenRisks !== "any" && <FilterChip label={`open risks: ${filters.hasOpenRisks}`} onRemove={() => setFilter("hasOpenRisks", "any")} />}
          {filters.hasAuditEvents !== "any" && <FilterChip label={`audit events: ${filters.hasAuditEvents}`} onRemove={() => setFilter("hasAuditEvents", "any")} />}
          {filters.isMissingDeps !== "any" && <FilterChip label={`isolated: ${filters.isMissingDeps}`} onRemove={() => setFilter("isMissingDeps", "any")} />}
        </div>
      )}

      {/* Summary strip */}
      <SummaryStrip summary={summary} loading={summaryLoading} />

      {/* Results */}
      {searchLoading ? (
        <LoadingState rows={8} />
      ) : objects.length === 0 ? (
        <EmptyState
          title="No objects found"
          description="Try adjusting your search terms or filters."
          icon={<Telescope className="w-8 h-8" />}
        />
      ) : viewMode === "table" ? (
        <Card className="border-border/40 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/60 bg-muted/20">
                  <th className="pl-4 pr-2 py-2.5 w-8">
                    <Checkbox
                      checked={selectedIds.size === objects.length && objects.length > 0}
                      onCheckedChange={toggleSelectAll}
                      className="border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                    />
                  </th>
                  <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Name</th>
                  <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-36">Type</th>
                  <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-28">Status</th>
                  <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-24">Priority</th>
                  <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-32">Owner</th>
                  <th className="text-center pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-16">Risk</th>
                  <th className="text-center pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-16">Conf.</th>
                  <th className="text-center pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-14">Links</th>
                  <th className="pr-4 py-2.5 w-28" />
                </tr>
              </thead>
              <tbody>
                {objects.map((obj) => (
                  <ObjectRow
                    key={obj.id}
                    obj={obj}
                    selected={selectedIds.has(obj.id)}
                    onToggle={() => toggleSelect(obj.id)}
                    onDetail={() => setDetailId(obj.id)}
                    onGraph={() => navigate("/graph")}
                    onAudit={() => navigate("/audit")}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {objects.map((obj) => (
            <ObjectCard
              key={obj.id}
              obj={obj}
              selected={selectedIds.has(obj.id)}
              onToggle={() => toggleSelect(obj.id)}
              onDetail={() => setDetailId(obj.id)}
              onGraph={() => navigate("/graph")}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-muted-foreground font-mono">
            Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="h-7 text-xs">Previous</Button>
            <span className="text-xs font-mono text-muted-foreground">Page {page + 1} / {totalPages}</span>
            <Button size="sm" variant="outline" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)} className="h-7 text-xs">Next</Button>
          </div>
        </div>
      )}

      {/* Object Set Action Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-primary/30 bg-background/95 backdrop-blur-sm shadow-2xl shadow-black/40">
            <CheckSquare className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-primary font-mono">{selectedIds.size} selected</span>
            <div className="w-px h-4 bg-border mx-1" />
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5"
              disabled={selectedIds.size < 2 || selectedIds.size > 8}
              onClick={() => setCompareOpen(true)}
              title={selectedIds.size < 2 ? "Select 2–8 objects to compare" : selectedIds.size > 8 ? "Maximum 8 objects" : "Compare selected"}
            >
              <GitMerge className="w-3.5 h-3.5" /> Compare
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={() => navigate("/graph")}>
              <Network className="w-3.5 h-3.5" /> Open in Graph
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={handleExportCsv}>
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={() => setSaveViewOpen(true)}>
              <Bookmark className="w-3.5 h-3.5" /> Save View
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={() => navigate("/risks")}>
              <Shield className="w-3.5 h-3.5" /> Dependency Scan
            </Button>
            <div className="w-px h-4 bg-border mx-1" />
            <button onClick={() => setSelectedIds(new Set())} className="p-1 text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      <Sheet open={detailId !== null} onOpenChange={(open) => !open && setDetailId(null)}>
        <SheetContent className="w-[480px] sm:max-w-[480px] overflow-y-auto bg-background border-border">
          <SheetHeader>
            <SheetTitle className="font-mono tracking-tight text-sm">
              {objects.find((o) => o.id === detailId)?.name ?? "Object Detail"}
            </SheetTitle>
          </SheetHeader>
          <div className="mt-5">
            {detailId !== null && (
              <DetailDrawerContent objectId={detailId} onNavigate={handleNavigate} />
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Compare Panel */}
      {compareOpen && selectedIds.size >= 2 && (
        <ComparePanel objectIds={[...selectedIds].slice(0, 8)} onClose={() => setCompareOpen(false)} />
      )}

      {/* Save View Dialog */}
      <SaveViewDialog
        open={saveViewOpen}
        onOpenChange={setSaveViewOpen}
        filters={filters}
        search={search}
        sortBy={sortBy}
        sortOrder={sortOrder}
        viewMode={viewMode}
        onSaved={() => qc.invalidateQueries({ queryKey: ["saved-views"] })}
      />
    </div>
  );
}
