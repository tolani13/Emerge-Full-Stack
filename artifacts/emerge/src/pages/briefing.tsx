import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  useGetExecutiveBriefing,
  getGetExecutiveBriefingQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/shared";
import {
  AlertTriangle,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  Shield,
  Activity,
  Database,
  Network,
  ClipboardList,
  FileText,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Factory,
  Zap,
  Package,
  Truck,
  TriangleAlert,
  Info,
  Clock,
  User,
  Layers,
  BarChart3,
  BookOpen,
} from "lucide-react";

// ── Risk level colours ────────────────────────────────────────────────────────
const LEVEL_CONFIG = {
  critical: {
    border: "border-red-500/40",
    bg: "bg-red-900/8",
    badge: "bg-red-500/15 text-red-400 border-red-500/30",
    text: "text-red-400",
    icon: <AlertTriangle className="w-5 h-5 text-red-400" />,
    dot: "bg-red-500",
  },
  elevated: {
    border: "border-orange-500/40",
    bg: "bg-orange-900/8",
    badge: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    text: "text-orange-400",
    icon: <TrendingUp className="w-5 h-5 text-orange-400" />,
    dot: "bg-orange-500",
  },
  caution: {
    border: "border-amber-500/40",
    bg: "bg-amber-900/8",
    badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    text: "text-amber-400",
    icon: <TrendingDown className="w-5 h-5 text-amber-400" />,
    dot: "bg-amber-500",
  },
  nominal: {
    border: "border-emerald-500/30",
    bg: "bg-emerald-900/5",
    badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    text: "text-emerald-400",
    icon: <CheckCircle2 className="w-5 h-5 text-emerald-400" />,
    dot: "bg-emerald-500",
  },
};

const SEVERITY_CONFIG: Record<string, { badge: string; dot: string }> = {
  critical:      { badge: "bg-red-500/15 text-red-400 border-red-500/30",      dot: "bg-red-500" },
  high:          { badge: "bg-orange-500/15 text-orange-400 border-orange-500/30", dot: "bg-orange-500" },
  medium:        { badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",    dot: "bg-amber-500" },
  low:           { badge: "bg-slate-500/15 text-slate-400 border-slate-500/30",    dot: "bg-slate-500" },
  informational: { badge: "bg-blue-500/15 text-blue-400 border-blue-500/30",       dot: "bg-blue-500" },
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function SectionLabel({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <div className="text-muted-foreground">{icon}</div>
      <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{label}</span>
    </div>
  );
}

function StatTile({
  label,
  value,
  sub,
  alert,
  warn,
}: {
  label: string;
  value: string | number;
  sub?: string;
  alert?: boolean;
  warn?: boolean;
}) {
  const cls = alert
    ? "text-red-400"
    : warn
    ? "text-amber-400"
    : "text-foreground";
  return (
    <div className="flex flex-col gap-0.5 p-4 border border-border rounded-lg bg-background/30">
      <div className={`text-2xl font-bold font-mono ${cls}`}>{value}</div>
      <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{label}</div>
      {sub && <div className="text-[9px] text-muted-foreground/60 mt-0.5 truncate">{sub}</div>}
    </div>
  );
}

function CollapsibleSection({
  title,
  icon,
  children,
  defaultOpen = true,
  badge,
  badgeAlert,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  badge?: number | string;
  badgeAlert?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card>
      <CardHeader
        className="py-3 px-5 border-b border-border cursor-pointer select-none"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="text-muted-foreground">{icon}</div>
            <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
              {title}
            </CardTitle>
            {badge !== undefined && (
              <Badge
                variant="outline"
                className={`font-mono text-[9px] uppercase ml-1 ${
                  badgeAlert
                    ? "text-red-400 border-red-500/30 bg-red-500/10"
                    : "text-muted-foreground border-border"
                }`}
              >
                {badge}
              </Badge>
            )}
          </div>
          {open ? (
            <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
          )}
        </div>
      </CardHeader>
      {open && <CardContent className="p-5">{children}</CardContent>}
    </Card>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ExecutiveBriefing() {
  const [demoOpen, setDemoOpen] = useState(false);
  const [, navigate] = useLocation();

  const { data, isLoading, refetch, isFetching } = useGetExecutiveBriefing({
    query: { queryKey: getGetExecutiveBriefingQueryKey() },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Executive Briefing</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Synthesizing operational state…</p>
          </div>
        </div>
        <LoadingState rows={6} />
      </div>
    );
  }

  if (!data) return null;

  const { executiveSummary, operationalState: ops, attentionItems, dependencyExposure, dataConfidence, decisionQueue } = data;
  const levelCfg = LEVEL_CONFIG[executiveSummary.level as keyof typeof LEVEL_CONFIG] ?? LEVEL_CONFIG.nominal;

  const criticalFindings   = attentionItems.filter((f) => f.severity === "critical");
  const highFindings       = attentionItems.filter((f) => f.severity === "high");
  const otherFindings      = attentionItems.filter((f) => f.severity !== "critical" && f.severity !== "high");

  const totalQueueItems =
    decisionQueue.pendingActions.length +
    decisionQueue.proposedDecisions.length +
    decisionQueue.unresolvedIncidents.length +
    decisionQueue.risksWithoutOwner.length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Executive Briefing</h1>
          <p className="text-xs text-muted-foreground mt-1 font-mono">
            Generated {new Date(data.generatedAt).toLocaleDateString("en-US", {
              weekday: "short", month: "short", day: "numeric", year: "numeric",
              hour: "2-digit", minute: "2-digit",
            })} · deterministic · no AI inference
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs font-mono gap-1.5"
            onClick={() => setDemoOpen((v) => !v)}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Demo Story
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs font-mono gap-1.5"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Demo Story Panel */}
      {demoOpen && (
        <Card className="border-blue-500/30 bg-blue-900/5">
          <CardContent className="p-5">
            <div className="flex items-center gap-2 mb-3">
              <BookOpen className="w-4 h-4 text-blue-400" />
              <span className="text-xs font-mono uppercase tracking-wider text-blue-400">Apex Automotive — Demo Scenario</span>
            </div>
            <div className="space-y-2 text-sm text-foreground/80">
              <p className="flex items-start gap-2">
                <span className="text-red-400 font-mono font-bold shrink-0 mt-0.5">1.</span>
                A servo motor fails in the <strong className="text-foreground">FANUC R-2000iB/165F Welding Robot #1</strong>. The machine is marked DOWN.
              </p>
              <p className="flex items-start gap-2">
                <span className="text-orange-400 font-mono font-bold shrink-0 mt-0.5">2.</span>
                That machine supports the <strong className="text-foreground">Spot Weld Assembly — Body Side</strong> work center. The work center is now at risk.
              </p>
              <p className="flex items-start gap-2">
                <span className="text-amber-400 font-mono font-bold shrink-0 mt-0.5">3.</span>
                That work center is needed to complete <strong className="text-foreground">WO-2025-1847 — Body Side Assembly LH</strong>. The production order is blocked.
              </p>
              <p className="flex items-start gap-2">
                <span className="text-amber-400 font-mono font-bold shrink-0 mt-0.5">4.</span>
                That order feeds a customer delivery. The downstream impact reaches the customer without any manual analysis.
              </p>
              <p className="flex items-start gap-2">
                <span className="text-blue-400 font-mono font-bold shrink-0 mt-0.5">5.</span>
                The ontology encodes these relationships. This briefing reads the graph and tells you exactly what's at risk — in plain English — without any human synthesis.
              </p>
              <p className="flex items-start gap-2">
                <span className="text-emerald-400 font-mono font-bold shrink-0 mt-0.5">6.</span>
                The <strong className="text-foreground">Action Center</strong> and <strong className="text-foreground">Audit Log</strong> show every controlled response, who approved it, and when it was executed.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" className="h-7 text-xs gap-1" asChild>
                <Link href="/risk">Open Risk Review</Link>
              </Button>
              <Button variant="outline" size="sm" className="h-7 text-xs gap-1" asChild>
                <Link href="/graph">Open Ontology Graph</Link>
              </Button>
              <Button variant="outline" size="sm" className="h-7 text-xs gap-1" asChild>
                <Link href="/actions">Open Action Center</Link>
              </Button>
              <Button variant="outline" size="sm" className="h-7 text-xs gap-1" asChild>
                <Link href="/audit">Open Audit Log</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Section 6: Executive Summary ──────────────────────────────────────── */}
      <Card className={`${levelCfg.border} ${levelCfg.bg}`}>
        <CardContent className="p-5">
          <div className="flex items-start gap-4">
            <div className={`p-2.5 rounded-lg shrink-0 ${levelCfg.bg} border ${levelCfg.border}`}>
              {levelCfg.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <Badge variant="outline" className={`font-mono text-[9px] uppercase tracking-wider ${levelCfg.badge}`}>
                  Risk Level: {executiveSummary.level}
                </Badge>
                <span className="text-[9px] font-mono text-muted-foreground/50 uppercase">Executive Summary</span>
              </div>
              <p className={`text-sm font-semibold leading-snug mb-3 ${levelCfg.text}`}>
                {executiveSummary.headline}
              </p>
              <div className="space-y-1.5">
                {executiveSummary.body.map((line, i) => (
                  <p key={i} className="text-[13px] text-foreground/85 leading-relaxed flex items-start gap-2">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 mt-2 ${levelCfg.dot}`} />
                    {line}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Section 1: Operational State ─────────────────────────────────────── */}
      <CollapsibleSection
        title="Operational State"
        icon={<Activity className="w-3.5 h-3.5" />}
        badge={ops.machinesDown > 0 || ops.blockedOrders > 0 ? "ALERT" : undefined}
        badgeAlert={ops.machinesDown > 0 || ops.blockedOrders > 0}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <StatTile label="Facilities"            value={ops.totalFacilities}        />
          <StatTile label="Active Work Centers"   value={ops.activeWorkCenters}      />
          <StatTile
            label="Machines Down"
            value={ops.machinesDown}
            alert={ops.machinesDown > 0}
            sub={(ops.machinesDownNames ?? []).slice(0, 1).join(", ")}
          />
          <StatTile
            label="Blocked Orders"
            value={ops.blockedOrders}
            alert={ops.blockedOrders > 0}
            sub={(ops.blockedOrderNames ?? []).slice(0, 1).join(", ")}
          />
          <StatTile
            label="High-Priority Risks"
            value={ops.highPriorityRisks}
            warn={ops.highPriorityRisks > 0}
          />
          <StatTile
            label="Open Incidents"
            value={ops.unresolvedIncidents}
            warn={ops.unresolvedIncidents > 0}
          />
          <StatTile
            label="Supplier Gaps"
            value={ops.supplierDependencyGaps}
            warn={ops.supplierDependencyGaps > 0}
          />
        </div>
        {(ops.machinesDownNames?.length ?? 0) > 0 && (
          <div className="mt-3 p-3 bg-red-900/8 border border-red-500/20 rounded-lg">
            <p className="text-xs text-red-400 font-mono">
              <strong>Down:</strong> {(ops.machinesDownNames ?? []).join(" · ")}
            </p>
          </div>
        )}
        {(ops.blockedOrderNames?.length ?? 0) > 0 && (
          <div className="mt-2 p-3 bg-orange-900/8 border border-orange-500/20 rounded-lg">
            <p className="text-xs text-orange-400 font-mono">
              <strong>Blocked:</strong> {(ops.blockedOrderNames ?? []).join(" · ")}
            </p>
          </div>
        )}
      </CollapsibleSection>

      {/* ── Section 2: What Needs Attention ──────────────────────────────────── */}
      <CollapsibleSection
        title="What Needs Attention"
        icon={<TriangleAlert className="w-3.5 h-3.5" />}
        badge={attentionItems.length}
        badgeAlert={criticalFindings.length > 0}
      >
        {attentionItems.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            No active findings. All systems within expected parameters.
          </div>
        ) : (
          <div className="space-y-3">
            {[...criticalFindings, ...highFindings, ...otherFindings].map((f) => {
              const sev = SEVERITY_CONFIG[f.severity] ?? SEVERITY_CONFIG.low;
              return (
                <div key={f.id} className="border border-border rounded-lg overflow-hidden">
                  <div className="flex items-start gap-3 px-4 py-3">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 mt-2 ${sev.dot}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <Badge variant="outline" className={`font-mono text-[9px] uppercase ${sev.badge}`}>
                          {f.severity}
                        </Badge>
                        <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-wide">{f.category}</span>
                        {f.objectName && (
                          <Link
                            href={f.objectId ? `/entities/${f.objectId}` : "#"}
                            className="text-[9px] font-mono text-blue-400 hover:underline flex items-center gap-0.5"
                          >
                            {f.objectName.slice(0, 40)}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </Link>
                        )}
                      </div>
                      <p className="text-sm text-foreground font-medium leading-snug">{f.title}</p>
                      <p className="text-[12px] text-muted-foreground mt-0.5 leading-relaxed">{f.description}</p>
                      {(f.affectedObjectNames?.length ?? 0) > 0 && (
                        <p className="text-[11px] text-muted-foreground/70 mt-1">
                          <span className="text-muted-foreground font-medium">Affects:</span>{" "}
                          {(f.affectedObjectNames ?? []).join(", ")}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[9px] font-mono text-muted-foreground/50 mb-2">Confidence</p>
                      <div className="text-xs font-mono text-muted-foreground">{f.confidence}%</div>
                    </div>
                  </div>
                  <div className="px-4 py-2 bg-white/2 border-t border-border flex items-start gap-2">
                    <Zap className="w-3 h-3 text-muted-foreground shrink-0 mt-0.5" />
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      <span className="text-muted-foreground font-medium">Action: </span>
                      {f.recommendedAction}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="mt-3 flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" asChild>
            <Link href="/risk">
              <Shield className="w-3 h-3" />
              Open Full Risk Review
              <ExternalLink className="w-2.5 h-2.5" />
            </Link>
          </Button>
        </div>
      </CollapsibleSection>

      {/* ── Section 3: Dependency Exposure ───────────────────────────────────── */}
      <CollapsibleSection
        title="Dependency Exposure"
        icon={<Network className="w-3.5 h-3.5" />}
        defaultOpen={true}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Work Centers */}
          <div>
            <SectionLabel icon={<Factory className="w-3.5 h-3.5" />} label="Work Centers — Most Connected" />
            <div className="space-y-2">
              {dependencyExposure.topWorkCenters.map((wc) => (
                <div key={wc.id} className="flex items-center gap-3 py-2 border-b border-border/50 last:border-0">
                  <div className="flex-1 min-w-0">
                    <Link href={`/entities/${wc.id}`} className="text-sm font-medium hover:underline text-foreground flex items-center gap-1">
                      {wc.name}
                      <ExternalLink className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                    </Link>
                    <p className="text-[10px] text-muted-foreground font-mono">
                      {wc.outbound} outbound · {wc.inbound} inbound
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className={`w-1.5 h-1.5 rounded-full ${
                      wc.status === "blocked" ? "bg-orange-500" :
                      wc.status === "critical" ? "bg-red-500" :
                      wc.status === "down" ? "bg-red-600" :
                      wc.status === "warning" ? "bg-amber-500" :
                      "bg-emerald-500"
                    }`} />
                    <span className="text-lg font-bold font-mono text-foreground/70">{wc.linkCount}</span>
                    <span className="text-[9px] font-mono text-muted-foreground uppercase">links</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Suppliers */}
          <div>
            <SectionLabel icon={<Truck className="w-3.5 h-3.5" />} label="Suppliers — Material Coverage" />
            <div className="space-y-2">
              {dependencyExposure.supplierConcentration.length === 0 ? (
                <p className="text-xs text-muted-foreground">No supplier relationships found.</p>
              ) : (
                dependencyExposure.supplierConcentration.map((sup) => (
                  <div key={sup.id} className="flex items-center gap-3 py-2 border-b border-border/50 last:border-0">
                    <div className="flex-1 min-w-0">
                      <Link href={`/entities/${sup.id}`} className="text-sm font-medium hover:underline text-foreground flex items-center gap-1">
                        {sup.name}
                        <ExternalLink className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                      </Link>
                      {sup.suppliedNames.length > 0 && (
                        <p className="text-[10px] text-muted-foreground font-mono truncate">
                          {sup.suppliedNames.join(" · ")}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-lg font-bold font-mono text-foreground/70">{sup.suppliedCount}</span>
                      <span className="text-[9px] font-mono text-muted-foreground uppercase">items</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Critical Machines */}
          {dependencyExposure.criticalMachines.length > 0 && (
            <div>
              <SectionLabel icon={<Zap className="w-3.5 h-3.5" />} label="Critical Machines — Affecting Active Work" />
              <div className="space-y-2">
                {dependencyExposure.criticalMachines.map((m) => (
                  <div key={m.id} className="p-3 border border-border rounded-lg bg-background/20">
                    <div className="flex items-center gap-2 mb-1">
                      <Link href={`/entities/${m.id}`} className="text-sm font-medium hover:underline text-foreground flex items-center gap-1">
                        {m.name}
                        <ExternalLink className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                      </Link>
                      <Badge variant="outline" className={`font-mono text-[9px] uppercase ${
                        m.status === "down" ? "text-red-400 border-red-500/30 bg-red-500/10" :
                        m.status === "critical" ? "text-red-400 border-red-500/30" :
                        "text-amber-400 border-amber-500/30"
                      }`}>
                        {m.status ?? "unknown"}
                      </Badge>
                    </div>
                    {m.affectedWorkCenters.length > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        Affects work centers: <span className="text-foreground/70">{m.affectedWorkCenters.join(", ")}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Materials without supplier */}
          {dependencyExposure.materialsWithoutSupplier.length > 0 && (
            <div>
              <SectionLabel icon={<Package className="w-3.5 h-3.5" />} label="Unlinked Materials — No Supplier" />
              <div className="space-y-1.5">
                {dependencyExposure.materialsWithoutSupplier.map((m) => (
                  <div key={m.id} className="flex items-center gap-2 py-1.5 border-b border-border/40 last:border-0">
                    <div className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    <Link href={`/entities/${m.id}`} className="text-sm hover:underline text-foreground flex items-center gap-1">
                      {m.name}
                      <ExternalLink className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                    </Link>
                    <span className="text-[9px] font-mono text-muted-foreground ml-auto">{m.typeKey}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" asChild>
            <Link href="/graph">
              <Network className="w-3 h-3" />
              Ontology Graph
              <ExternalLink className="w-2.5 h-2.5" />
            </Link>
          </Button>
        </div>
      </CollapsibleSection>

      {/* ── Section 4: Data Confidence ────────────────────────────────────────── */}
      <CollapsibleSection
        title="Data Confidence"
        icon={<Database className="w-3.5 h-3.5" />}
        badge={`${dataConfidence.coverageScore}%`}
        badgeAlert={dataConfidence.coverageScore < 70}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          <StatTile
            label="Weak Links"
            value={dataConfidence.weakLinkCount}
            warn={dataConfidence.weakLinkCount > 0}
            sub="confidence < 60%"
          />
          <StatTile
            label="Unknown Status"
            value={dataConfidence.unknownStatusCount}
            warn={dataConfidence.unknownStatusCount > 0}
          />
          <StatTile
            label="Isolated Objects"
            value={dataConfidence.isolatedObjectCount}
            warn={dataConfidence.isolatedObjectCount > 0}
            sub="no relationships"
          />
          <StatTile
            label="Stale Records"
            value={dataConfidence.staleObjectCount}
            warn={dataConfidence.staleObjectCount > 0}
            sub="> 90 days"
          />
        </div>

        {/* Coverage score bar */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-mono uppercase text-muted-foreground">Data Coverage Score</span>
            <span className={`text-sm font-bold font-mono ${
              dataConfidence.coverageScore >= 80 ? "text-emerald-400" :
              dataConfidence.coverageScore >= 60 ? "text-amber-400" : "text-red-400"
            }`}>{dataConfidence.coverageScore}%</span>
          </div>
          <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                dataConfidence.coverageScore >= 80 ? "bg-emerald-500" :
                dataConfidence.coverageScore >= 60 ? "bg-amber-500" : "bg-red-500"
              }`}
              style={{ width: `${dataConfidence.coverageScore}%` }}
            />
          </div>
          <p className="text-[10px] text-muted-foreground mt-1.5">
            Score is deducted for weak links (−5 ea), unknown-status objects (−3 ea), and isolated objects (−2 ea).
          </p>
        </div>

        {(dataConfidence.isolatedObjects?.length ?? 0) > 0 && (
          <div>
            <p className="text-[10px] font-mono uppercase text-muted-foreground mb-2">Sample Isolated Objects</p>
            <div className="space-y-1">
              {(dataConfidence.isolatedObjects ?? []).map((o) => (
                <div key={o.id} className="flex items-center gap-2 text-xs">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-500/60 shrink-0" />
                  <Link href={`/entities/${o.id}`} className="hover:underline text-foreground/80">
                    {o.name}
                  </Link>
                  <span className="text-[9px] font-mono text-muted-foreground ml-auto">{o.typeKey}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CollapsibleSection>

      {/* ── Section 5: Decision Queue ─────────────────────────────────────────── */}
      <CollapsibleSection
        title="Decision Queue"
        icon={<ClipboardList className="w-3.5 h-3.5" />}
        badge={totalQueueItems}
        badgeAlert={totalQueueItems > 0}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Pending actions */}
          <div>
            <SectionLabel icon={<Clock className="w-3.5 h-3.5" />} label={`Pending Review (${decisionQueue.pendingActions.length})`} />
            {decisionQueue.pendingActions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No actions awaiting review.</p>
            ) : (
              <div className="space-y-2">
                {decisionQueue.pendingActions.map((a) => (
                  <div key={a.id} className="p-3 border border-amber-500/20 rounded-lg bg-amber-900/5">
                    <p className="text-sm font-medium text-foreground">{a.actionTypeName}</p>
                    {a.targetObjectName && (
                      <p className="text-[11px] text-muted-foreground mt-0.5">Target: {a.targetObjectName}</p>
                    )}
                    {a.requestedBy && (
                      <p className="text-[10px] font-mono text-muted-foreground/60 mt-0.5 flex items-center gap-1">
                        <User className="w-2.5 h-2.5" /> {a.requestedBy}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
            {decisionQueue.approvedReadyCount > 0 && (
              <div className="mt-2 p-2 border border-blue-500/20 rounded-lg bg-blue-900/5">
                <p className="text-xs text-blue-400 font-mono">
                  {decisionQueue.approvedReadyCount} approved action{decisionQueue.approvedReadyCount > 1 ? "s" : ""} ready to execute.
                </p>
              </div>
            )}
          </div>

          {/* Unresolved incidents */}
          <div>
            <SectionLabel icon={<AlertTriangle className="w-3.5 h-3.5" />} label={`Unresolved Incidents (${decisionQueue.unresolvedIncidents.length})`} />
            {decisionQueue.unresolvedIncidents.length === 0 ? (
              <p className="text-xs text-muted-foreground">No open incidents.</p>
            ) : (
              <div className="space-y-2">
                {decisionQueue.unresolvedIncidents.map((i) => (
                  <div key={i.id} className="flex items-start gap-2 py-1.5 border-b border-border/40 last:border-0">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 mt-1.5 ${
                      i.priority === "critical" ? "bg-red-500" :
                      i.priority === "high" ? "bg-orange-500" : "bg-amber-500"
                    }`} />
                    <div className="flex-1 min-w-0">
                      <Link href={`/entities/${i.id}`} className="text-sm hover:underline text-foreground flex items-center gap-1">
                        {i.name.slice(0, 55)}
                        <ExternalLink className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                      </Link>
                      {i.priority && (
                        <span className="text-[9px] font-mono text-muted-foreground uppercase">{i.priority}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Risks without owner */}
          {decisionQueue.risksWithoutOwner.length > 0 && (
            <div>
              <SectionLabel icon={<User className="w-3.5 h-3.5" />} label={`Unowned Risks (${decisionQueue.risksWithoutOwner.length})`} />
              <div className="space-y-2">
                {decisionQueue.risksWithoutOwner.map((r) => (
                  <div key={r.id} className="flex items-center gap-2 py-1.5 border-b border-border/40 last:border-0">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <Link href={`/entities/${r.id}`} className="text-sm hover:underline text-foreground truncate flex items-center gap-1">
                        {r.name.slice(0, 50)}
                        <ExternalLink className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                      </Link>
                    </div>
                    <span className="text-xs font-mono text-muted-foreground shrink-0">risk: {r.riskScore}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Proposed decisions */}
          {decisionQueue.proposedDecisions.length > 0 && (
            <div>
              <SectionLabel icon={<Layers className="w-3.5 h-3.5" />} label={`Proposed Decisions (${decisionQueue.proposedDecisions.length})`} />
              <div className="space-y-2">
                {decisionQueue.proposedDecisions.map((d) => (
                  <div key={d.id} className="flex items-center gap-2 py-1.5 border-b border-border/40 last:border-0">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                    <Link href={`/entities/${d.id}`} className="text-sm hover:underline text-foreground flex-1 truncate flex items-center gap-1">
                      {d.name}
                      <ExternalLink className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" asChild>
            <Link href="/actions">
              <ClipboardList className="w-3 h-3" />
              Action Center
              <ExternalLink className="w-2.5 h-2.5" />
            </Link>
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" asChild>
            <Link href="/entities">
              <Database className="w-3 h-3" />
              Entity Registry
              <ExternalLink className="w-2.5 h-2.5" />
            </Link>
          </Button>
        </div>
      </CollapsibleSection>

      {/* ── Section 7: Drilldown nav ──────────────────────────────────────────── */}
      <Card>
        <CardHeader className="py-3 px-5 border-b border-border">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <BarChart3 className="w-3.5 h-3.5" />
            Drilldown
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { href: "/risk",     icon: <Shield className="w-4 h-4" />,       label: "Risk Review",      sub: `${attentionItems.length} findings` },
              { href: "/graph",    icon: <Network className="w-4 h-4" />,       label: "Ontology Graph",   sub: "Explore relationships" },
              { href: "/actions",  icon: <ClipboardList className="w-4 h-4" />, label: "Action Center",    sub: `${ops.pendingActionCount} pending` },
              { href: "/entities", icon: <Database className="w-4 h-4" />,      label: "Entity Registry",  sub: "All 46 objects" },
            ].map((item) => (
              <Link key={item.href} href={item.href}>
                <div className="flex flex-col gap-2 p-3.5 border border-border rounded-lg hover:border-muted hover:bg-white/3 transition-colors cursor-pointer h-full">
                  <div className="text-muted-foreground">{item.icon}</div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{item.label}</p>
                    <p className="text-[10px] font-mono text-muted-foreground mt-0.5">{item.sub}</p>
                  </div>
                  <ExternalLink className="w-3 h-3 text-muted-foreground/40 mt-auto self-end" />
                </div>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Footer */}
      <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground/40 pt-1 border-t border-border pb-4">
        <Info className="w-3 h-3 shrink-0" />
        <span>
          All data sourced directly from the operational ontology database. No AI inference. No cached results. Last generated:{" "}
          {new Date(data.generatedAt).toLocaleTimeString()}.
        </span>
      </div>
    </div>
  );
}
