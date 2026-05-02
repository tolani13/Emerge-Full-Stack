import { useState, useCallback } from "react";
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
import { useToast } from "@/hooks/use-toast";
import { useDebounce } from "@/hooks/use-debounce";
import {
  StatusBadge, PriorityBadge, RiskScore, EmptyState, LoadingState,
} from "@/components/shared";
import { cn } from "@/lib/utils";
import {
  ShieldCheck, AlertTriangle, AlertCircle, Info, CheckCircle2,
  Search, X, RefreshCw, ScanLine, ExternalLink, Network, ClipboardList,
  UserPlus, CheckSquare, Clock, EyeOff, Trash2, Plus, FileText,
  ChevronRight, TrendingDown, PackageX, Copy, Unlink, Layers,
  BarChart3, GitBranch, Zap, XCircle, ShieldAlert, Archive,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface GovernanceFlag {
  id: number;
  severity: string;
  category: string;
  title: string;
  explanation: string;
  suggestedRemediation: string;
  status: string;
  owner: string | null;
  affectedObjectId: number | null;
  affectedLinkId: number | null;
  affectedObjectName: string | null;
  affectedTypeKey: string | null;
  fingerprintKey: string;
  detectionRule: string;
  metaJson: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

interface FlagDetail extends GovernanceFlag {
  affectedObject: Record<string, unknown> | null;
  affectedLink: Record<string, unknown> | null;
  recentAuditEvents: { id: number; eventType: string; summary: string; actor: string; createdAt: string }[];
  proposalItemCount: number;
}

interface GovernanceSummary {
  totalOpen: number;
  totalAll: number;
  bySeverity: { critical: number; high: number; medium: number; low: number; informational: number };
  byCategory: { category: string; count: number }[];
  byObjectType: { typeKey: string; count: number }[];
  byStatus: { status: string; count: number }[];
  agingCount: number;
  criticalItems: { id: number; title: string; affectedObjectName: string | null; detectionRule: string }[];
  lastScanAt: string | null;
}

interface Proposal {
  id: number;
  name: string;
  description: string | null;
  proposedBy: string;
  reviewer: string | null;
  status: string;
  riskLevel: string;
  proposedChanges: string | null;
  flagCount: number;
  createdAt: string;
  reviewedAt: string | null;
  completedAt: string | null;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const SEVERITY_ORDER = ["critical", "high", "medium", "low", "informational"];

const SEVERITY_COLORS: Record<string, string> = {
  critical: "text-red-400 bg-red-500/10 border-red-500/30",
  high: "text-orange-400 bg-orange-500/10 border-orange-500/30",
  medium: "text-yellow-400 bg-yellow-500/10 border-yellow-500/30",
  low: "text-blue-400 bg-blue-500/10 border-blue-500/30",
  informational: "text-muted-foreground bg-muted/20 border-border/40",
};

const SEVERITY_ICONS: Record<string, React.ReactNode> = {
  critical: <AlertCircle className="w-3.5 h-3.5" />,
  high: <AlertTriangle className="w-3.5 h-3.5" />,
  medium: <ShieldAlert className="w-3.5 h-3.5" />,
  low: <Info className="w-3.5 h-3.5" />,
  informational: <Info className="w-3.5 h-3.5" />,
};

const CATEGORY_LABELS: Record<string, string> = {
  duplicate: "Duplicate",
  incomplete: "Incomplete",
  stale: "Stale",
  low_confidence: "Low Confidence",
  topology: "Topology",
  governance: "Governance",
  data_quality: "Data Quality",
};

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  duplicate: <Copy className="w-3.5 h-3.5" />,
  incomplete: <PackageX className="w-3.5 h-3.5" />,
  stale: <Clock className="w-3.5 h-3.5" />,
  low_confidence: <TrendingDown className="w-3.5 h-3.5" />,
  topology: <GitBranch className="w-3.5 h-3.5" />,
  governance: <ShieldCheck className="w-3.5 h-3.5" />,
  data_quality: <BarChart3 className="w-3.5 h-3.5" />,
};

const STATUS_COLORS: Record<string, string> = {
  open: "text-red-400 bg-red-500/10 border-red-500/20",
  reviewed: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  snoozed: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20",
  resolved: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  dismissed: "text-muted-foreground bg-muted/20 border-border/40",
};

const PROPOSAL_STATUS_COLORS: Record<string, string> = {
  draft: "text-muted-foreground bg-muted/20 border-border/40",
  pending_review: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20",
  approved: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  rejected: "text-red-400 bg-red-500/10 border-red-500/20",
  completed: "text-blue-400 bg-blue-500/10 border-blue-500/20",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function SeverityBadge({ severity }: { severity: string }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold font-mono uppercase tracking-wide",
      SEVERITY_COLORS[severity] ?? "text-muted-foreground bg-muted/20 border-border/40"
    )}>
      {SEVERITY_ICONS[severity]}
      {severity}
    </span>
  );
}

function StatusChip({ status }: { status: string }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono capitalize",
      STATUS_COLORS[status] ?? "text-muted-foreground bg-muted/20 border-border/40"
    )}>
      {status.replace("_", " ")}
    </span>
  );
}

function CategoryChip({ category }: { category: string }) {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted/20 border border-border/40 text-[10px] font-mono text-muted-foreground">
      {CATEGORY_ICONS[category]}
      {CATEGORY_LABELS[category] ?? category}
    </span>
  );
}

function MetricCard({ label, value, color, sub }: { label: string; value: number | string; color?: string; sub?: string }) {
  return (
    <Card className="border-border/40">
      <CardContent className="p-4">
        <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-1">{label}</p>
        <p className={cn("text-2xl font-bold font-mono tracking-tight", color ?? "text-foreground")}>{value}</p>
        {sub && <p className="text-[10px] text-muted-foreground mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  );
}

// ── Flag Detail Drawer ─────────────────────────────────────────────────────────

function FlagDetailContent({
  flag,
  onNavigate,
  onAction,
}: {
  flag: FlagDetail;
  onNavigate: (path: string) => void;
  onAction: (action: string, flagId: number, extra?: Record<string, unknown>) => void;
}) {
  const [assignOwner, setAssignOwner] = useState("");
  const [snoozeOpen, setSnoozeOpen] = useState(false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={flag.severity} />
        <CategoryChip category={flag.category} />
        <StatusChip status={flag.status} />
      </div>

      <div className="space-y-1">
        <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">What Was Detected</p>
        <p className="text-sm text-muted-foreground leading-relaxed">{flag.explanation}</p>
      </div>

      <div className="space-y-1 p-3 rounded bg-primary/5 border border-primary/20">
        <p className="text-[10px] font-mono uppercase tracking-wider text-primary/60">Suggested Remediation</p>
        <p className="text-sm text-foreground leading-relaxed">{flag.suggestedRemediation}</p>
      </div>

      {flag.affectedObjectName && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-0.5">Affected Object</p>
            <p className="text-sm font-medium text-foreground">{flag.affectedObjectName}</p>
          </div>
          {flag.affectedTypeKey && (
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-0.5">Object Type</p>
              <p className="text-sm font-mono text-muted-foreground">{flag.affectedTypeKey}</p>
            </div>
          )}
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-0.5">Detection Rule</p>
            <p className="text-xs font-mono text-muted-foreground/80">{flag.detectionRule}</p>
          </div>
          <div>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-0.5">Owner</p>
            <p className="text-sm text-muted-foreground">{flag.owner ?? <span className="text-muted-foreground/40">Unassigned</span>}</p>
          </div>
        </div>
      )}

      {flag.recentAuditEvents.length > 0 && (
        <div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 mb-2">Related Audit Events</p>
          <div className="space-y-1.5">
            {flag.recentAuditEvents.map((a) => (
              <div key={a.id} className="text-xs text-muted-foreground leading-snug">
                <Badge variant="outline" className="text-[8px] font-mono px-1 py-0 border-border/50 mr-1.5">{a.eventType}</Badge>
                {a.summary}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assign Owner */}
      {flag.status !== "resolved" && flag.status !== "dismissed" && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Assign Owner</p>
          <div className="flex gap-2">
            <Input
              placeholder="Owner name..."
              value={assignOwner}
              onChange={(e) => setAssignOwner(e.target.value)}
              className="h-7 text-xs font-mono"
              onKeyDown={(e) => {
                if (e.key === "Enter" && assignOwner.trim()) {
                  onAction("assign-owner", flag.id, { owner: assignOwner.trim() });
                  setAssignOwner("");
                }
              }}
            />
            <Button size="sm" variant="outline" className="h-7 text-xs shrink-0"
              onClick={() => { onAction("assign-owner", flag.id, { owner: assignOwner.trim() }); setAssignOwner(""); }}
              disabled={!assignOwner.trim()}>
              <UserPlus className="w-3 h-3" />
            </Button>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="space-y-2 pt-1">
        {flag.affectedObjectId && (
          <>
            <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs" onClick={() => onNavigate(`/entities/${flag.affectedObjectId}`)}>
              <ExternalLink className="w-3.5 h-3.5" /> Open Entity
            </Button>
            <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs" onClick={() => onNavigate("/graph")}>
              <Network className="w-3.5 h-3.5" /> View in Graph
            </Button>
          </>
        )}
        {flag.status !== "reviewed" && flag.status !== "resolved" && flag.status !== "dismissed" && (
          <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs"
            onClick={() => onAction("review", flag.id)}>
            <CheckSquare className="w-3.5 h-3.5" /> Mark Reviewed
          </Button>
        )}
        {flag.status !== "resolved" && flag.status !== "dismissed" && (
          <>
            <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs"
              onClick={() => onAction("snooze", flag.id, { days: 7 })}>
              <Clock className="w-3.5 h-3.5" /> Snooze 7 Days
            </Button>
            <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/10"
              onClick={() => onAction("resolve", flag.id)}>
              <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
            </Button>
            <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs text-muted-foreground"
              onClick={() => onAction("dismiss", flag.id)}>
              <XCircle className="w-3.5 h-3.5" /> Dismiss
            </Button>
          </>
        )}
        <Button size="sm" variant="outline" className="w-full justify-start gap-2 text-xs" onClick={() => onNavigate("/audit")}>
          <ClipboardList className="w-3.5 h-3.5" /> View Audit Trail
        </Button>
      </div>
    </div>
  );
}

// ── Create Proposal Dialog ────────────────────────────────────────────────────

function CreateProposalDialog({
  open,
  onOpenChange,
  selectedFlagIds,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  selectedFlagIds: number[];
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [proposedChanges, setProposedChanges] = useState("");
  const [riskLevel, setRiskLevel] = useState("low");

  const mutation = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${BASE}/api/governance/proposals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || undefined,
          proposedChanges: proposedChanges || undefined,
          riskLevel,
          flagIds: selectedFlagIds,
        }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error((err as any).error ?? "Failed to create proposal");
      }
      return r.json();
    },
    onSuccess: (data) => {
      toast({ title: "Cleanup proposal created", description: `"${name}" created with ${selectedFlagIds.length} flags.` });
      setName(""); setDescription(""); setProposedChanges(""); setRiskLevel("low");
      onOpenChange(false);
      onCreated();
    },
    onError: (err) => toast({ title: "Failed", description: (err as Error).message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-background border-border max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-mono tracking-tight flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            Create Cleanup Proposal
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Bundle {selectedFlagIds.length} selected governance flag{selectedFlagIds.length !== 1 ? "s" : ""} into a tracked cleanup proposal.</p>
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Proposal Name *</label>
            <Input placeholder="e.g. Missing Owner Cleanup — Q1 2026" value={name} onChange={(e) => setName(e.target.value)} className="text-sm font-mono" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Description</label>
            <Input placeholder="Optional description..." value={description} onChange={(e) => setDescription(e.target.value)} className="text-sm" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Proposed Changes</label>
            <Input placeholder="What changes will be made?" value={proposedChanges} onChange={(e) => setProposedChanges(e.target.value)} className="text-sm" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Risk Level</label>
            <Select value={riskLevel} onValueChange={setRiskLevel}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button size="sm" disabled={!name.trim() || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? "Creating..." : "Create Proposal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function GovernanceCenter() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 350);
  const [severity, setSeverity] = useState("all");
  const [category, setCategory] = useState("all");
  const [statusFilter, setStatusFilter] = useState("open,reviewed,snoozed");
  const [typeFilter, setTypeFilter] = useState("all");
  const [tab, setTab] = useState<"flags" | "proposals">("flags");
  const [selectedFlagIds, setSelectedFlagIds] = useState<Set<number>>(new Set());
  const [detailFlagId, setDetailFlagId] = useState<number | null>(null);
  const [createProposalOpen, setCreateProposalOpen] = useState(false);
  const [page, setPage] = useState(0);

  const PAGE_SIZE = 50;

  function buildFlagParams() {
    const p = new URLSearchParams();
    if (severity !== "all") p.set("severity", severity);
    if (category !== "all") p.set("category", category);
    if (statusFilter) p.set("status", statusFilter);
    if (typeFilter !== "all") p.set("typeKey", typeFilter);
    if (debouncedSearch) p.set("search", debouncedSearch);
    p.set("limit", String(PAGE_SIZE));
    p.set("offset", String(page * PAGE_SIZE));
    return p.toString();
  }

  const { data: summary, isLoading: summaryLoading, refetch: refetchSummary } = useQuery<GovernanceSummary>({
    queryKey: ["governance-summary"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/governance/summary`);
      if (!r.ok) throw new Error("Failed to load summary");
      return r.json();
    },
    staleTime: 20_000,
  });

  const flagParams = buildFlagParams();
  const { data: flagsResult, isLoading: flagsLoading, refetch: refetchFlags } = useQuery<{ flags: GovernanceFlag[]; total: number }>({
    queryKey: ["governance-flags", flagParams],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/governance/flags?${flagParams}`);
      if (!r.ok) throw new Error("Failed to load flags");
      return r.json();
    },
    staleTime: 15_000,
  });

  const { data: detailFlag, isLoading: detailLoading } = useQuery<FlagDetail>({
    queryKey: ["governance-flag-detail", detailFlagId],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/governance/flags/${detailFlagId}`);
      if (!r.ok) throw new Error("Not found");
      return r.json();
    },
    enabled: detailFlagId !== null,
    staleTime: 20_000,
  });

  const { data: proposals, isLoading: proposalsLoading, refetch: refetchProposals } = useQuery<Proposal[]>({
    queryKey: ["governance-proposals"],
    queryFn: async () => {
      const r = await fetch(`${BASE}/api/governance/proposals`);
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
    staleTime: 20_000,
  });

  const scanMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${BASE}/api/governance/scan`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ actor: "user" }) });
      if (!r.ok) throw new Error("Scan failed");
      return r.json();
    },
    onSuccess: (data) => {
      toast({ title: "Governance scan complete", description: `${data.created} new flags created. ${data.skipped} existing issues skipped. ${data.total} total open.` });
      qc.invalidateQueries({ queryKey: ["governance-summary"] });
      qc.invalidateQueries({ queryKey: ["governance-flags"] });
    },
    onError: (err) => toast({ title: "Scan failed", description: (err as Error).message, variant: "destructive" }),
  });

  const flagActionMutation = useMutation({
    mutationFn: async ({ action, flagId, extra }: { action: string; flagId: number; extra?: Record<string, unknown> }) => {
      const r = await fetch(`${BASE}/api/governance/flags/${flagId}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actor: "user", ...extra }),
      });
      if (!r.ok) throw new Error("Action failed");
      return r.json();
    },
    onSuccess: (_, vars) => {
      const labels: Record<string, string> = {
        review: "Flag marked reviewed",
        snooze: "Flag snoozed",
        dismiss: "Flag dismissed",
        resolve: "Flag resolved",
        "assign-owner": "Owner assigned",
      };
      toast({ title: labels[vars.action] ?? "Done", description: `Flag #${vars.flagId} updated.` });
      qc.invalidateQueries({ queryKey: ["governance-flags"] });
      qc.invalidateQueries({ queryKey: ["governance-summary"] });
      qc.invalidateQueries({ queryKey: ["governance-flag-detail", vars.flagId] });
    },
    onError: (err) => toast({ title: "Failed", description: (err as Error).message, variant: "destructive" }),
  });

  const proposalStatusMutation = useMutation({
    mutationFn: async ({ proposalId, status }: { proposalId: number; status: string }) => {
      const r = await fetch(`${BASE}/api/governance/proposals/${proposalId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, actor: "user" }),
      });
      if (!r.ok) throw new Error("Update failed");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "Proposal updated" });
      qc.invalidateQueries({ queryKey: ["governance-proposals"] });
    },
    onError: (err) => toast({ title: "Failed", description: (err as Error).message, variant: "destructive" }),
  });

  const flags = flagsResult?.flags ?? [];
  const total = flagsResult?.total ?? 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  const handleNavigate = useCallback((path: string) => {
    setDetailFlagId(null);
    navigate(path);
  }, [navigate]);

  const handleFlagAction = useCallback((action: string, flagId: number, extra?: Record<string, unknown>) => {
    flagActionMutation.mutate({ action, flagId, extra });
  }, [flagActionMutation]);

  const toggleSelect = useCallback((id: number) => {
    setSelectedFlagIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    if (selectedFlagIds.size === flags.length) setSelectedFlagIds(new Set());
    else setSelectedFlagIds(new Set(flags.map((f) => f.id)));
  }, [selectedFlagIds, flags]);

  const categoriesForFilter = summary?.byCategory ?? [];
  const typesForFilter = summary?.byObjectType ?? [];

  return (
    <div className="space-y-5 pb-24">

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" />
            Governance Center
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Scan, detect, and remediate ontology quality issues to keep the knowledge graph reliable.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button size="sm" variant="outline" className="h-8 text-xs gap-1.5" onClick={() => {
            qc.invalidateQueries({ queryKey: ["governance-summary"] });
            qc.invalidateQueries({ queryKey: ["governance-flags"] });
            qc.invalidateQueries({ queryKey: ["governance-proposals"] });
          }}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90"
            onClick={() => scanMutation.mutate()}
            disabled={scanMutation.isPending}
          >
            <ScanLine className={cn("w-3.5 h-3.5", scanMutation.isPending && "animate-pulse")} />
            {scanMutation.isPending ? "Scanning..." : "Run Governance Scan"}
          </Button>
        </div>
      </div>

      {/* Summary metrics */}
      {summaryLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-20" />)}
        </div>
      ) : summary ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <MetricCard label="Open Flags" value={summary.totalOpen} color={summary.totalOpen > 0 ? "text-orange-400" : "text-emerald-400"} sub={`${summary.agingCount} aging >7d`} />
          <MetricCard label="Critical" value={summary.bySeverity.critical} color={summary.bySeverity.critical > 0 ? "text-red-400" : "text-muted-foreground"} />
          <MetricCard label="High" value={summary.bySeverity.high} color={summary.bySeverity.high > 0 ? "text-orange-400" : "text-muted-foreground"} />
          <MetricCard label="Medium" value={summary.bySeverity.medium} color={summary.bySeverity.medium > 0 ? "text-yellow-400" : "text-muted-foreground"} />
          <MetricCard label="Low" value={summary.bySeverity.low} />
          <MetricCard label="Total Scanned" value={summary.totalAll} sub={summary.lastScanAt ? `Last: ${new Date(summary.lastScanAt).toLocaleDateString()}` : "Never scanned"} />
        </div>
      ) : null}

      {/* Critical items strip */}
      {summary && summary.criticalItems.length > 0 && (
        <Card className="border-red-500/20 bg-red-500/5">
          <CardContent className="p-4">
            <p className="text-[10px] font-mono uppercase tracking-wider text-red-400/80 mb-2 flex items-center gap-1.5">
              <AlertCircle className="w-3 h-3" /> Critical cleanup items
            </p>
            <div className="flex flex-wrap gap-2">
              {summary.criticalItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setDetailFlagId(item.id)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-red-500/10 border border-red-500/20 text-xs text-red-300 hover:bg-red-500/20 transition-colors font-mono"
                >
                  {item.affectedObjectName ?? "Unknown"} <ChevronRight className="w-3 h-3" />
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-border pb-0">
        {(["flags", "proposals"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors capitalize",
              tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t === "flags" ? `Flags (${summary?.totalOpen ?? 0})` : `Proposals (${proposals?.length ?? 0})`}
          </button>
        ))}
      </div>

      {tab === "flags" && (
        <>
          {/* Filter row */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
              <Input
                placeholder="Search flags..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                className="pl-8 h-8 text-xs font-mono bg-card/50"
              />
              {search && <button className="absolute right-2 top-1/2 -translate-y-1/2" onClick={() => setSearch("")}><X className="w-3.5 h-3.5 text-muted-foreground" /></button>}
            </div>

            <Select value={severity} onValueChange={(v) => { setSeverity(v); setPage(0); }}>
              <SelectTrigger className="h-8 text-xs w-32"><SelectValue placeholder="Severity" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Severities</SelectItem>
                {SEVERITY_ORDER.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
              </SelectContent>
            </Select>

            <Select value={category} onValueChange={(v) => { setCategory(v); setPage(0); }}>
              <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categoriesForFilter.map((c) => (
                  <SelectItem key={c.category} value={c.category}>{CATEGORY_LABELS[c.category] ?? c.category} ({c.count})</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(0); }}>
              <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="open,reviewed,snoozed">Open / Active</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="reviewed">Reviewed</SelectItem>
                <SelectItem value="snoozed">Snoozed</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="dismissed">Dismissed</SelectItem>
                <SelectItem value="open,reviewed,snoozed,resolved,dismissed">All</SelectItem>
              </SelectContent>
            </Select>

            {typesForFilter.length > 0 && (
              <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setPage(0); }}>
                <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="Object Type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  {typesForFilter.map((t) => (
                    <SelectItem key={t.typeKey} value={t.typeKey}>{t.typeKey} ({t.count})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Distribution bar */}
          {summary && summary.byCategory.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {summary.byCategory.map((c) => (
                <button
                  key={c.category}
                  onClick={() => setCategory(category === c.category ? "all" : c.category)}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1 rounded border text-[10px] font-mono transition-colors",
                    category === c.category
                      ? "bg-primary/15 border-primary/30 text-primary"
                      : "bg-muted/20 border-border/40 text-muted-foreground hover:text-foreground hover:bg-muted/40"
                  )}
                >
                  {CATEGORY_ICONS[c.category]}
                  {CATEGORY_LABELS[c.category] ?? c.category}: {c.count}
                </button>
              ))}
            </div>
          )}

          {/* Flags table */}
          {flagsLoading ? (
            <LoadingState rows={8} />
          ) : flags.length === 0 ? (
            <EmptyState
              title={statusFilter.includes("open") ? "No open governance flags" : "No flags found"}
              description={statusFilter.includes("open")
                ? "Run a governance scan to detect ontology quality issues."
                : "Try adjusting your filters."}
              icon={<ShieldCheck className="w-8 h-8 text-emerald-400" />}
            />
          ) : (
            <Card className="border-border/40 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border/60 bg-muted/20">
                      <th className="pl-4 pr-2 py-2.5 w-8">
                        <Checkbox
                          checked={selectedFlagIds.size === flags.length && flags.length > 0}
                          onCheckedChange={toggleSelectAll}
                          className="border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                        />
                      </th>
                      <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">Title</th>
                      <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-28">Severity</th>
                      <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-32">Category</th>
                      <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-28">Status</th>
                      <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-32">Affected Object</th>
                      <th className="text-left pr-3 py-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60 w-28">Owner</th>
                      <th className="pr-4 py-2.5 w-24" />
                    </tr>
                  </thead>
                  <tbody>
                    {flags.map((flag) => (
                      <tr
                        key={flag.id}
                        className={cn(
                          "border-b border-border/40 hover:bg-white/[0.02] transition-colors group",
                          selectedFlagIds.has(flag.id) && "bg-primary/5 border-primary/20"
                        )}
                      >
                        <td className="pl-4 pr-2 py-2.5 w-8">
                          <Checkbox
                            checked={selectedFlagIds.has(flag.id)}
                            onCheckedChange={() => toggleSelect(flag.id)}
                            className="border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                          />
                        </td>
                        <td className="pr-3 py-2.5 min-w-0">
                          <button
                            onClick={() => setDetailFlagId(flag.id)}
                            className="text-left text-sm font-medium text-foreground hover:text-primary transition-colors truncate max-w-[320px] block"
                          >
                            {flag.title}
                          </button>
                        </td>
                        <td className="pr-3 py-2.5 w-28">
                          <SeverityBadge severity={flag.severity} />
                        </td>
                        <td className="pr-3 py-2.5 w-32">
                          <CategoryChip category={flag.category} />
                        </td>
                        <td className="pr-3 py-2.5 w-28">
                          <StatusChip status={flag.status} />
                        </td>
                        <td className="pr-3 py-2.5 w-32 text-xs text-muted-foreground truncate max-w-[130px]">
                          {flag.affectedObjectName ?? <span className="text-muted-foreground/30">—</span>}
                        </td>
                        <td className="pr-3 py-2.5 w-28 text-xs text-muted-foreground truncate">
                          {flag.owner ?? <span className="text-muted-foreground/30">Unassigned</span>}
                        </td>
                        <td className="pr-4 py-2.5 w-24">
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button onClick={() => setDetailFlagId(flag.id)} title="Detail" className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary">
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                            {flag.status !== "resolved" && flag.status !== "dismissed" && (
                              <>
                                <button onClick={() => handleFlagAction("review", flag.id)} title="Mark Reviewed" className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-blue-400">
                                  <CheckSquare className="w-3.5 h-3.5" />
                                </button>
                                <button onClick={() => handleFlagAction("resolve", flag.id)} title="Resolve" className="p-1 rounded hover:bg-emerald-500/10 text-muted-foreground hover:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <p className="text-xs font-mono text-muted-foreground">
                Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="h-7 text-xs">Previous</Button>
                <span className="text-xs font-mono text-muted-foreground">{page + 1} / {totalPages}</span>
                <Button size="sm" variant="outline" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)} className="h-7 text-xs">Next</Button>
              </div>
            </div>
          )}
        </>
      )}

      {tab === "proposals" && (
        <div className="space-y-3">
          {proposalsLoading ? (
            <LoadingState rows={5} />
          ) : !proposals || proposals.length === 0 ? (
            <EmptyState
              title="No cleanup proposals"
              description="Select flags and create a proposal to bundle governance issues into a tracked remediation plan."
              icon={<FileText className="w-8 h-8" />}
            />
          ) : (
            <div className="space-y-3">
              {proposals.map((p) => (
                <Card key={p.id} className="border-border/40">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono capitalize",
                            PROPOSAL_STATUS_COLORS[p.status] ?? "text-muted-foreground bg-muted/20 border-border/40"
                          )}>{p.status.replace("_", " ")}</span>
                          <span className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono capitalize",
                            SEVERITY_COLORS[p.riskLevel] ?? "text-muted-foreground bg-muted/20 border-border/40"
                          )}>risk: {p.riskLevel}</span>
                          <span className="text-[10px] font-mono text-muted-foreground/60">{p.flagCount} flag{p.flagCount !== 1 ? "s" : ""}</span>
                        </div>
                        <h3 className="font-semibold text-sm text-foreground">{p.name}</h3>
                        {p.description && <p className="text-xs text-muted-foreground mt-0.5">{p.description}</p>}
                        {p.proposedChanges && (
                          <p className="text-xs text-muted-foreground/70 mt-1 italic">"{p.proposedChanges}"</p>
                        )}
                        <div className="flex items-center gap-3 mt-2 text-[10px] font-mono text-muted-foreground/60">
                          <span>by {p.proposedBy}</span>
                          {p.reviewer && <span>reviewer: {p.reviewer}</span>}
                          <span>created {new Date(p.createdAt).toLocaleDateString()}</span>
                          {p.reviewedAt && <span>reviewed {new Date(p.reviewedAt).toLocaleDateString()}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {p.status === "draft" && (
                          <Button size="sm" variant="outline" className="h-7 text-xs"
                            onClick={() => proposalStatusMutation.mutate({ proposalId: p.id, status: "pending_review" })}>
                            Submit for Review
                          </Button>
                        )}
                        {p.status === "pending_review" && (
                          <>
                            <Button size="sm" variant="outline" className="h-7 text-xs text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/10"
                              onClick={() => proposalStatusMutation.mutate({ proposalId: p.id, status: "approved" })}>
                              Approve
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs text-red-400 border-red-500/20 hover:bg-red-500/10"
                              onClick={() => proposalStatusMutation.mutate({ proposalId: p.id, status: "rejected" })}>
                              Reject
                            </Button>
                          </>
                        )}
                        {p.status === "approved" && (
                          <Button size="sm" variant="outline" className="h-7 text-xs text-blue-400 border-blue-500/20"
                            onClick={() => proposalStatusMutation.mutate({ proposalId: p.id, status: "completed" })}>
                            Mark Completed
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selection action bar */}
      {selectedFlagIds.size > 0 && tab === "flags" && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-primary/30 bg-background/95 backdrop-blur-sm shadow-2xl shadow-black/40">
            <CheckSquare className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-primary font-mono">{selectedFlagIds.size} flags selected</span>
            <div className="w-px h-4 bg-border mx-1" />
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5"
              onClick={() => setCreateProposalOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> Create Proposal
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5"
              onClick={() => {
                [...selectedFlagIds].forEach((id) => flagActionMutation.mutate({ action: "review", flagId: id }));
                setSelectedFlagIds(new Set());
              }}>
              <CheckSquare className="w-3.5 h-3.5" /> Mark All Reviewed
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5"
              onClick={() => {
                [...selectedFlagIds].forEach((id) => flagActionMutation.mutate({ action: "dismiss", flagId: id }));
                setSelectedFlagIds(new Set());
              }}>
              <XCircle className="w-3.5 h-3.5" /> Dismiss All
            </Button>
            <div className="w-px h-4 bg-border mx-1" />
            <button onClick={() => setSelectedFlagIds(new Set())} className="p-1 text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Flag detail drawer */}
      <Sheet open={detailFlagId !== null} onOpenChange={(open) => !open && setDetailFlagId(null)}>
        <SheetContent className="w-[480px] sm:max-w-[480px] overflow-y-auto bg-background border-border">
          <SheetHeader>
            <SheetTitle className="font-mono tracking-tight text-sm pr-8">
              {detailFlag?.title ?? "Flag Detail"}
            </SheetTitle>
          </SheetHeader>
          <div className="mt-5">
            {detailLoading
              ? <LoadingState rows={5} />
              : detailFlag
              ? <FlagDetailContent flag={detailFlag} onNavigate={handleNavigate} onAction={handleFlagAction} />
              : <EmptyState title="Flag not found" />
            }
          </div>
        </SheetContent>
      </Sheet>

      {/* Create proposal dialog */}
      <CreateProposalDialog
        open={createProposalOpen}
        onOpenChange={setCreateProposalOpen}
        selectedFlagIds={[...selectedFlagIds]}
        onCreated={() => {
          setSelectedFlagIds(new Set());
          qc.invalidateQueries({ queryKey: ["governance-proposals"] });
        }}
      />
    </div>
  );
}
