import { useState, useMemo } from "react";
import { Link } from "wouter";
import {
  useListWorkflowActions,
  getListWorkflowActionsQueryKey,
  useListActionTypes,
  getListActionTypesQueryKey,
  useReviewWorkflowAction,
  useCreateWorkflowAction,
  useListObjects,
  getListObjectsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SectionHeader, LoadingState, EmptyState, ConfirmDialog } from "@/components/shared";
import { useToast } from "@/hooks/use-toast";
import {
  Activity, CheckCircle2, XCircle, Clock, AlertTriangle, Zap, Plus,
  ChevronDown, ChevronRight, ExternalLink, Play, User, Calendar,
  Layers, Eye, RefreshCw,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type WA = {
  id: number;
  actionTypeName?: string | null;
  actionTypeSlug?: string | null;
  requiresReview?: boolean | null;
  targetObjectId?: number | null;
  targetObjectName?: string | null;
  targetObjectType?: string | null;
  status: string;
  requestedBy: string;
  reviewedBy?: string | null;
  payloadJson?: Record<string, unknown>;
  resultJson?: Record<string, unknown>;
  createdAt: string;
  reviewedAt?: string | null;
  completedAt?: string | null;
};

// ─── Status helpers ───────────────────────────────────────────────────────────

const STATUS_META: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  pending_review: { label: "Pending Review", color: "text-amber-400 bg-amber-500/10 border-amber-500/30", icon: <Clock className="w-3.5 h-3.5" /> },
  approved:       { label: "Approved",       color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30", icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  rejected:       { label: "Rejected",       color: "text-red-400 bg-red-500/10 border-red-500/30", icon: <XCircle className="w-3.5 h-3.5" /> },
  completed:      { label: "Completed",      color: "text-blue-400 bg-blue-500/10 border-blue-500/30", icon: <Zap className="w-3.5 h-3.5" /> },
  failed:         { label: "Failed",         color: "text-orange-400 bg-orange-500/10 border-orange-500/30", icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  draft:          { label: "Draft",          color: "text-slate-400 bg-slate-500/10 border-slate-500/30", icon: <Activity className="w-3.5 h-3.5" /> },
};

function StatusChip({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? STATUS_META.draft;
  return (
    <Badge variant="outline" className={`flex items-center gap-1 text-[10px] font-mono uppercase tracking-wide ${meta.color}`}>
      {meta.icon}
      {meta.label}
    </Badge>
  );
}

function fmt(d: string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// ─── Action Row ───────────────────────────────────────────────────────────────

function ActionRow({
  action,
  onApprove,
  onReject,
  onExecute,
}: {
  action: WA;
  onApprove: (id: number) => void;
  onReject: (id: number) => void;
  onExecute: (id: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const result = action.resultJson as Record<string, unknown> | undefined;
  const hasResult = result && Object.keys(result).length > 0;

  return (
    <div className="border-b border-border last:border-0">
      <div
        className="flex items-start gap-3 px-5 py-3.5 hover:bg-white/[0.02] transition-colors cursor-pointer"
        onClick={() => setExpanded((v) => !v)}
      >
        {/* Expand chevron */}
        <div className="pt-0.5 shrink-0 text-muted-foreground">
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </div>

        {/* Main info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold">{action.actionTypeName ?? "Action"}</span>
            <StatusChip status={action.status} />
          </div>
          <div className="flex items-center gap-3 mt-1 flex-wrap text-[10px] font-mono text-muted-foreground">
            {action.targetObjectName && (
              <Link
                href={`/entities/${action.targetObjectId}`}
                className="flex items-center gap-1 text-primary hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                <Layers className="w-2.5 h-2.5" />
                {action.targetObjectName}
                {action.targetObjectType && <span className="text-muted-foreground/50">({action.targetObjectType})</span>}
              </Link>
            )}
            <span className="flex items-center gap-1"><User className="w-2.5 h-2.5" />by: {action.requestedBy}</span>
            <span className="flex items-center gap-1"><Calendar className="w-2.5 h-2.5" />{fmt(action.createdAt)}</span>
            {action.reviewedBy && <span>reviewed by: {action.reviewedBy} · {fmt(action.reviewedAt)}</span>}
          </div>
        </div>

        {/* Action buttons */}
        <div className="shrink-0 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {action.status === "pending_review" && (
            <>
              <Button size="sm" variant="outline"
                className="h-6 text-[10px] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                onClick={() => onApprove(action.id)}>
                Approve
              </Button>
              <Button size="sm" variant="outline"
                className="h-6 text-[10px] text-red-400 border-red-500/30 hover:bg-red-500/10"
                onClick={() => onReject(action.id)}>
                Reject
              </Button>
            </>
          )}
          {action.status === "approved" && (
            <Button size="sm" variant="outline"
              className="h-6 text-[10px] text-blue-400 border-blue-500/30 hover:bg-blue-500/10"
              onClick={() => onExecute(action.id)}>
              <Play className="w-2.5 h-2.5 mr-1" />
              Execute
            </Button>
          )}
          {action.targetObjectId && (
            <Link href={`/entities/${action.targetObjectId}`}>
              <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground">
                <ExternalLink className="w-3 h-3" />
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="px-5 pb-4 ml-6 space-y-3">
          {(action.payloadJson as any)?.reviewNotes && (
            <div className="text-xs text-muted-foreground bg-red-500/5 border border-red-500/20 rounded px-3 py-2">
              <span className="font-semibold text-red-400">Review note: </span>
              {(action.payloadJson as any).reviewNotes}
            </div>
          )}
          {action.completedAt && (
            <div className="text-[10px] font-mono text-muted-foreground">
              Completed: {fmt(action.completedAt)}
            </div>
          )}
          {hasResult && (
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">Result</p>
              <pre className="text-[10px] font-mono bg-black/30 border border-border rounded p-3 overflow-auto max-h-32 text-foreground/70">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          )}
          {action.status === "failed" && (
            <div className="text-xs text-orange-400 bg-orange-500/5 border border-orange-500/20 rounded px-3 py-2">
              <span className="font-semibold">Execution failed: </span>
              {(result as any)?.error ?? "Unknown error"}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Section Card ─────────────────────────────────────────────────────────────

function SectionCard({
  title, count, icon, children, defaultOpen = true,
}: {
  title: string; count: number; icon: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card className="border-border">
      <CardHeader
        className="py-3 px-5 border-b border-border cursor-pointer select-none"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {open ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
            <span className="text-sm font-semibold flex items-center gap-1.5">{icon}{title}</span>
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">{count}</Badge>
        </div>
      </CardHeader>
      {open && <CardContent className="p-0">{children}</CardContent>}
    </Card>
  );
}

// ─── Create Action Dialog ─────────────────────────────────────────────────────

const PAYLOAD_FIELDS: Record<string, { key: string; label: string; placeholder: string }[]> = {
  assign_owner: [{ key: "owner", label: "New Owner", placeholder: "e.g. Jane Smith" }],
  add_supplier_dependency: [{ key: "supplierObjectId", label: "Supplier Object ID", placeholder: "e.g. 12" }],
};

function CreateActionDialog({
  open,
  onClose,
  prefilledObjectId,
  prefilledActionSlug,
}: {
  open: boolean;
  onClose: () => void;
  prefilledObjectId?: number;
  prefilledActionSlug?: string;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createMutation = useCreateWorkflowAction();

  const { data: actionTypes } = useListActionTypes({ query: { queryKey: getListActionTypesQueryKey() } });
  const { data: objectsData } = useListObjects(
    { limit: 200 },
    { query: { queryKey: getListObjectsQueryKey({ limit: 200 }) } }
  );
  const objects = (objectsData as any)?.items ?? (Array.isArray(objectsData) ? objectsData : []);

  const [actionTypeSlug, setActionTypeSlug] = useState(prefilledActionSlug ?? "");
  const [targetObjectId, setTargetObjectId] = useState<string>(prefilledObjectId ? String(prefilledObjectId) : "");
  const [requestedBy, setRequestedBy] = useState("operator");
  const [payloadFields, setPayloadFields] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");

  const selectedType = actionTypes?.find((t) => t.slug === actionTypeSlug);
  const extraFields = PAYLOAD_FIELDS[actionTypeSlug] ?? [];

  const handleSubmit = () => {
    if (!actionTypeSlug || !targetObjectId) {
      toast({ title: "Required fields missing", variant: "destructive" });
      return;
    }
    const payload: Record<string, unknown> = { ...payloadFields, reason };
    if (payloadFields.supplierObjectId) payload.supplierObjectId = parseInt(payloadFields.supplierObjectId, 10);

    createMutation.mutate(
      { data: { actionTypeSlug, targetObjectId: parseInt(targetObjectId, 10), requestedBy, payloadJson: payload } },
      {
        onSuccess: () => {
          toast({ title: "Action submitted", description: selectedType?.requiresReview ? "Awaiting review before execution." : "Action approved — ready to execute." });
          queryClient.invalidateQueries({ queryKey: getListWorkflowActionsQueryKey() });
          onClose();
        },
        onError: (err: any) => {
          toast({ title: "Failed to create action", description: err?.message ?? "Unknown error", variant: "destructive" });
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold uppercase tracking-wider">Create Workflow Action</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono uppercase tracking-wide text-muted-foreground">Action Type *</Label>
              <Select value={actionTypeSlug} onValueChange={setActionTypeSlug}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select type…" />
                </SelectTrigger>
                <SelectContent>
                  {(actionTypes ?? []).map((at) => (
                    <SelectItem key={at.slug} value={at.slug} className="text-xs">
                      {at.name}
                      {at.requiresReview && <span className="ml-1 text-amber-400 text-[9px]">(review)</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-mono uppercase tracking-wide text-muted-foreground">Target Object *</Label>
              <Select value={targetObjectId} onValueChange={setTargetObjectId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Select object…" />
                </SelectTrigger>
                <SelectContent>
                  {objects.map((o: any) => (
                    <SelectItem key={o.id} value={String(o.id)} className="text-xs">
                      {o.name}
                      <span className="ml-1 text-muted-foreground text-[9px]">({o.objectTypeSlug})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wide text-muted-foreground">Requested By</Label>
            <Input
              className="h-8 text-xs"
              value={requestedBy}
              onChange={(e) => setRequestedBy(e.target.value)}
              placeholder="Your name or system ID"
            />
          </div>

          {extraFields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label className="text-xs font-mono uppercase tracking-wide text-muted-foreground">{f.label}</Label>
              <Input
                className="h-8 text-xs"
                placeholder={f.placeholder}
                value={payloadFields[f.key] ?? ""}
                onChange={(e) => setPayloadFields((p) => ({ ...p, [f.key]: e.target.value }))}
              />
            </div>
          ))}

          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wide text-muted-foreground">Reason / Notes</Label>
            <Textarea
              className="text-xs resize-none h-16"
              placeholder="Why is this action being taken?"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          {selectedType && (
            <div className={`text-xs rounded px-3 py-2 border ${selectedType.requiresReview ? "text-amber-400 bg-amber-500/5 border-amber-500/20" : "text-emerald-400 bg-emerald-500/5 border-emerald-500/20"}`}>
              {selectedType.requiresReview
                ? "⚠ This action requires review before execution."
                : "✓ This action does not require review — it will be auto-approved."}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={handleSubmit} disabled={createMutation.isPending}>
            {createMutation.isPending ? "Submitting…" : "Submit Action"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Execute confirmation ─────────────────────────────────────────────────────

async function executeAction(id: number): Promise<{ resultJson: Record<string, unknown> }> {
  const res = await fetch(`/api/workflow-actions/${id}/execute`, { method: "POST" });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return res.json();
}

// ─── Action History (inline) ──────────────────────────────────────────────────

function HistorySheet({ open, onClose, actions }: { open: boolean; onClose: () => void; actions: WA[] }) {
  const completed = actions.filter((a) => ["completed", "rejected", "failed"].includes(a.status));
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-[480px] overflow-y-auto">
        <SheetHeader className="mb-4">
          <SheetTitle className="text-sm font-mono uppercase tracking-wider">Action History</SheetTitle>
        </SheetHeader>
        {completed.length === 0 ? (
          <p className="text-xs text-muted-foreground">No completed actions yet.</p>
        ) : (
          <div className="space-y-3">
            {completed.map((a) => (
              <div key={a.id} className="border border-border rounded p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{a.actionTypeName}</span>
                  <StatusChip status={a.status} />
                </div>
                <p className="text-[10px] font-mono text-muted-foreground">
                  {a.targetObjectName ?? `obj:${a.targetObjectId}`} · by {a.requestedBy}
                </p>
                <p className="text-[10px] font-mono text-muted-foreground">
                  Completed: {fmt(a.completedAt)}
                  {a.reviewedBy && ` · Reviewed by: ${a.reviewedBy}`}
                </p>
                {(a.resultJson as any)?.error && (
                  <p className="text-[10px] text-orange-400">{(a.resultJson as any).error}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

const PAGE_SIZE = 100;

export default function ActionCenter() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const reviewMutation = useReviewWorkflowAction();

  const [createOpen, setCreateOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [executing, setExecuting] = useState<number | null>(null);

  const [confirmReview, setConfirmReview] = useState<{ id: number; decision: "approve" | "reject" } | null>(null);

  const { data: allActions, isLoading, refetch } = useListWorkflowActions(
    { limit: PAGE_SIZE },
    { query: { queryKey: getListWorkflowActionsQueryKey({ limit: PAGE_SIZE }) } }
  );

  const rows: WA[] = useMemo(
    () => (Array.isArray(allActions) ? (allActions as WA[]) : []),
    [allActions]
  );

  const pending   = rows.filter((a) => a.status === "pending_review");
  const approved  = rows.filter((a) => a.status === "approved");
  const completed = rows.filter((a) => a.status === "completed");
  const rejected  = rows.filter((a) => a.status === "rejected");
  const failed    = rows.filter((a) => a.status === "failed");

  const handleReviewConfirm = () => {
    if (!confirmReview) return;
    const { id, decision } = confirmReview;
    reviewMutation.mutate(
      { id, data: { decision: decision === "approve" ? "approve" : "reject", reviewedBy: "operator" } },
      {
        onSuccess: () => {
          toast({ title: decision === "approve" ? "Action approved" : "Action rejected", description: `Action #${id} has been ${decision}d.` });
          queryClient.invalidateQueries({ queryKey: getListWorkflowActionsQueryKey() });
          setConfirmReview(null);
        },
        onError: () => {
          toast({ title: "Review failed", variant: "destructive" });
          setConfirmReview(null);
        },
      }
    );
  };

  const handleExecute = async (id: number) => {
    setExecuting(id);
    try {
      const result = await executeAction(id);
      toast({ title: "Action executed", description: "Changes have been applied to the ontology." });
      queryClient.invalidateQueries({ queryKey: getListWorkflowActionsQueryKey() });
    } catch (err: any) {
      toast({ title: "Execution failed", description: err.message, variant: "destructive" });
    } finally {
      setExecuting(null);
    }
  };

  const rowProps = (a: WA) => ({
    action: a,
    onApprove: (id: number) => setConfirmReview({ id, decision: "approve" }),
    onReject:  (id: number) => setConfirmReview({ id, decision: "reject" }),
    onExecute: (id: number) => handleExecute(id),
  });

  const summaryStats = [
    { label: "Pending Review", count: pending.length,  color: "text-amber-400" },
    { label: "Approved",       count: approved.length,  color: "text-emerald-400" },
    { label: "Completed",      count: completed.length, color: "text-blue-400" },
    { label: "Rejected",       count: rejected.length,  color: "text-red-400" },
    { label: "Failed",         count: failed.length,    color: "text-orange-400" },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Action Center"
        subtitle="Controlled operational changes with review, execution, and full audit history."
      >
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} className="h-7 text-xs gap-1.5">
            <RefreshCw className="w-3 h-3" />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => setHistoryOpen(true)} className="h-7 text-xs gap-1.5">
            <Eye className="w-3 h-3" />
            History
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)} className="h-7 text-xs gap-1.5">
            <Plus className="w-3 h-3" />
            New Action
          </Button>
        </div>
      </SectionHeader>

      {/* Summary bar */}
      <div className="grid grid-cols-5 gap-3">
        {summaryStats.map((s) => (
          <Card key={s.label} className="border-border">
            <CardContent className="p-3 text-center">
              <p className={`text-2xl font-bold tabular-nums ${s.color}`}>{s.count}</p>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {isLoading ? (
        <LoadingState rows={4} />
      ) : (
        <div className="space-y-4">

          {/* Pending Review */}
          <SectionCard
            title="Pending Review"
            count={pending.length}
            icon={<Clock className="w-3.5 h-3.5 text-amber-400" />}
            defaultOpen={true}
          >
            {pending.length === 0 ? (
              <EmptyState
                icon={<Clock className="w-8 h-8" />}
                title="No pending actions"
                description="Actions requiring approval will appear here."
              />
            ) : (
              pending.map((a) => <ActionRow key={a.id} {...rowProps(a)} />)
            )}
          </SectionCard>

          {/* Approved — ready to execute */}
          <SectionCard
            title="Approved — Ready to Execute"
            count={approved.length}
            icon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
            defaultOpen={true}
          >
            {approved.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="w-8 h-8" />}
                title="No approved actions"
                description="Approved actions waiting for execution appear here."
              />
            ) : (
              approved.map((a) => <ActionRow key={a.id} {...rowProps(a)} />)
            )}
          </SectionCard>

          {/* Completed */}
          <SectionCard
            title="Completed"
            count={completed.length}
            icon={<Zap className="w-3.5 h-3.5 text-blue-400" />}
            defaultOpen={completed.length > 0}
          >
            {completed.length === 0 ? (
              <EmptyState
                icon={<Zap className="w-8 h-8" />}
                title="No completed actions"
                description="Successfully executed actions appear here."
              />
            ) : (
              completed.map((a) => <ActionRow key={a.id} {...rowProps(a)} />)
            )}
          </SectionCard>

          {/* Rejected */}
          {rejected.length > 0 && (
            <SectionCard
              title="Rejected"
              count={rejected.length}
              icon={<XCircle className="w-3.5 h-3.5 text-red-400" />}
              defaultOpen={false}
            >
              {rejected.map((a) => <ActionRow key={a.id} {...rowProps(a)} />)}
            </SectionCard>
          )}

          {/* Failed */}
          {failed.length > 0 && (
            <SectionCard
              title="Failed"
              count={failed.length}
              icon={<AlertTriangle className="w-3.5 h-3.5 text-orange-400" />}
              defaultOpen={true}
            >
              {failed.map((a) => <ActionRow key={a.id} {...rowProps(a)} />)}
            </SectionCard>
          )}

        </div>
      )}

      {/* Dialogs */}
      <CreateActionDialog open={createOpen} onClose={() => setCreateOpen(false)} />

      <HistorySheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        actions={rows}
      />

      <ConfirmDialog
        open={!!confirmReview}
        onOpenChange={(v) => !v && setConfirmReview(null)}
        title={confirmReview?.decision === "approve" ? "Approve this action?" : "Reject this action?"}
        description={
          confirmReview?.decision === "approve"
            ? "The action will move to 'Approved' and can then be executed to apply changes."
            : "The action will be rejected and cannot be executed. This is logged in the audit trail."
        }
        confirmLabel={confirmReview?.decision === "approve" ? "Approve" : "Reject"}
        destructive={confirmReview?.decision === "reject"}
        onConfirm={handleReviewConfirm}
      />
    </div>
  );
}
