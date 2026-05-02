import { Link } from "wouter";
import {
  useGetDashboardStats,
  getGetDashboardStatsQueryKey,
  useGetRiskSummary,
  getGetRiskSummaryQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader, StatusBadge, ObjectTypeBadge, RiskScore, LoadingState, MetricCard } from "@/components/shared";
import { AlertTriangle, CheckCircle2, TrendingDown, Zap, ExternalLink, FileText } from "lucide-react";

function deriveInsights(stats: ReturnType<typeof useGetDashboardStats>["data"], summary: ReturnType<typeof useGetRiskSummary>["data"]) {
  if (!stats) return [];

  const insights: { level: "critical" | "warning" | "ok"; text: string }[] = [];

  if (stats.downObjects > 0) {
    insights.push({
      level: "critical",
      text: `${stats.downObjects} system${stats.downObjects > 1 ? "s" : ""} offline. Production capacity is reduced. Maintenance action required immediately.`,
    });
  }

  if (stats.blockedObjects > 0) {
    insights.push({
      level: "critical",
      text: `${stats.blockedObjects} operation${stats.blockedObjects > 1 ? "s" : ""} blocked. Dependency chain unresolved — orders cannot progress until blockers are cleared.`,
    });
  }

  if (stats.criticalObjects > 0) {
    insights.push({
      level: "critical",
      text: `${stats.criticalObjects} object${stats.criticalObjects > 1 ? "s" : ""} in critical state. Risk exposure is elevated across these entities.`,
    });
  }

  if (stats.warningObjects > 0) {
    insights.push({
      level: "warning",
      text: `${stats.warningObjects} object${stats.warningObjects > 1 ? "s" : ""} in warning state. Monitor closely — these may escalate to critical within the next operational cycle.`,
    });
  }

  if (summary && summary.missingLinks && summary.missingLinks.length > 0) {
    insights.push({
      level: "warning",
      text: `${summary.missingLinks.length} dependency gap${summary.missingLinks.length > 1 ? "s" : ""} detected. Entities are missing expected relationship links — risk analysis may be incomplete.`,
    });
  }

  if (stats.pendingWorkflowActions && stats.pendingWorkflowActions > 0) {
    insights.push({
      level: "warning",
      text: `${stats.pendingWorkflowActions} workflow action${stats.pendingWorkflowActions > 1 ? "s" : ""} pending review. Awaiting approval before execution.`,
    });
  }

  if (insights.length === 0) {
    insights.push({ level: "ok", text: "No active alerts. All monitored systems are within normal operational parameters." });
  }

  return insights;
}

function deriveNarrative(stats: ReturnType<typeof useGetDashboardStats>["data"]) {
  if (!stats) return "";

  const parts: string[] = [];

  if (stats.downObjects > 0 || stats.blockedObjects > 0) {
    parts.push(
      `The operation is currently disrupted. ${stats.downObjects > 0 ? `${stats.downObjects} system${stats.downObjects > 1 ? "s are" : " is"} offline` : ""}${stats.downObjects > 0 && stats.blockedObjects > 0 ? " and " : ""}${stats.blockedObjects > 0 ? `${stats.blockedObjects} order${stats.blockedObjects > 1 ? "s are" : " is"} blocked` : ""}. Unblocking requires resolving the root dependency failures.`
    );
  } else if (stats.criticalObjects > 0 || stats.warningObjects > 0) {
    parts.push(`Operations are running with elevated risk. ${stats.criticalObjects} critical and ${stats.warningObjects} warning state entities require attention before they escalate.`);
  } else {
    parts.push("Operations are running within expected parameters across all monitored entities.");
  }

  parts.push(
    `The knowledge graph contains ${stats.totalObjects} objects across ${stats.objectsByType?.length ?? 0} entity types with ${stats.totalLinks} active relationships. The graph density provides ${stats.totalLinks > stats.totalObjects ? "strong" : "moderate"} cross-entity visibility.`
  );

  return parts.join(" ");
}

export default function ExecutiveBriefing() {
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats({
    query: { queryKey: getGetDashboardStatsQueryKey() },
  });

  const { data: summary, isLoading: summaryLoading } = useGetRiskSummary({
    query: { queryKey: getGetRiskSummaryQueryKey() },
  });

  const isLoading = statsLoading || summaryLoading;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SectionHeader title="Executive Briefing" subtitle="Synthesized operational status" />
        <LoadingState rows={5} />
      </div>
    );
  }

  const insights = deriveInsights(stats, summary);
  const narrative = deriveNarrative(stats);
  const hasCritical = insights.some(i => i.level === "critical");

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Executive Briefing"
        subtitle={`Operational status · ${new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}`}
      />

      {/* Narrative */}
      <Card className={hasCritical ? "border-red-500/30 bg-red-900/5" : "border-amber-500/20 bg-amber-900/5"}>
        <CardContent className="p-5">
          <div className="flex gap-3">
            <div className={`p-2 rounded-md shrink-0 h-fit ${hasCritical ? "bg-red-500/10 text-red-400" : "bg-amber-500/10 text-amber-400"}`}>
              {hasCritical ? <AlertTriangle className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            </div>
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">Situation Summary</p>
              <p className="text-sm text-foreground leading-relaxed">{narrative}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Objects"
          value={stats?.totalObjects ?? 0}
          icon={<Zap className="w-4 h-4" />}
          trend={`${stats?.objectsByType?.length ?? 0} entity types`}
        />
        <MetricCard
          label="Active Relationships"
          value={stats?.totalLinks ?? 0}
          icon={<Zap className="w-4 h-4" />}
          trend="Graph edges"
        />
        <MetricCard
          label="Critical / Warning"
          value={`${stats?.criticalObjects ?? 0} / ${stats?.warningObjects ?? 0}`}
          icon={<AlertTriangle className="w-4 h-4" />}
          alert={(stats?.criticalObjects ?? 0) > 0}
          warning={(stats?.warningObjects ?? 0) > 0 && (stats?.criticalObjects ?? 0) === 0}
        />
        <MetricCard
          label="Blocked / Down"
          value={`${stats?.blockedObjects ?? 0} / ${stats?.downObjects ?? 0}`}
          icon={<AlertTriangle className="w-4 h-4" />}
          alert={(stats?.blockedObjects ?? 0) > 0 || (stats?.downObjects ?? 0) > 0}
        />
      </div>

      {/* Alerts */}
      <Card>
        <CardHeader className="py-3 px-5 border-b border-border">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Operational Alerts</CardTitle>
        </CardHeader>
        <CardContent className="p-0 divide-y divide-border">
          {insights.map((insight, i) => (
            <div key={i} className="flex gap-3 px-5 py-3.5">
              <div className="shrink-0 pt-0.5">
                {insight.level === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : insight.level === "critical" ? (
                  <AlertTriangle className="w-4 h-4 text-red-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
              </div>
              <p className="text-sm text-foreground">{insight.text}</p>
              {insight.level !== "ok" && (
                <Badge variant="outline" className={`ml-auto shrink-0 font-mono text-[9px] uppercase ${insight.level === "critical" ? "text-red-400 border-red-500/30" : "text-amber-400 border-amber-500/30"}`}>
                  {insight.level}
                </Badge>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Top risks */}
      {stats?.topRisks && stats.topRisks.length > 0 && (
        <Card>
          <CardHeader className="py-3 px-5 border-b border-border">
            <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Top Risk Entities</CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border">
            {stats.topRisks.slice(0, 6).map((risk) => (
              <div key={risk.id} className="flex items-center gap-4 px-5 py-3 hover:bg-white/2 transition-colors">
                <div className="flex-1 min-w-0">
                  <Link href={`/entities/${risk.id}`} className="text-sm font-medium hover:underline text-foreground flex items-center gap-1.5">
                    {risk.name}
                    <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
                  </Link>
                  <div className="mt-0.5">
                    <ObjectTypeBadge typeKey={risk.typeKey} typeLabel={risk.typeLabel} color={risk.typeColor} />
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <StatusBadge status={risk.status} />
                  <div className="text-right">
                    <RiskScore score={risk.riskScore} />
                    <div className="text-[9px] font-mono text-muted-foreground">risk</div>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Status distribution */}
      {stats?.objectsByStatus && stats.objectsByStatus.length > 0 && (
        <Card>
          <CardHeader className="py-3 px-5 border-b border-border">
            <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Status Distribution</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {stats.objectsByStatus.map((s) => {
                const pct = Math.round((s.count / (stats.totalObjects || 1)) * 100);
                const isAlert = s.status === "critical" || s.status === "down";
                const isWarn = s.status === "warning" || s.status === "blocked" || s.status === "delayed";
                return (
                  <div key={s.status} className="text-center">
                    <div className={`text-2xl font-bold font-mono ${isAlert ? "text-red-400" : isWarn ? "text-amber-400" : "text-emerald-400"}`}>
                      {s.count}
                    </div>
                    <div className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground mt-0.5">{s.status}</div>
                    <div className="text-[9px] font-mono text-muted-foreground/50">{pct}%</div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center gap-4 text-xs font-mono text-muted-foreground/50 pt-2 border-t border-border">
        <FileText className="w-3 h-3" />
        <span>This briefing is generated deterministically from live database state. No AI inference. Last rendered: {new Date().toLocaleTimeString()}</span>
      </div>
    </div>
  );
}
