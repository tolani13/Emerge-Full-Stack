import { Link } from "wouter";
import {
  useGetDashboardStats,
  getGetDashboardStatsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  MetricCard,
  StatusBadge,
  ObjectTypeBadge,
  RiskScore,
  SectionHeader,
  LoadingState,
  EmptyState,
} from "@/components/shared";
import {
  Database,
  GitMerge,
  AlertTriangle,
  Activity,
  PowerOff,
  Lock,
  ChevronRight,
  TrendingUp,
  Unlink,
} from "lucide-react";

function whatThisMeans(stats: NonNullable<ReturnType<typeof useGetDashboardStats>["data"]>) {
  const lines: string[] = [];
  if (stats.downObjects > 0)
    lines.push(`${stats.downObjects} machine${stats.downObjects > 1 ? "s" : ""} offline — production capacity is reduced until repaired.`);
  if (stats.blockedObjects > 0)
    lines.push(`${stats.blockedObjects} order${stats.blockedObjects > 1 ? "s" : ""} blocked — dependency failures prevent execution.`);
  if (stats.criticalObjects > 0)
    lines.push(`${stats.criticalObjects} entity${stats.criticalObjects > 1 ? "ies" : ""} in critical state — risk exposure elevated.`);
  if (stats.warningObjects > 0)
    lines.push(`${stats.warningObjects} entity${stats.warningObjects > 1 ? "ies" : ""} in warning — monitor for escalation.`);
  if (stats.pendingWorkflowActions && stats.pendingWorkflowActions > 0)
    lines.push(`${stats.pendingWorkflowActions} workflow action${stats.pendingWorkflowActions > 1 ? "s" : ""} awaiting approval.`);
  if (lines.length === 0)
    lines.push("All monitored systems are within normal operational parameters.");
  return lines;
}

export default function Dashboard() {
  const { data: stats, isLoading } = useGetDashboardStats({
    query: { queryKey: getGetDashboardStatsQueryKey() },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SectionHeader title="Command Dashboard" subtitle="Loading operational state…" />
        <LoadingState rows={4} />
      </div>
    );
  }

  if (!stats) return null;

  const hasCritical = stats.criticalObjects > 0 || stats.downObjects > 0 || stats.blockedObjects > 0;
  const interpretations = whatThisMeans(stats);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Command Dashboard"
        subtitle="Real-time operational state · Apex Automotive Components"
      >
        <Button size="sm" variant="outline" asChild>
          <Link href="/pipeline">Seed Data</Link>
        </Button>
        <Button size="sm" asChild>
          <Link href="/briefing">Full Briefing →</Link>
        </Button>
      </SectionHeader>

      {/* Situation bar */}
      <div className={`flex items-start gap-3 px-4 py-3 rounded-md border text-sm ${hasCritical ? "border-red-500/30 bg-red-900/5" : "border-emerald-500/20 bg-emerald-900/5"}`}>
        <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${hasCritical ? "text-red-400" : "text-emerald-400"}`} />
        <div className="space-y-0.5">
          {interpretations.map((line, i) => (
            <p key={i} className="text-foreground/80">{line}</p>
          ))}
        </div>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Total Objects"
          value={stats.totalObjects}
          icon={<Database className="w-4 h-4" />}
          trend={`${stats.objectsByType?.length ?? 0} entity types`}
        />
        <MetricCard
          label="Relationships"
          value={stats.totalLinks}
          icon={<GitMerge className="w-4 h-4" />}
          trend="Graph edges"
        />
        <MetricCard
          label="Active Risks"
          value={stats.criticalObjects + stats.warningObjects}
          icon={<AlertTriangle className="w-4 h-4" />}
          alert={stats.criticalObjects > 0}
          warning={stats.warningObjects > 0 && stats.criticalObjects === 0}
          trend={`${stats.criticalObjects} critical · ${stats.warningObjects} warning`}
        />
        <MetricCard
          label="Recent Actions"
          value={stats.recentActionsCount}
          icon={<Activity className="w-4 h-4" />}
          trend="Last 24 h"
        />
      </div>

      {/* Secondary metrics */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Blocked Orders"
          value={stats.blockedObjects}
          icon={<Lock className="w-4 h-4" />}
          alert={stats.blockedObjects > 0}
          trend="Cannot execute"
        />
        <MetricCard
          label="Down Systems"
          value={stats.downObjects}
          icon={<PowerOff className="w-4 h-4" />}
          alert={stats.downObjects > 0}
          trend="Offline now"
        />
        <MetricCard
          label="Pending Actions"
          value={stats.pendingWorkflowActions ?? 0}
          icon={<Activity className="w-4 h-4" />}
          warning={(stats.pendingWorkflowActions ?? 0) > 0}
          trend="Awaiting approval"
        />
        <MetricCard
          label="Graph Density"
          value={stats.totalObjects > 0 ? (stats.totalLinks / stats.totalObjects).toFixed(1) : "0"}
          icon={<TrendingUp className="w-4 h-4" />}
          trend="Links per object"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Risks */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="py-3 px-5 border-b border-border flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
                Top Risk Entities
              </CardTitle>
              <Link href="/risks" className="text-xs text-primary hover:underline flex items-center gap-1">
                View all <ChevronRight className="w-3 h-3" />
              </Link>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border">
              {stats.topRisks.length === 0 ? (
                <EmptyState title="No risks" description="Seed data to see risk analysis." />
              ) : (
                stats.topRisks.slice(0, 7).map((risk) => (
                  <div key={risk.id} className="flex items-center gap-3 px-5 py-2.5 hover:bg-white/2 transition-colors">
                    <div className="flex-1 min-w-0">
                      <Link href={`/entities/${risk.id}`} className="text-sm font-medium hover:underline text-foreground truncate block">
                        {risk.name}
                      </Link>
                      <div className="flex items-center gap-2 mt-0.5">
                        <ObjectTypeBadge typeKey={risk.typeKey} typeLabel={risk.typeLabel} color={risk.typeColor} />
                        {risk.owner && <span className="text-[10px] text-muted-foreground/60 font-mono">{risk.owner}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={risk.status} />
                      <RiskScore score={risk.riskScore} />
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Side panels */}
        <div className="space-y-4">
          {/* Objects by Type */}
          <Card>
            <CardHeader className="py-3 px-5 border-b border-border">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Objects by Type</CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border">
              {stats.objectsByType.slice(0, 10).map((t) => (
                <div key={t.typeKey} className="flex items-center justify-between px-5 py-2 hover:bg-white/2 transition-colors">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color ?? "#64748b" }} />
                    <span className="text-xs text-muted-foreground">{t.label}</span>
                  </div>
                  <span className="text-xs font-mono text-foreground">{t.count}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Status distribution */}
          <Card>
            <CardHeader className="py-3 px-5 border-b border-border">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Status Distribution</CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="space-y-2">
                {stats.objectsByStatus?.map((s) => {
                  const pct = Math.round((s.count / (stats.totalObjects || 1)) * 100);
                  const isAlert = s.status === "critical" || s.status === "down";
                  const isWarn = s.status === "warning" || s.status === "blocked" || s.status === "delayed";
                  const barColor = isAlert ? "bg-red-500" : isWarn ? "bg-amber-500" : "bg-emerald-500";
                  return (
                    <div key={s.status}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{s.status}</span>
                        <span className="text-[10px] font-mono text-foreground">{s.count}</span>
                      </div>
                      <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                        <div className={`h-full ${barColor} rounded-full`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
