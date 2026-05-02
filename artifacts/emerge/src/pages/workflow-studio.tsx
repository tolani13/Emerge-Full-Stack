import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  Workflow,
  Play,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  User,
  ChevronRight,
  Inbox,
  LayoutList,
  Layers,
  PlusCircle,
  ArrowUpRight,
  Network,
  Zap,
  Filter,
  Search,
  MoreHorizontal,
  ShieldCheck,
  Box,
  Activity,
  Flag,
  Target,
  Pencil,
  Save,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ── API helpers ────────────────────────────────────────────────────────────────

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// ── Severity styling ────────────────────────────────────────────────────────────

const SEV_STYLE: Record<string, string> = {
  critical: "bg-red-500/15 text-red-400 border-red-500/30",
  high:     "bg-orange-500/15 text-orange-400 border-orange-500/30",
  medium:   "bg-amber-500/15 text-amber-400 border-amber-500/30",
  low:      "bg-blue-500/15 text-blue-400 border-blue-500/30",
  informational: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
};

const STATUS_STYLE: Record<string, string> = {
  open:           "bg-amber-500/15 text-amber-400 border-amber-500/30",
  in_progress:    "bg-blue-500/15 text-blue-400 border-blue-500/30",
  waiting_review: "bg-violet-500/15 text-violet-400 border-violet-500/30",
  completed:      "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  dismissed:      "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
  active:         "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  paused:         "bg-amber-500/15 text-amber-400 border-amber-500/30",
  archived:       "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
};

const SOURCE_ICON: Record<string, typeof Workflow> = {
  ontology_objects: Box,
  risk_findings:    AlertTriangle,
  governance_flags: ShieldCheck,
  actions:          Activity,
  incidents:        Flag,
  decisions:        Target,
};

const SOURCE_LABELS: Record<string, string> = {
  ontology_objects: "Ontology Objects",
  risk_findings:    "Risk Findings",
  governance_flags: "Governance Flags",
  actions:          "Actions",
  incidents:        "Incidents",
  decisions:        "Decisions",
};

// ── Types ──────────────────────────────────────────────────────────────────────

interface WorkflowDef {
  id: number;
  name: string;
  description?: string;
  sourceType: string;
  filterConfigJson: Record<string, unknown>;
  status: string;
  owner?: string;
  isTemplate: boolean;
  lastRunAt?: string;
  lastRunCount: number;
  openTaskCount: number;
  createdAt: string;
}

interface WorkflowTask {
  id: number;
  workflowId: number;
  workflowName: string;
  sourceRecordType: string;
  sourceRecordId: number;
  title: string;
  explanation: string;
  severity: string;
  status: string;
  owner?: string;
  recommendedAction?: string;
  createdAt: string;
  completedAt?: string;
}

interface InboxSummary {
  open: number;
  inProgress: number;
  waitingReview: number;
  completed: number;
  bySeverity: Record<string, number>;
  bySourceType: { sourceRecordType: string; count: number }[];
}

// ── Task row ───────────────────────────────────────────────────────────────────

function TaskRow({ task, onAction }: { task: WorkflowTask; onAction: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const [showAssign, setShowAssign] = useState(false);
  const [ownerInput, setOwnerInput] = useState(task.owner ?? "");

  const patch = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiFetch(`/api/workflow-tasks/${task.id}`, { method: "PATCH", body: JSON.stringify(body) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["wf-tasks"] }); qc.invalidateQueries({ queryKey: ["wf-summary"] }); onAction(); },
    onError: () => toast({ title: "Error", variant: "destructive", description: "Could not update task." }),
  });

  const complete = useMutation({
    mutationFn: () => apiFetch(`/api/workflow-tasks/${task.id}/complete`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["wf-tasks"] }); qc.invalidateQueries({ queryKey: ["wf-summary"] }); toast({ title: "Task completed" }); onAction(); },
    onError: () => toast({ title: "Error", variant: "destructive", description: "Could not complete task." }),
  });

  const dismiss = useMutation({
    mutationFn: () => apiFetch(`/api/workflow-tasks/${task.id}/dismiss`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["wf-tasks"] }); qc.invalidateQueries({ queryKey: ["wf-summary"] }); toast({ title: "Task dismissed" }); onAction(); },
    onError: () => toast({ title: "Error", variant: "destructive", description: "Could not dismiss task." }),
  });

  const SrcIcon = SOURCE_ICON[task.sourceRecordType] ?? Workflow;

  const sourceLink = () => {
    if (task.sourceRecordType === "governance_flags") return nav("/governance");
    if (task.sourceRecordType === "risk_findings" || task.sourceRecordType === "ontology_objects") return nav(`/entities/${task.sourceRecordId}`);
    if (task.sourceRecordType === "actions") return nav("/actions");
    if (task.sourceRecordType === "incidents") return nav(`/entities/${task.sourceRecordId}`);
    if (task.sourceRecordType === "decisions") return nav(`/entities/${task.sourceRecordId}`);
  };

  return (
    <div className="border border-border rounded-md p-4 space-y-3 hover:border-primary/30 transition-colors bg-card/40">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 p-1.5 rounded bg-muted/50 shrink-0">
          <SrcIcon className="w-3.5 h-3.5 text-muted-foreground" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-foreground leading-tight">{task.title}</span>
            <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded border", SEV_STYLE[task.severity] ?? SEV_STYLE.medium)}>
              {task.severity.toUpperCase()}
            </span>
            <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded border", STATUS_STYLE[task.status] ?? STATUS_STYLE.open)}>
              {task.status.replace("_", " ")}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{task.explanation}</p>
          {task.recommendedAction && (
            <p className="text-xs text-primary/80 mt-1 font-mono">→ {task.recommendedAction}</p>
          )}
          <div className="flex items-center gap-4 mt-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <Workflow className="w-3 h-3" /> {task.workflowName}
            </span>
            <span className="flex items-center gap-1">
              <SrcIcon className="w-3 h-3" /> {SOURCE_LABELS[task.sourceRecordType] ?? task.sourceRecordType}
            </span>
            {task.owner && (
              <span className="flex items-center gap-1">
                <User className="w-3 h-3" /> {task.owner}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" /> {new Date(task.createdAt).toLocaleDateString()}
            </span>
          </div>
        </div>
      </div>

      {/* Action bar */}
      <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-border/50">
        <Button
          size="sm" variant="ghost"
          className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
          onClick={() => sourceLink()}
        >
          <ArrowUpRight className="w-3 h-3" /> Source
        </Button>
        <Button
          size="sm" variant="ghost"
          className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
          onClick={() => nav(`/graph`)}
        >
          <Network className="w-3 h-3" /> Graph
        </Button>
        <Button
          size="sm" variant="ghost"
          className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
          onClick={() => nav("/actions")}
        >
          <Zap className="w-3 h-3" /> Action
        </Button>
        {task.status === "open" && (
          <Button
            size="sm" variant="ghost"
            className="h-7 text-xs gap-1 text-blue-400 hover:text-blue-300"
            onClick={() => patch.mutate({ status: "in_progress" })}
            disabled={patch.isPending}
          >
            <Play className="w-3 h-3" /> In Progress
          </Button>
        )}
        {task.status === "in_progress" && (
          <Button
            size="sm" variant="ghost"
            className="h-7 text-xs gap-1 text-violet-400 hover:text-violet-300"
            onClick={() => patch.mutate({ status: "waiting_review" })}
            disabled={patch.isPending}
          >
            <Clock className="w-3 h-3" /> Needs Review
          </Button>
        )}
        <Button
          size="sm" variant="ghost"
          className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
          onClick={() => setShowAssign(!showAssign)}
        >
          <User className="w-3 h-3" /> Assign
        </Button>
        {task.status !== "completed" && task.status !== "dismissed" && (
          <>
            <Button
              size="sm" variant="ghost"
              className="h-7 text-xs gap-1 text-emerald-400 hover:text-emerald-300"
              onClick={() => complete.mutate()}
              disabled={complete.isPending}
            >
              <CheckCircle2 className="w-3 h-3" /> Complete
            </Button>
            <Button
              size="sm" variant="ghost"
              className="h-7 text-xs gap-1 text-muted-foreground hover:text-red-400"
              onClick={() => dismiss.mutate()}
              disabled={dismiss.isPending}
            >
              <XCircle className="w-3 h-3" /> Dismiss
            </Button>
          </>
        )}
      </div>

      {showAssign && (
        <div className="flex items-center gap-2 pt-2">
          <Input
            value={ownerInput}
            onChange={(e) => setOwnerInput(e.target.value)}
            placeholder="Owner name..."
            className="h-7 text-xs flex-1 max-w-[200px]"
          />
          <Button
            size="sm" variant="outline"
            className="h-7 text-xs"
            onClick={() => {
              patch.mutate({ owner: ownerInput });
              setShowAssign(false);
            }}
            disabled={!ownerInput.trim() || patch.isPending}
          >
            Assign
          </Button>
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setShowAssign(false)}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}

// ── Task Inbox tab ─────────────────────────────────────────────────────────────

function TaskInbox() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("open,in_progress,waiting_review");
  const [severityFilter, setSeverityFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");

  const params = new URLSearchParams({ status: statusFilter });
  if (severityFilter) params.set("severity", severityFilter);
  if (sourceFilter) params.set("sourceType", sourceFilter);
  if (search) params.set("search", search);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["wf-tasks", statusFilter, severityFilter, sourceFilter, search],
    queryFn: () => apiFetch(`/api/workflow-tasks?${params}`),
    refetchInterval: 15000,
  });

  const { data: summary } = useQuery<InboxSummary>({
    queryKey: ["wf-summary"],
    queryFn: () => apiFetch("/api/workflow-tasks/summary"),
    refetchInterval: 15000,
  });

  const tasks: WorkflowTask[] = data?.tasks ?? [];
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => { setRefreshKey((k) => k + 1); refetch(); }, [refetch]);

  return (
    <div className="space-y-5">
      {/* Summary strip */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Open", value: summary.open, color: "text-amber-400" },
            { label: "In Progress", value: summary.inProgress, color: "text-blue-400" },
            { label: "Needs Review", value: summary.waitingReview, color: "text-violet-400" },
            { label: "Completed", value: summary.completed, color: "text-emerald-400" },
          ].map((m) => (
            <div key={m.label} className="bg-card border border-border rounded-md px-4 py-3">
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{m.label}</p>
              <p className={cn("text-2xl font-bold mt-1", m.color)}>{m.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Severity breakdown */}
      {summary && (
        <div className="flex items-center gap-2 flex-wrap">
          {Object.entries(summary.bySeverity).filter(([, v]) => v > 0).map(([sev, count]) => (
            <button
              key={sev}
              onClick={() => setSeverityFilter(severityFilter === sev ? "" : sev)}
              className={cn(
                "text-[11px] font-mono px-2 py-1 rounded border transition-colors",
                SEV_STYLE[sev] ?? SEV_STYLE.medium,
                severityFilter === sev ? "ring-1 ring-current" : "opacity-70 hover:opacity-100"
              )}
            >
              {sev}: {count}
            </button>
          ))}
          {summary.bySourceType.map((s) => (
            <button
              key={s.sourceRecordType}
              onClick={() => setSourceFilter(sourceFilter === s.sourceRecordType ? "" : s.sourceRecordType)}
              className={cn(
                "text-[11px] font-mono px-2 py-1 rounded border border-border text-muted-foreground hover:text-foreground transition-colors",
                sourceFilter === s.sourceRecordType ? "ring-1 ring-primary text-primary border-primary/50" : ""
              )}
            >
              {SOURCE_LABELS[s.sourceRecordType] ?? s.sourceRecordType}: {s.count}
            </button>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-[320px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="pl-8 h-8 text-sm"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open,in_progress,waiting_review">Active tasks</SelectItem>
            <SelectItem value="open">Open only</SelectItem>
            <SelectItem value="in_progress">In progress</SelectItem>
            <SelectItem value="waiting_review">Needs review</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="dismissed">Dismissed</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={refresh}>
          <RefreshCw className="w-3 h-3" /> Refresh
        </Button>
      </div>

      {/* Task list */}
      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground text-sm">Loading tasks...</div>
      ) : tasks.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-md">
          <Inbox className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No tasks match the current filters.</p>
          <p className="text-xs text-muted-foreground/60 mt-1">Run a workflow to populate the task inbox.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {tasks.map((t) => <TaskRow key={`${t.id}-${refreshKey}`} task={t} onAction={refresh} />)}
        </div>
      )}
    </div>
  );
}

// ── Workflow row ───────────────────────────────────────────────────────────────

function WorkflowRow({ wf, onRun }: { wf: WorkflowDef; onRun: (id: number) => void }) {
  const [, nav] = useLocation();
  const SrcIcon = SOURCE_ICON[wf.sourceType] ?? Workflow;

  return (
    <div className="flex items-center gap-4 px-4 py-3 border border-border rounded-md hover:border-primary/30 transition-colors bg-card/40">
      <div className="p-2 rounded bg-muted/50 shrink-0">
        <SrcIcon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{wf.name}</span>
          {wf.isTemplate && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-primary/30 text-primary/70 bg-primary/5">
              template
            </span>
          )}
          <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded border", STATUS_STYLE[wf.status] ?? STATUS_STYLE.active)}>
            {wf.status}
          </span>
        </div>
        {wf.description && (
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{wf.description}</p>
        )}
        <div className="flex items-center gap-4 mt-1 text-[11px] text-muted-foreground">
          <span>{SOURCE_LABELS[wf.sourceType] ?? wf.sourceType}</span>
          {wf.lastRunAt && <span>Last run: {new Date(wf.lastRunAt).toLocaleDateString()}</span>}
          {wf.openTaskCount > 0 && (
            <span className="text-amber-400">{wf.openTaskCount} active tasks</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button
          size="sm" variant="outline"
          className="h-7 text-xs gap-1"
          onClick={() => onRun(wf.id)}
        >
          <Play className="w-3 h-3" /> Run
        </Button>
      </div>
    </div>
  );
}

// ── Active Workflows tab ───────────────────────────────────────────────────────

function ActiveWorkflows({ onSwitchToInbox }: { onSwitchToInbox: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data, isLoading, refetch } = useQuery<WorkflowDef[]>({
    queryKey: ["workflows"],
    queryFn: () => apiFetch("/api/workflows"),
    refetchInterval: 30000,
  });

  const run = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/workflows/${id}/run`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: (result, id) => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
      qc.invalidateQueries({ queryKey: ["wf-tasks"] });
      qc.invalidateQueries({ queryKey: ["wf-summary"] });
      toast({
        title: "Workflow run complete",
        description: `${result.created} task${result.created !== 1 ? "s" : ""} created, ${result.skipped} skipped.`,
      });
      if (result.created > 0) onSwitchToInbox();
    },
    onError: () => toast({ title: "Run failed", variant: "destructive" }),
  });

  const workflows = data ?? [];

  const runAll = async () => {
    const active = workflows.filter((w) => w.status === "active");
    for (const wf of active) {
      await run.mutateAsync(wf.id).catch(() => {});
    }
    refetch();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{workflows.length} workflow{workflows.length !== 1 ? "s" : ""} configured</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm" variant="outline" className="h-8 text-xs gap-1"
            onClick={() => refetch()}
          >
            <RefreshCw className="w-3 h-3" /> Refresh
          </Button>
          <Button
            size="sm" variant="default" className="h-8 text-xs gap-1 bg-primary text-primary-foreground"
            onClick={runAll}
            disabled={run.isPending}
          >
            <Play className="w-3 h-3" /> Run All Active
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-muted-foreground text-sm">Loading workflows...</div>
      ) : workflows.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-md">
          <Workflow className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No workflows yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {workflows.map((w) => (
            <WorkflowRow key={w.id} wf={w} onRun={(id) => run.mutate(id)} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Templates tab ──────────────────────────────────────────────────────────────

const TEMPLATE_DETAILS: Record<string, { icon: typeof Workflow; accent: string; use: string }> = {
  "Machine Downtime Triage":     { icon: AlertTriangle, accent: "border-red-500/30 bg-red-500/5",    use: "Ops teams responding to machine failures" },
  "Blocked Order Review":        { icon: Flag,          accent: "border-orange-500/30 bg-orange-500/5", use: "Order fulfilment teams clearing blocked orders" },
  "Supplier Dependency Cleanup": { icon: Box,           accent: "border-amber-500/30 bg-amber-500/5", use: "Supply chain analysts improving vendor data quality" },
  "Missing Material Link Cleanup":{ icon: ShieldCheck,  accent: "border-blue-500/30 bg-blue-500/5",  use: "Data stewards remediating incomplete part records" },
  "Risk Escalation Review":      { icon: Target,        accent: "border-red-500/30 bg-red-500/5",    use: "Risk officers triaging critical and high risks" },
  "Incident Resolution Review":  { icon: Activity,      accent: "border-violet-500/30 bg-violet-500/5", use: "Site managers closing open incidents" },
  "Decision Approval Queue":     { icon: CheckCircle2,  accent: "border-emerald-500/30 bg-emerald-500/5", use: "Approvers reviewing pending workflow actions" },
  "Governance Cleanup Queue":    { icon: ShieldCheck,   accent: "border-blue-500/30 bg-blue-500/5",  use: "Data stewards working through governance flags" },
};

function TemplatesTab({ onSwitchToWorkflows }: { onSwitchToWorkflows: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data } = useQuery<WorkflowDef[]>({
    queryKey: ["workflows"],
    queryFn: () => apiFetch("/api/workflows"),
  });

  const run = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/workflows/${id}/run`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
      qc.invalidateQueries({ queryKey: ["wf-tasks"] });
      qc.invalidateQueries({ queryKey: ["wf-summary"] });
      toast({ title: "Workflow run complete", description: `${result.created} tasks created, ${result.skipped} skipped.` });
      onSwitchToWorkflows();
    },
    onError: () => toast({ title: "Run failed", variant: "destructive" }),
  });

  const templates = (data ?? []).filter((w) => w.isTemplate);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Pre-configured workflow templates for the Apex Metal Works scenario. Each template is a live operational queue drawing from real ontology data.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {templates.map((t) => {
          const detail = TEMPLATE_DETAILS[t.name];
          const Icon = detail?.icon ?? Workflow;
          const SrcIcon = SOURCE_ICON[t.sourceType] ?? Workflow;
          return (
            <div key={t.id} className={cn("border rounded-md p-4 space-y-3 hover:border-opacity-60 transition-all", detail?.accent ?? "border-border bg-card/40")}>
              <div className="flex items-start gap-3">
                <div className="p-2 rounded bg-background/60 shrink-0">
                  <Icon className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold leading-tight">{t.name}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t.description}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <SrcIcon className="w-3 h-3" />
                <span>{SOURCE_LABELS[t.sourceType] ?? t.sourceType}</span>
                {t.openTaskCount > 0 && (
                  <span className="ml-auto text-amber-400 font-mono">{t.openTaskCount} active</span>
                )}
              </div>
              {detail?.use && (
                <p className="text-[11px] text-muted-foreground/70 italic">Use when: {detail.use}</p>
              )}
              <Button
                size="sm" variant="outline"
                className="w-full h-7 text-xs gap-1"
                onClick={() => run.mutate(t.id)}
                disabled={run.isPending}
              >
                <Play className="w-3 h-3" /> Run This Workflow
              </Button>
            </div>
          );
        })}
        {templates.length === 0 && (
          <div className="col-span-2 text-center py-12 text-muted-foreground text-sm">
            Loading templates...
          </div>
        )}
      </div>
    </div>
  );
}

// ── Builder tab ────────────────────────────────────────────────────────────────

const INITIAL_FORM = {
  name: "",
  description: "",
  sourceType: "governance_flags",
  filterConfigJson: '{\n  "status": ["open"]\n}',
  visibleFieldsJson: '["title","severity","status","owner"]',
  allowedActionsJson: '["assign_owner","mark_in_progress","complete","dismiss"]',
  escalationRulesJson: '{}',
  status: "active",
  owner: "",
};

function BuilderTab({ onSwitchToWorkflows }: { onSwitchToWorkflows: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState(INITIAL_FORM);

  const create = useMutation({
    mutationFn: () => {
      let filterConfigJson: Record<string, unknown> = {};
      let visibleFieldsJson: string[] = [];
      let allowedActionsJson: string[] = [];
      let escalationRulesJson: Record<string, unknown> = {};
      try { filterConfigJson = JSON.parse(form.filterConfigJson); } catch { throw new Error("Filter Config JSON is invalid."); }
      try { visibleFieldsJson = JSON.parse(form.visibleFieldsJson); } catch { throw new Error("Visible Fields JSON is invalid."); }
      try { allowedActionsJson = JSON.parse(form.allowedActionsJson); } catch { throw new Error("Allowed Actions JSON is invalid."); }
      try { escalationRulesJson = JSON.parse(form.escalationRulesJson); } catch { throw new Error("Escalation Rules JSON is invalid."); }
      return apiFetch("/api/workflows", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          description: form.description || undefined,
          sourceType: form.sourceType,
          filterConfigJson,
          visibleFieldsJson,
          allowedActionsJson,
          escalationRulesJson,
          status: form.status,
          owner: form.owner || undefined,
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
      toast({ title: "Workflow created", description: form.name });
      setForm(INITIAL_FORM);
      onSwitchToWorkflows();
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const filterExamples: Record<string, string> = {
    ontology_objects: '{\n  "typeKey": "machine",\n  "status": ["down", "blocked"]\n}',
    risk_findings:    '{\n  "severity": ["critical", "high"],\n  "status": ["active"]\n}',
    governance_flags: '{\n  "status": ["open"],\n  "category": ["incomplete"]\n}',
    actions:          '{\n  "status": ["pending_review"]\n}',
    incidents:        '{\n  "status": ["active"]\n}',
    decisions:        '{\n  "status": ["active"]\n}',
  };

  const updateForm = (key: keyof typeof form, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <div className="max-w-2xl space-y-6">
      <p className="text-sm text-muted-foreground">
        Define a new operational workflow. It will immediately appear in the Workflows list and can be run to populate the Task Inbox.
      </p>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Workflow Name *</Label>
            <Input
              value={form.name}
              onChange={(e) => updateForm("name", e.target.value)}
              placeholder="e.g. Critical Risk Daily Review"
              className="h-8 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Owner</Label>
            <Input
              value={form.owner}
              onChange={(e) => updateForm("owner", e.target.value)}
              placeholder="e.g. Plant Manager"
              className="h-8 text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Description</Label>
          <Textarea
            value={form.description}
            onChange={(e) => updateForm("description", e.target.value)}
            placeholder="What this workflow surfaces and why it matters..."
            className="text-sm resize-none h-20"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Source Type *</Label>
            <Select value={form.sourceType} onValueChange={(v) => {
              updateForm("sourceType", v);
              updateForm("filterConfigJson", filterExamples[v] ?? "{}");
            }}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SOURCE_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Status</Label>
            <Select value={form.status} onValueChange={(v) => updateForm("status", v)}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="paused">Paused</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Filter Config (JSON)</Label>
          <Textarea
            value={form.filterConfigJson}
            onChange={(e) => updateForm("filterConfigJson", e.target.value)}
            className="text-xs font-mono resize-none h-28"
            spellCheck={false}
          />
          <p className="text-[10px] text-muted-foreground">
            Supported keys for <strong>{SOURCE_LABELS[form.sourceType]}</strong>:{" "}
            {form.sourceType === "ontology_objects" && "typeKey, status[], priority[], riskScoreMin, confidenceScoreMax"}
            {form.sourceType === "risk_findings" && "severity[], status[]"}
            {form.sourceType === "governance_flags" && "status[], category[], severity[]"}
            {form.sourceType === "actions" && "status[]"}
            {(form.sourceType === "incidents" || form.sourceType === "decisions") && "status[]"}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Visible Fields (JSON array)</Label>
            <Textarea
              value={form.visibleFieldsJson}
              onChange={(e) => updateForm("visibleFieldsJson", e.target.value)}
              className="text-xs font-mono resize-none h-20"
              spellCheck={false}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Allowed Actions (JSON array)</Label>
            <Textarea
              value={form.allowedActionsJson}
              onChange={(e) => updateForm("allowedActionsJson", e.target.value)}
              className="text-xs font-mono resize-none h-20"
              spellCheck={false}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Escalation Rules (JSON)</Label>
          <Textarea
            value={form.escalationRulesJson}
            onChange={(e) => updateForm("escalationRulesJson", e.target.value)}
            className="text-xs font-mono resize-none h-20"
            spellCheck={false}
          />
          <p className="text-[10px] text-muted-foreground">
            Optional: <code>{"{ \"autoEscalateAfterDays\": 2, \"escalateTo\": \"Manager\" }"}</code>
          </p>
        </div>

        <Button
          onClick={() => create.mutate()}
          disabled={!form.name.trim() || create.isPending}
          className="gap-2 bg-primary text-primary-foreground"
        >
          <Save className="w-4 h-4" />
          {create.isPending ? "Creating..." : "Create Workflow"}
        </Button>
      </div>
    </div>
  );
}

// ── Page root ─────────────────────────────────────────────────────────────────

type Tab = "inbox" | "workflows" | "templates" | "builder";

const TABS: { id: Tab; label: string; icon: typeof Workflow }[] = [
  { id: "inbox",     label: "Task Inbox",  icon: Inbox },
  { id: "workflows", label: "Workflows",   icon: LayoutList },
  { id: "templates", label: "Templates",   icon: Layers },
  { id: "builder",   label: "Builder",     icon: PlusCircle },
];

export default function WorkflowStudio() {
  const [tab, setTab] = useState<Tab>("inbox");

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-6 pt-6 pb-4 border-b border-border shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-md bg-primary/10 border border-primary/20">
              <Workflow className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Workflow Studio</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Configurable operational work queues built from live ontology state.
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-0.5 mt-4">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-t-md border-b-2 transition-colors",
                  active
                    ? "border-primary text-primary bg-primary/5"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        {tab === "inbox"     && <TaskInbox />}
        {tab === "workflows" && <ActiveWorkflows onSwitchToInbox={() => setTab("inbox")} />}
        {tab === "templates" && <TemplatesTab onSwitchToWorkflows={() => setTab("workflows")} />}
        {tab === "builder"   && <BuilderTab onSwitchToWorkflows={() => setTab("workflows")} />}
      </div>
    </div>
  );
}
