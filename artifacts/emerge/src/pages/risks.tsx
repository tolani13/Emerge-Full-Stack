import { useState } from "react";
import { Link } from "wouter";
import {
  useGetRiskFindings,
  useGetRiskImpact,
  getGetRiskImpactQueryKey,
  useCreateWorkflowAction,
  useListActionTypes,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertTriangle,
  ShieldAlert,
  Zap,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitBranch,
  Network,
  RefreshCw,
  XCircle,
  CheckCircle2,
  Info,
  Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { StatusBadge, ObjectTypeBadge, EmptyState, LoadingState, ErrorState } from "@/components/shared";

// ── Severity config ────────────────────────────────────────────────────────────
const SEVERITY_CONFIG: Record<string, { label: string; color: string; bg: string; border: string; icon: React.ReactNode }> = {
  critical: {
    label: "CRITICAL",
    color: "text-red-400",
    bg: "bg-red-900/10",
    border: "border-red-500/30",
    icon: <XCircle className="w-4 h-4 text-red-400" />,
  },
  high: {
    label: "HIGH",
    color: "text-orange-400",
    bg: "bg-orange-900/10",
    border: "border-orange-500/30",
    icon: <AlertTriangle className="w-4 h-4 text-orange-400" />,
  },
  medium: {
    label: "MEDIUM",
    color: "text-amber-400",
    bg: "bg-amber-900/10",
    border: "border-amber-500/30",
    icon: <ShieldAlert className="w-4 h-4 text-amber-400" />,
  },
  low: {
    label: "LOW",
    color: "text-blue-400",
    bg: "bg-blue-900/10",
    border: "border-blue-500/30",
    icon: <Info className="w-4 h-4 text-blue-400" />,
  },
  informational: {
    label: "INFO",
    color: "text-slate-400",
    bg: "bg-slate-900/10",
    border: "border-slate-500/30",
    icon: <CheckCircle2 className="w-4 h-4 text-slate-400" />,
  },
};

const CATEGORY_ORDER = [
  "Blocked Orders",
  "Machine Downtime Impact",
  "Supplier Dependency Gaps",
  "Missing Material Links",
  "Bottleneck Work Centers",
  "High-Priority Risks",
  "Unknown Status Objects",
  "Unresolved Incidents",
  "Stale Decisions",
  "Weak Confidence Links",
];

// ── Types (mirrors API) ───────────────────────────────────────────────────────
interface Finding {
  id: string;
  category: string;
  severity: string;
  title: string;
  description: string;
  recommendedAction: string;
  confidence: number;
  detectedAt: string;
  objectId?: number;
  objectName?: string;
  typeKey?: string;
  affectedObjectIds: number[];
  affectedObjectNames: string[];
  triggerReason: string;
}

// ── Severity badge ────────────────────────────────────────────────────────────
function SeverityBadge({ severity }: { severity: string }) {
  const cfg = SEVERITY_CONFIG[severity] ?? SEVERITY_CONFIG.low;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-widest px-2 py-0.5 rounded border", cfg.color, cfg.bg, cfg.border)}>
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

// ── Finding row ───────────────────────────────────────────────────────────────
function FindingRow({ finding, onInspect }: { finding: Finding; onInspect: (f: Finding) => void }) {
  const [expanded, setExpanded] = useState(false);
  const cfg = SEVERITY_CONFIG[finding.severity] ?? SEVERITY_CONFIG.low;

  return (
    <div className={cn("border-l-2 rounded-r transition-colors", cfg.border, expanded ? cfg.bg : "hover:bg-muted/20")}>
      <button
        className="w-full text-left px-4 py-3 flex items-start gap-3"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="mt-0.5 shrink-0">{cfg.icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <SeverityBadge severity={finding.severity} />
            {finding.typeKey && (
              <span className="text-[10px] font-mono text-muted-foreground border border-border px-1.5 py-0.5 rounded uppercase">{finding.typeKey}</span>
            )}
          </div>
          <p className="font-semibold text-sm text-foreground leading-snug">{finding.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{finding.description}</p>
        </div>
        <div className="shrink-0 ml-2 flex items-center gap-2">
          <span className="text-xs text-muted-foreground hidden sm:inline">
            Confidence: <span className="font-mono">{finding.confidence}%</span>
          </span>
          {expanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-border/40 mt-1 pt-3">
          {/* Recommended action */}
          <div className="rounded bg-emerald-900/10 border border-emerald-500/20 px-3 py-2">
            <p className="text-[10px] font-mono text-emerald-400 uppercase tracking-wider mb-0.5">Recommended Action</p>
            <p className="text-sm text-foreground">{finding.recommendedAction}</p>
          </div>

          {/* Trigger reason */}
          <div className="rounded bg-muted/20 px-3 py-2">
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-0.5">Why This Was Flagged</p>
            <p className="text-xs text-muted-foreground font-mono">{finding.triggerReason}</p>
          </div>

          {/* Affected objects */}
          {finding.affectedObjectNames.length > 0 && (
            <div>
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1.5">Affected Objects ({finding.affectedObjectIds.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {finding.affectedObjectNames.slice(0, 8).map((name, i) => (
                  <Link
                    key={i}
                    href={`/entities/${finding.affectedObjectIds[i]}`}
                    className="text-xs font-mono text-primary border border-primary/20 px-2 py-0.5 rounded hover:bg-primary/10 transition-colors"
                  >
                    {name}
                  </Link>
                ))}
                {finding.affectedObjectNames.length > 8 && (
                  <span className="text-xs text-muted-foreground px-2 py-0.5">+{finding.affectedObjectNames.length - 8} more</span>
                )}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2 pt-1">
            {finding.objectId && (
              <Button size="sm" variant="outline" onClick={() => onInspect(finding)} className="gap-1.5 h-7 text-xs">
                <Network className="w-3 h-3" />
                Impact Analysis
              </Button>
            )}
            {finding.objectId && (
              <Button size="sm" variant="outline" asChild className="gap-1.5 h-7 text-xs">
                <Link href={`/entities/${finding.objectId}`}>
                  <ExternalLink className="w-3 h-3" />
                  View Entity
                </Link>
              </Button>
            )}
            {finding.objectId && (
              <Button size="sm" variant="outline" asChild className="gap-1.5 h-7 text-xs">
                <Link href={`/graph?focus=${finding.objectId}`}>
                  <GitBranch className="w-3 h-3" />
                  Inspect Graph
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Category section ──────────────────────────────────────────────────────────
function CategorySection({ category, findings, onInspect }: { category: string; findings: Finding[]; onInspect: (f: Finding) => void }) {
  const [collapsed, setCollapsed] = useState(false);
  const critCount = findings.filter((f) => f.severity === "critical").length;
  const highCount = findings.filter((f) => f.severity === "high").length;
  const worstSeverity = findings[0]?.severity ?? "low";
  const cfg = SEVERITY_CONFIG[worstSeverity] ?? SEVERITY_CONFIG.low;

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        className={cn("w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/20 transition-colors", collapsed ? "" : "border-b border-border/50")}
        onClick={() => setCollapsed((v) => !v)}
      >
        <span className={cn("w-2 h-2 rounded-full shrink-0", cfg.color.replace("text-", "bg-"))} />
        <span className="font-semibold text-sm flex-1">{category}</span>
        <div className="flex items-center gap-2">
          {critCount > 0 && (
            <span className="text-[10px] font-mono bg-red-900/20 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded">
              {critCount} CRITICAL
            </span>
          )}
          {highCount > 0 && (
            <span className="text-[10px] font-mono bg-orange-900/20 text-orange-400 border border-orange-500/30 px-1.5 py-0.5 rounded">
              {highCount} HIGH
            </span>
          )}
          <span className="text-xs text-muted-foreground font-mono">{findings.length} finding{findings.length !== 1 ? "s" : ""}</span>
          {collapsed ? <ChevronRight className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>
      {!collapsed && (
        <div className="divide-y divide-border/30">
          {findings.map((f) => (
            <FindingRow key={f.id} finding={f} onInspect={onInspect} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Impact Drawer ─────────────────────────────────────────────────────────────
function ImpactDrawer({ finding, onClose }: { finding: Finding | null; onClose: () => void }) {
  const objectId = finding?.objectId;
  const { data: impact, isLoading } = useGetRiskImpact(
    objectId!,
    { query: { enabled: !!objectId, queryKey: getGetRiskImpactQueryKey(objectId!) } }
  );
  const { data: actionTypes } = useListActionTypes();
  const createAction = useCreateWorkflowAction();

  const [creatingAction, setCreatingAction] = useState<string | null>(null);

  const handleCreateAction = async (actionLabel: string) => {
    if (!objectId || !actionTypes) return;
    const actionType = actionTypes.find((at) => at.name.toLowerCase().includes("escalate") || at.name.toLowerCase().includes("review")) ?? actionTypes[0];
    if (!actionType) return;

    setCreatingAction(actionLabel);
    try {
      await createAction.mutateAsync({
        data: {
          actionTypeSlug: actionType.slug,
          targetObjectId: objectId,
          requestedBy: "operator",
          payloadJson: {
            notes: `[Risk Finding] ${finding?.title}\n\nAction: ${actionLabel}\n\nTrigger: ${finding?.triggerReason}`,
            priority: finding?.severity === "critical" ? "critical" : finding?.severity === "high" ? "high" : "medium",
          },
        },
      });
    } finally {
      setCreatingAction(null);
    }
  };

  return (
    <Sheet open={!!finding} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-[520px] sm:max-w-[520px] overflow-y-auto bg-background border-border">
        <SheetHeader className="pb-4 border-b border-border">
          <SheetTitle className="font-mono tracking-tight text-base">Impact Analysis</SheetTitle>
          {finding && (
            <div className="space-y-1 mt-2">
              <SeverityBadge severity={finding.severity} />
              <p className="text-sm font-semibold mt-1">{finding.title}</p>
              <p className="text-xs text-muted-foreground">{finding.description}</p>
            </div>
          )}
        </SheetHeader>

        <div className="mt-5 space-y-5">
          {/* Why triggered */}
          {finding && (
            <div className="rounded bg-muted/20 border border-border px-3 py-2.5">
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Why Flagged</p>
              <p className="text-xs font-mono text-muted-foreground">{finding.triggerReason}</p>
            </div>
          )}

          {isLoading && <LoadingState rows={5} />}

          {impact && impact.rootObject && (
            <>
              {/* Root object */}
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Root Object</p>
                <div className="flex items-center gap-3 p-3 rounded border border-border bg-muted/10">
                  <div className="flex-1 min-w-0">
                    <Link href={`/entities/${impact.rootObject.id}`} className="font-semibold text-sm hover:underline text-primary">
                      {impact.rootObject.name}
                    </Link>
                    <div className="flex items-center gap-2 mt-1">
                      <ObjectTypeBadge typeKey={(impact.rootObject as any).typeKey ?? ""} typeLabel={(impact.rootObject as any).typeLabel} color={(impact.rootObject as any).typeColor} />
                      <StatusBadge status={impact.rootObject.status} />
                    </div>
                  </div>
                  <span className="font-mono text-xl font-bold text-red-400">{impact.rootObject.riskScore}</span>
                </div>
              </div>

              {/* Upstream dependencies */}
              {impact.upstream.length > 0 && (
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                    Upstream Dependencies ({impact.upstream.length})
                  </p>
                  <div className="space-y-1">
                    {impact.upstream.map((u) => (
                      <div key={u.id} className="flex items-center gap-2 px-3 py-2 rounded border border-border/50 bg-muted/5 text-xs">
                        <ArrowUpRight className="w-3 h-3 text-muted-foreground shrink-0" />
                        <Link href={`/entities/${u.id}`} className="font-medium hover:underline flex-1">{u.name}</Link>
                        <span className="font-mono text-muted-foreground text-[10px]">{u.relationship}</span>
                        <StatusBadge status={u.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Downstream dependents */}
              {impact.downstream.length > 0 && (
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                    Downstream Dependents ({impact.downstream.length})
                  </p>
                  <div className="space-y-1">
                    {impact.downstream.map((d) => (
                      <div key={d.id} className="flex items-center gap-2 px-3 py-2 rounded border border-border/50 bg-muted/5 text-xs">
                        <ArrowRight className="w-3 h-3 text-muted-foreground shrink-0" />
                        <Link href={`/entities/${d.id}`} className="font-medium hover:underline flex-1">{d.name}</Link>
                        <span className="font-mono text-muted-foreground text-[10px]">{d.relationship}</span>
                        <StatusBadge status={d.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Affected orders */}
              {impact.affectedOrders.length > 0 && (
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                    Affected Orders ({impact.affectedOrders.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {impact.affectedOrders.map((o) => (
                      <Link key={o.id} href={`/entities/${o.id}`} className="flex items-center gap-1.5 text-xs px-2 py-1 rounded border border-amber-500/20 bg-amber-900/10 text-amber-400 hover:bg-amber-900/20 transition-colors">
                        <Activity className="w-3 h-3" />
                        {o.name}
                        <StatusBadge status={o.status} />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Affected customers */}
              {impact.affectedCustomers.length > 0 && (
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                    Affected Customers ({impact.affectedCustomers.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {impact.affectedCustomers.map((c) => (
                      <Link key={c.id} href={`/entities/${c.id}`} className="text-xs px-2 py-1 rounded border border-red-500/20 bg-red-900/10 text-red-400 hover:bg-red-900/20 transition-colors">
                        {c.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Affected risks */}
              {impact.affectedRisks.length > 0 && (
                <div>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                    Connected Risks ({impact.affectedRisks.length})
                  </p>
                  <div className="space-y-1">
                    {impact.affectedRisks.map((r) => (
                      <div key={r.id} className="flex items-center gap-2 px-3 py-1.5 rounded border border-border/50 text-xs">
                        <ShieldAlert className="w-3 h-3 text-orange-400 shrink-0" />
                        <Link href={`/entities/${r.id}`} className="font-medium hover:underline flex-1">{r.name}</Link>
                        <span className="font-mono text-orange-400">{r.riskScore}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Suggested actions */}
              {impact.suggestedActions.length > 0 && (
                <div className="border-t border-border pt-4">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">
                    Recommended Actions
                  </p>
                  <div className="space-y-2">
                    {impact.suggestedActions.map((action, i) => {
                      const [verb, ...rest] = action.split(" — ");
                      return (
                        <div key={i} className="flex items-start gap-2 p-2.5 rounded border border-border/50 bg-muted/5">
                          <div className="flex-1 min-w-0">
                            <span className="text-xs font-semibold text-foreground">{verb}</span>
                            {rest.length > 0 && <span className="text-xs text-muted-foreground"> — {rest.join(" — ")}</span>}
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[10px] px-2 shrink-0"
                            disabled={createAction.isPending && creatingAction === action}
                            onClick={() => handleCreateAction(action)}
                          >
                            {createAction.isPending && creatingAction === action ? (
                              <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                            ) : (
                              "Create Action"
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Graph link */}
              <div className="pt-1 flex gap-2">
                <Button variant="outline" size="sm" asChild className="gap-1.5 flex-1">
                  <Link href={`/graph?focus=${objectId}`}>
                    <GitBranch className="w-3.5 h-3.5" />
                    View in Graph
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild className="gap-1.5 flex-1">
                  <Link href={`/entities/${objectId}`}>
                    <ExternalLink className="w-3.5 h-3.5" />
                    View Entity
                  </Link>
                </Button>
              </div>
            </>
          )}

          {impact && !impact.rootObject && (
            <EmptyState title="Object not found" description="This object may have been deleted." />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── Summary counts bar ────────────────────────────────────────────────────────
function SummaryBar({ findings }: { findings: Finding[] }) {
  const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    if (f.severity in counts) counts[f.severity]++;
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {(["critical", "high", "medium", "low"] as const).map((sev) => {
        const cfg = SEVERITY_CONFIG[sev];
        return (
          <div key={sev} className={cn("rounded-lg border p-3 flex items-center gap-3", cfg.border, cfg.bg)}>
            <div className="p-1.5 rounded">{cfg.icon}</div>
            <div>
              <p className={cn("text-2xl font-bold font-mono leading-none", cfg.color)}>{counts[sev]}</p>
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mt-0.5">{cfg.label}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function Risks() {
  const [inspecting, setInspecting] = useState<Finding | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const { data: rawFindings, isLoading, isError, refetch, isFetching } = useGetRiskFindings();
  const findings = (rawFindings ?? []) as Finding[];

  const filtered = findings.filter((f) => {
    if (severityFilter !== "all" && f.severity !== severityFilter) return false;
    if (categoryFilter !== "all" && f.category !== categoryFilter) return false;
    return true;
  });

  const byCategory = new Map<string, Finding[]>();
  for (const cat of CATEGORY_ORDER) byCategory.set(cat, []);
  for (const f of filtered) {
    const list = byCategory.get(f.category) ?? [];
    list.push(f);
    byCategory.set(f.category, list);
  }
  const activeCategories = CATEGORY_ORDER.filter((c) => (byCategory.get(c) ?? []).length > 0);
  const categories = [...new Set(findings.map((f) => f.category))].sort();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Risk Review</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Deterministic operational intelligence — {findings.length} finding{findings.length !== 1 ? "s" : ""} detected
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isFetching}
          className="gap-1.5 shrink-0"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {isLoading && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {isError && <ErrorState message="Failed to load risk findings. Check that the API server is running." />}

      {!isLoading && !isError && (
        <>
          {/* Summary bar */}
          <SummaryBar findings={findings} />

          {/* Filters */}
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-muted-foreground font-mono uppercase tracking-wider">Filter:</span>
            {/* Severity */}
            <div className="flex gap-1 flex-wrap">
              {["all", "critical", "high", "medium", "low"].map((s) => (
                <button
                  key={s}
                  onClick={() => setSeverityFilter(s)}
                  className={cn(
                    "text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded border transition-colors",
                    severityFilter === s
                      ? s === "all" ? "bg-primary text-primary-foreground border-primary" : `${SEVERITY_CONFIG[s]?.bg} ${SEVERITY_CONFIG[s]?.color} ${SEVERITY_CONFIG[s]?.border}`
                      : "border-border text-muted-foreground hover:border-muted-foreground/50"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
            <span className="text-muted-foreground/40 text-xs">|</span>
            {/* Category */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs font-mono bg-background border border-border rounded px-2 py-1 text-foreground"
            >
              <option value="all">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {(severityFilter !== "all" || categoryFilter !== "all") && (
              <button
                onClick={() => { setSeverityFilter("all"); setCategoryFilter("all"); }}
                className="text-[10px] font-mono text-muted-foreground hover:text-foreground underline"
              >
                Clear filters
              </button>
            )}
            {filtered.length !== findings.length && (
              <span className="text-xs text-muted-foreground ml-auto">{filtered.length} of {findings.length} findings</span>
            )}
          </div>

          {/* Findings by category */}
          {findings.length === 0 ? (
            <Card>
              <CardContent>
                <EmptyState
                  title="No findings detected"
                  description="All operational rules passed. Initialize demo data to see findings."
                  icon={<CheckCircle2 className="w-8 h-8" />}
                />
              </CardContent>
            </Card>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent>
                <EmptyState title="No findings match filters" description="Try adjusting your severity or category filter." />
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {activeCategories.map((cat) => {
                const catFindings = byCategory.get(cat) ?? [];
                if (catFindings.length === 0) return null;
                return (
                  <CategorySection
                    key={cat}
                    category={cat}
                    findings={catFindings}
                    onInspect={setInspecting}
                  />
                );
              })}
            </div>
          )}

          {/* Explainability note */}
          <div className="rounded border border-border/40 bg-muted/5 px-4 py-3 flex gap-3 items-start">
            <Zap className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-foreground">Fully Deterministic Intelligence</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Every finding is produced by an explicit rule — no AI, no black-box scoring. Each finding shows exactly why it was triggered ("Why Flagged") so any executive or analyst can verify the logic independently.
              </p>
            </div>
          </div>
        </>
      )}

      {/* Impact drawer */}
      <ImpactDrawer finding={inspecting} onClose={() => setInspecting(null)} />
    </div>
  );
}
