import { useState } from "react";
import { Link } from "wouter";
import {
  useListWorkflowActions,
  getListWorkflowActionsQueryKey,
  useListActionTypes,
  getListActionTypesQueryKey,
  useReviewWorkflowAction,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SectionHeader, StatusBadge, LoadingState, EmptyState, ConfirmDialog } from "@/components/shared";
import { useToast } from "@/hooks/use-toast";
import { Activity, CheckCircle2, XCircle, Clock, ListChecks, Zap } from "lucide-react";

const PAGE_SIZE = 30;

function WorkflowActionsTab() {
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState("all");
  const [confirmAction, setConfirmAction] = useState<{ id: number; action: "approve" | "reject" } | null>(null);

  const queryClient = useQueryClient();
  const { toast } = useToast();
  const reviewMutation = useReviewWorkflowAction();

  const { data: actionTypes } = useListActionTypes({
    query: { queryKey: getListActionTypesQueryKey() },
  });

  const { data: actions, isLoading } = useListWorkflowActions(
    {
      status: statusFilter !== "all" ? statusFilter : undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    },
    {
      query: {
        queryKey: getListWorkflowActionsQueryKey({
          status: statusFilter !== "all" ? statusFilter : undefined,
          limit: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        }),
      },
    }
  );

  const rows = Array.isArray(actions) ? actions : [];

  const handleReview = (decision: "approved" | "rejected") => {
    if (!confirmAction) return;
    reviewMutation.mutate(
      { id: confirmAction.id, data: { decision, reviewedBy: "operator" } },
      {
        onSuccess: () => {
          toast({ title: `Action ${decision}`, description: `Workflow action #${confirmAction.id} has been ${decision}.` });
          queryClient.invalidateQueries({ queryKey: getListWorkflowActionsQueryKey() });
          setConfirmAction(null);
        },
        onError: () => {
          toast({ title: "Error", description: "Could not complete the review.", variant: "destructive" });
        },
      }
    );
  };

  const getActionTypeName = (id: number | null | undefined) => {
    if (!id) return "Unknown";
    return actionTypes?.find((t) => t.id === id)?.name ?? `Type #${id}`;
  };

  const STATUS_ICON: Record<string, React.ReactNode> = {
    pending:  <Clock className="w-3.5 h-3.5 text-amber-400" />,
    approved: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />,
    rejected: <XCircle className="w-3.5 h-3.5 text-red-400" />,
    executed: <Zap className="w-3.5 h-3.5 text-blue-400" />,
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(0); }}>
          <SelectTrigger className="w-[160px] h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="executed">Executed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState rows={4} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<ListChecks className="w-8 h-8" />}
              title="No workflow actions"
              description="Workflow actions requiring review will appear here."
            />
          ) : (
            <div className="divide-y divide-border">
              {rows.map((action) => (
                <div key={action.id} className="flex items-start gap-4 px-5 py-3.5 hover:bg-white/2 transition-colors">
                  <div className="pt-0.5 shrink-0">
                    {STATUS_ICON[action.status ?? "pending"] ?? STATUS_ICON.pending}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium">{getActionTypeName(action.actionTypeId)}</span>
                      <StatusBadge status={action.status ?? "pending"} />
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-[10px] font-mono text-muted-foreground">
                      <span>requested by: {action.requestedBy}</span>
                      {action.reviewedBy && <span>reviewed by: {action.reviewedBy}</span>}
                      {action.targetObjectId && (
                        <Link href={`/entities/${action.targetObjectId}`} className="text-primary hover:underline">
                          obj:{action.targetObjectId}
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {new Date(action.createdAt).toLocaleDateString()}
                    </span>
                    {action.status === "pending" && (
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 text-[10px] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                          onClick={() => setConfirmAction({ id: action.id, action: "approve" })}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 text-[10px] text-red-400 border-red-500/30 hover:bg-red-500/10"
                          onClick={() => setConfirmAction({ id: action.id, action: "reject" })}
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</Button>
        <span className="text-xs font-mono text-muted-foreground">Page {page + 1}</span>
        <Button variant="outline" size="sm" disabled={rows.length < PAGE_SIZE} onClick={() => setPage(p => p + 1)}>Next</Button>
      </div>

      <ConfirmDialog
        open={!!confirmAction}
        onOpenChange={(v) => !v && setConfirmAction(null)}
        title={confirmAction?.action === "approve" ? "Approve workflow action?" : "Reject workflow action?"}
        description={`This will ${confirmAction?.action} workflow action #${confirmAction?.id}. This action will be recorded in the audit log.`}
        confirmLabel={confirmAction?.action === "approve" ? "Approve" : "Reject"}
        destructive={confirmAction?.action === "reject"}
        onConfirm={() => handleReview(confirmAction?.action === "approve" ? "approved" : "rejected")}
      />
    </div>
  );
}

function ActionTypesTab() {
  const { data: actionTypes, isLoading } = useListActionTypes({
    query: { queryKey: getListActionTypesQueryKey() },
  });

  if (isLoading) return <LoadingState rows={3} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {!actionTypes || actionTypes.length === 0 ? (
        <EmptyState title="No action types" description="Define action types in the database to enable workflow actions." />
      ) : (
        actionTypes.map((at) => (
          <Card key={at.id} className="border-border">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm">{at.name}</p>
                  <p className="text-xs font-mono text-muted-foreground mt-0.5">{at.slug}</p>
                  {at.description && <p className="text-xs text-muted-foreground mt-2">{at.description}</p>}
                </div>
                <Badge variant="outline" className="font-mono text-[9px] uppercase shrink-0">
                  {at.requiresReview ? "review required" : "auto"}
                </Badge>
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

export default function ActionCenter() {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Action Center"
        subtitle="Workflow actions, pending approvals, and action type registry."
      />

      <Tabs defaultValue="workflow">
        <TabsList className="h-8">
          <TabsTrigger value="workflow" className="text-xs">
            <Activity className="w-3.5 h-3.5 mr-1.5" />
            Workflow Actions
          </TabsTrigger>
          <TabsTrigger value="types" className="text-xs">
            <ListChecks className="w-3.5 h-3.5 mr-1.5" />
            Action Types
          </TabsTrigger>
        </TabsList>

        <TabsContent value="workflow" className="mt-4">
          <WorkflowActionsTab />
        </TabsContent>

        <TabsContent value="types" className="mt-4">
          <ActionTypesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
