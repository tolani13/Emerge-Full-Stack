import { useState } from "react";
import { useParams, Link, useLocation } from "wouter";
import {
  useGetObject,
  getGetObjectQueryKey,
  useUpdateObject,
  useDeleteObject,
  useListObjectTypes,
  getListObjectTypesQueryKey,
  useCreateWorkflowAction,
  useListActionTypes,
  getListActionTypesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  StatusBadge,
  PriorityBadge,
  ObjectTypeBadge,
  RiskScore,
  SectionHeader,
  LoadingState,
  EmptyState,
  ConfirmDialog,
} from "@/components/shared";
import { ObjectFormDrawer } from "@/components/object-form";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Edit2,
  Trash2,
  ArrowRight,
  ArrowLeftRight,
  Activity,
  AlertTriangle,
  Box,
  Link as LinkIcon,
  Zap,
  MapPin,
  User,
  Clock,
  Tag,
  Database,
  ShieldAlert,
  ClipboardList,
  Factory,
  Truck,
  FileText,
  CheckCircle2,
  XCircle,
  ExternalLink,
} from "lucide-react";

const RISK_TYPES = ["risk", "incident"];
const ORDER_TYPES = ["production_order", "work_order", "project"];
const MACHINE_TYPES = ["machine", "process", "work_center", "facility"];
const SUPPLIER_TYPES = ["supplier", "customer"];
const DOC_TYPES = ["document", "decision", "measurement", "quality_inspection", "maintenance_record"];

function InfoRow({ label, value, mono = false }: { label: string; value?: string | number | null; mono?: boolean }) {
  if (value == null || value === "") return null;
  return (
    <div>
      <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-0.5">{label}</div>
      <div className={`text-sm text-foreground ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}

function LinkCard({
  link,
  direction,
  objectId,
}: {
  link: {
    id: number;
    linkTypeKey: string;
    linkTypeLabel?: string;
    fromObjectId: number;
    toObjectId: number;
    description?: string | null;
    strength?: number | null;
    confidenceScore?: number | null;
    fromObject?: { id: number; name: string; typeKey: string; typeLabel?: string; typeColor?: string; status: string; riskScore?: number | null } | null;
    toObject?: { id: number; name: string; typeKey: string; typeLabel?: string; typeColor?: string; status: string; riskScore?: number | null } | null;
  };
  direction: "inbound" | "outbound";
  objectId: number;
}) {
  const peer = direction === "inbound" ? link.fromObject : link.toObject;
  const peerId = direction === "inbound" ? link.fromObjectId : link.toObjectId;
  const peerName = peer?.name ?? `Object #${peerId}`;

  return (
    <div className="flex items-start gap-3 px-4 py-3 hover:bg-white/2 transition-colors border-b border-border last:border-b-0">
      <div className="pt-0.5 shrink-0">
        {direction === "inbound" ? (
          <ArrowRight className="w-3.5 h-3.5 text-blue-400" />
        ) : (
          <ArrowRight className="w-3.5 h-3.5 text-violet-400" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
          <Badge variant="outline" className={`font-mono text-[9px] uppercase shrink-0 ${direction === "inbound" ? "text-blue-400 border-blue-500/30" : "text-violet-400 border-violet-500/30"}`}>
            {link.linkTypeLabel ?? link.linkTypeKey}
          </Badge>
          {link.description && (
            <span className="text-[10px] text-muted-foreground truncate">{link.description}</span>
          )}
        </div>
        <Link href={`/entities/${peerId}`} className="text-sm font-medium text-foreground hover:text-primary hover:underline flex items-center gap-1.5">
          {peer && <ObjectTypeBadge typeKey={peer.typeKey} typeLabel={peer.typeLabel} color={peer.typeColor} />}
          <span className="truncate">{peerName}</span>
          <ExternalLink className="w-3 h-3 shrink-0 text-muted-foreground" />
        </Link>
      </div>
      <div className="shrink-0 text-right">
        {peer && <StatusBadge status={peer.status} />}
        {peer?.riskScore != null && (
          <div className="mt-1">
            <RiskScore score={peer.riskScore} />
          </div>
        )}
      </div>
    </div>
  );
}

function OperationalGroup({
  title,
  icon: Icon,
  links,
  objectId,
  emptyMessage,
}: {
  title: string;
  icon: React.ElementType;
  links: ReturnType<typeof LinkCard>["props"]["link"][];
  objectId: number;
  emptyMessage: string;
}) {
  if (links.length === 0) {
    return (
      <div className="flex items-center gap-2 px-4 py-3 text-xs text-muted-foreground/50 border-b border-border last:border-b-0">
        <Icon className="w-3.5 h-3.5" />
        <span className="font-mono uppercase tracking-wider">{title}</span>
        <span className="ml-2 italic">{emptyMessage}</span>
      </div>
    );
  }
  return (
    <div>
      <div className="flex items-center gap-2 px-4 py-2 bg-muted/20 border-b border-border">
        <Icon className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{title}</span>
        <span className="ml-auto text-[10px] font-mono text-muted-foreground/60">{links.length}</span>
      </div>
      {links.map((link) => (
        <LinkCard key={link.id} link={link} direction={link.fromObjectId === objectId ? "outbound" : "inbound"} objectId={objectId} />
      ))}
    </div>
  );
}

export default function EntityDetail() {
  const params = useParams();
  const id = Number(params.id);
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [actionTypeSlug, setActionTypeSlug] = useState<string>("");
  const [requestingAction, setRequestingAction] = useState(false);

  const { data: entity, isLoading } = useGetObject(id, {
    query: { enabled: !!id, queryKey: getGetObjectQueryKey(id) },
  });

  const { data: types } = useListObjectTypes({ query: { queryKey: getListObjectTypesQueryKey() } });
  const { data: actionTypes } = useListActionTypes({ query: { queryKey: getListActionTypesQueryKey() } });

  const deleteMutation = useDeleteObject();
  const createActionMutation = useCreateWorkflowAction();

  const handleDelete = () => {
    deleteMutation.mutate({ id }, {
      onSuccess: () => {
        toast({ title: "Entity deleted" });
        queryClient.invalidateQueries();
        navigate("/entities");
      },
      onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
    });
  };

  const handleCreateAction = () => {
    if (!actionTypeSlug) return;
    setRequestingAction(true);
    createActionMutation.mutate(
      { data: { actionTypeSlug, requestedBy: "operator", targetObjectId: id } },
      {
        onSuccess: () => {
          toast({ title: "Workflow action created", description: "Pending approval in Action Center." });
          setActionTypeSlug("");
          queryClient.invalidateQueries();
          setRequestingAction(false);
        },
        onError: () => {
          toast({ title: "Failed to create action", variant: "destructive" });
          setRequestingAction(false);
        },
      }
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" className="h-8 w-8" asChild>
            <Link href="/entities"><ArrowLeft className="w-4 h-4" /></Link>
          </Button>
          <div className="h-7 w-64 bg-muted animate-pulse rounded" />
        </div>
        <LoadingState rows={5} />
      </div>
    );
  }

  if (!entity) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" asChild>
          <Link href="/entities"><ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Back</Link>
        </Button>
        <EmptyState title="Entity not found" description="This entity may have been deleted or the ID is incorrect." />
      </div>
    );
  }

  const typeInfo = types?.find((t) => t.slug === entity.typeKey);
  const allLinks = [...(entity.outboundLinks ?? []), ...(entity.inboundLinks ?? [])];

  const filterLinks = (typeKeys: string[]) =>
    allLinks.filter((l) => {
      const peer = l.fromObjectId === entity.id ? l.toObject : l.fromObject;
      return peer && typeKeys.includes(peer.typeKey);
    });

  const riskLinks = filterLinks(RISK_TYPES);
  const orderLinks = filterLinks(ORDER_TYPES);
  const machineLinks = filterLinks(MACHINE_TYPES);
  const supplierLinks = filterLinks(SUPPLIER_TYPES);
  const docLinks = filterLinks(DOC_TYPES);

  const recentActions = entity.recentActions ?? [];

  const isHighRisk = (entity.riskScore ?? 0) >= 70;
  const isMediumRisk = (entity.riskScore ?? 0) >= 40 && (entity.riskScore ?? 0) < 70;

  return (
    <div className="space-y-5">
      {/* Back + header */}
      <div className="flex items-start gap-3">
        <Button variant="outline" size="icon" className="h-8 w-8 shrink-0 mt-0.5" asChild>
          <Link href="/entities"><ArrowLeft className="w-4 h-4" /></Link>
        </Button>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold tracking-tight leading-tight truncate">{entity.name}</h1>
                <StatusBadge status={entity.status} />
                <PriorityBadge priority={entity.priority} />
              </div>
              <div className="flex items-center gap-3 mt-1 flex-wrap text-xs text-muted-foreground">
                <ObjectTypeBadge typeKey={entity.typeKey} typeLabel={entity.typeLabel ?? typeInfo?.name} color={entity.typeColor ?? typeInfo?.color} />
                {entity.externalId && (
                  <span className="font-mono text-muted-foreground/60">{entity.externalId}</span>
                )}
                <span className="font-mono text-muted-foreground/40">#{entity.id}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                <Edit2 className="w-3.5 h-3.5 mr-1.5" /> Edit
              </Button>
              <Button size="sm" variant="outline" className="text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Delete
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Risk alert banner */}
      {(entity.status === "critical" || entity.status === "down" || entity.status === "blocked") && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-md border border-red-500/30 bg-red-900/5">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <span className="font-medium text-red-400 uppercase tracking-wider text-xs font-mono">{entity.status}</span>
            {entity.description && <p className="text-muted-foreground mt-0.5">{entity.description}</p>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Left column — core details */}
        <div className="xl:col-span-2 space-y-5">

          {/* Core properties */}
          <Card>
            <CardHeader className="py-3 px-5 border-b border-border">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Core Properties</CardTitle>
            </CardHeader>
            <CardContent className="p-5">
              {entity.description && !["critical","down","blocked"].includes(entity.status) && (
                <p className="text-sm text-foreground mb-4 leading-relaxed">{entity.description}</p>
              )}
              {entity.description && ["critical","down","blocked"].includes(entity.status) && (
                <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{entity.description}</p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <InfoRow label="Owner" value={entity.owner} />
                <InfoRow label="Location" value={entity.location} />
                <InfoRow label="Lifecycle State" value={entity.lifecycleState} mono />
                <InfoRow label="Source System" value={entity.sourceSystem} mono />
                <InfoRow label="External ID" value={entity.externalId} mono />
                <InfoRow label="Confidence" value={entity.confidenceScore != null ? `${entity.confidenceScore}%` : null} />
              </div>

              <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-border">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">Risk Score</div>
                  <div className="flex items-center gap-2">
                    <RiskScore score={entity.riskScore} />
                    {isHighRisk && <AlertTriangle className="w-3.5 h-3.5 text-red-400" />}
                    {isMediumRisk && <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />}
                  </div>
                  {isHighRisk && <p className="text-[10px] text-red-400 mt-0.5">High risk — review linked incidents</p>}
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">Graph Connections</div>
                  <div className="text-sm font-mono font-bold">{entity.linkCount ?? 0}</div>
                  <p className="text-[10px] text-muted-foreground mt-0.5">relationship links</p>
                </div>
              </div>

              {entity.tagsJson && entity.tagsJson.length > 0 && (
                <div className="mt-4 pt-4 border-t border-border">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                    <Tag className="w-3 h-3" /> Tags
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {entity.tagsJson.map((tag) => (
                      <Badge key={tag} variant="secondary" className="font-mono text-[10px]">{tag}</Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-6 mt-4 pt-4 border-t border-border text-[10px] font-mono text-muted-foreground/60">
                <span>Created {new Date(entity.createdAt).toLocaleDateString()}</span>
                <span>Updated {new Date(entity.updatedAt).toLocaleDateString()}</span>
              </div>
            </CardContent>
          </Card>

          {/* Custom properties */}
          {entity.propertiesJson && Object.keys(entity.propertiesJson).length > 0 && (
            <Card>
              <CardHeader className="py-3 px-5 border-b border-border">
                <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
                  <Database className="w-3.5 h-3.5 inline mr-1.5" />Custom Properties
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(entity.propertiesJson).map(([key, value]) => (
                    <div key={key} className="p-2.5 bg-muted/30 border border-border rounded">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground mb-1">{key}</div>
                      <div className="text-sm font-mono text-foreground">
                        {typeof value === "object" ? JSON.stringify(value) : String(value)}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Relationships tabs */}
          <Card>
            <Tabs defaultValue="all">
              <CardHeader className="py-3 px-5 border-b border-border">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
                    <LinkIcon className="w-3.5 h-3.5 inline mr-1.5" />
                    Relationships ({(entity.outboundLinks?.length ?? 0) + (entity.inboundLinks?.length ?? 0)})
                  </CardTitle>
                  <TabsList className="h-7">
                    <TabsTrigger value="all" className="text-[10px] h-6 px-2">All</TabsTrigger>
                    <TabsTrigger value="outbound" className="text-[10px] h-6 px-2">
                      Outbound ({entity.outboundLinks?.length ?? 0})
                    </TabsTrigger>
                    <TabsTrigger value="inbound" className="text-[10px] h-6 px-2">
                      Inbound ({entity.inboundLinks?.length ?? 0})
                    </TabsTrigger>
                  </TabsList>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <TabsContent value="all" className="m-0">
                  {allLinks.length === 0 ? (
                    <EmptyState
                      icon={<LinkIcon className="w-6 h-6" />}
                      title="No relationships yet"
                      description="Use the Relationship Manager to connect this entity to others in the graph."
                    />
                  ) : (
                    <div>
                      {entity.outboundLinks && entity.outboundLinks.length > 0 && (
                        <>
                          <div className="px-4 py-2 bg-violet-500/5 border-b border-border flex items-center gap-2">
                            <ArrowRight className="w-3.5 h-3.5 text-violet-400" />
                            <span className="text-[10px] font-mono uppercase tracking-wider text-violet-400">
                              This entity links to ({entity.outboundLinks.length})
                            </span>
                          </div>
                          {entity.outboundLinks.map((link) => (
                            <LinkCard key={`out-${link.id}`} link={link} direction="outbound" objectId={entity.id} />
                          ))}
                        </>
                      )}
                      {entity.inboundLinks && entity.inboundLinks.length > 0 && (
                        <>
                          <div className="px-4 py-2 bg-blue-500/5 border-b border-border flex items-center gap-2">
                            <ArrowRight className="w-3.5 h-3.5 text-blue-400" />
                            <span className="text-[10px] font-mono uppercase tracking-wider text-blue-400">
                              Linked from ({entity.inboundLinks.length})
                            </span>
                          </div>
                          {entity.inboundLinks.map((link) => (
                            <LinkCard key={`in-${link.id}`} link={link} direction="inbound" objectId={entity.id} />
                          ))}
                        </>
                      )}
                    </div>
                  )}
                </TabsContent>
                <TabsContent value="outbound" className="m-0">
                  {!entity.outboundLinks || entity.outboundLinks.length === 0 ? (
                    <EmptyState title="No outbound links" description="This entity doesn't point to any other entity yet." />
                  ) : entity.outboundLinks.map((link) => (
                    <LinkCard key={`out-${link.id}`} link={link} direction="outbound" objectId={entity.id} />
                  ))}
                </TabsContent>
                <TabsContent value="inbound" className="m-0">
                  {!entity.inboundLinks || entity.inboundLinks.length === 0 ? (
                    <EmptyState title="No inbound links" description="No other entity currently points to this one." />
                  ) : entity.inboundLinks.map((link) => (
                    <LinkCard key={`in-${link.id}`} link={link} direction="inbound" objectId={entity.id} />
                  ))}
                </TabsContent>
              </CardContent>
            </Tabs>
          </Card>
        </div>

        {/* Right column */}
        <div className="space-y-5">

          {/* Operational context */}
          <Card>
            <CardHeader className="py-3 px-5 border-b border-border">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
                <Factory className="w-3.5 h-3.5 inline mr-1.5" />Operational Context
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-border">
              <OperationalGroup
                title="Risks & Incidents"
                icon={ShieldAlert}
                links={riskLinks}
                objectId={entity.id}
                emptyMessage="no linked risks"
              />
              <OperationalGroup
                title="Orders & Projects"
                icon={ClipboardList}
                links={orderLinks}
                objectId={entity.id}
                emptyMessage="no linked orders"
              />
              <OperationalGroup
                title="Machines & Facilities"
                icon={Factory}
                links={machineLinks}
                objectId={entity.id}
                emptyMessage="no linked machines"
              />
              <OperationalGroup
                title="Suppliers & Customers"
                icon={Truck}
                links={supplierLinks}
                objectId={entity.id}
                emptyMessage="no linked parties"
              />
              <OperationalGroup
                title="Documents & Decisions"
                icon={FileText}
                links={docLinks}
                objectId={entity.id}
                emptyMessage="no linked docs"
              />
            </CardContent>
          </Card>

          {/* Workflow actions */}
          <Card>
            <CardHeader className="py-3 px-5 border-b border-border">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
                <Zap className="w-3.5 h-3.5 inline mr-1.5" />Trigger Action
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {!actionTypes || actionTypes.length === 0 ? (
                <p className="text-xs text-muted-foreground">No action types configured.</p>
              ) : (
                <>
                  <Select value={actionTypeSlug} onValueChange={setActionTypeSlug}>
                    <SelectTrigger className="h-8 text-xs w-full">
                      <SelectValue placeholder="Select action type…" />
                    </SelectTrigger>
                    <SelectContent>
                      {actionTypes.map((at) => (
                        <SelectItem key={at.slug} value={at.slug} className="text-xs">
                          <div>
                            <span>{at.name}</span>
                            {at.requiresReview && (
                              <Badge variant="outline" className="ml-2 font-mono text-[9px]">review</Badge>
                            )}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    className="w-full font-mono"
                    disabled={!actionTypeSlug || requestingAction}
                    onClick={handleCreateAction}
                  >
                    {requestingAction ? "Creating…" : "Create Workflow Action"}
                  </Button>
                  <p className="text-[10px] text-muted-foreground">
                    Actions requiring review will appear in the Action Center awaiting approval.
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {/* Audit trail */}
          <Card>
            <CardHeader className="py-3 px-5 border-b border-border">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
                <Activity className="w-3.5 h-3.5 inline mr-1.5" />Audit Trail
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {recentActions.length === 0 ? (
                <EmptyState title="No audit events" description="Changes to this entity will appear here." />
              ) : (
                <div className="divide-y divide-border">
                  {recentActions.map((action) => (
                    <div key={action.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <Badge variant="outline" className="font-mono text-[9px] uppercase shrink-0">
                          {action.eventType}
                        </Badge>
                        <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                          {new Date(action.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs text-foreground mt-1.5">{action.summary}</p>
                      {action.actor && (
                        <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
                          actor: {action.actor}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick links */}
          <Card>
            <CardHeader className="py-3 px-5 border-b border-border">
              <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Quick Navigation</CardTitle>
            </CardHeader>
            <CardContent className="p-3 space-y-1">
              <Button variant="ghost" size="sm" className="w-full justify-start text-xs font-mono" asChild>
                <Link href="/relationships">
                  <LinkIcon className="w-3.5 h-3.5 mr-2" /> Add Relationship
                </Link>
              </Button>
              <Button variant="ghost" size="sm" className="w-full justify-start text-xs font-mono" asChild>
                <Link href="/risks">
                  <ShieldAlert className="w-3.5 h-3.5 mr-2" /> View Risk Analysis
                </Link>
              </Button>
              <Button variant="ghost" size="sm" className="w-full justify-start text-xs font-mono" asChild>
                <Link href="/graph">
                  <ArrowLeftRight className="w-3.5 h-3.5 mr-2" /> Open in Graph
                </Link>
              </Button>
              <Button variant="ghost" size="sm" className="w-full justify-start text-xs font-mono" asChild>
                <Link href="/audit">
                  <ClipboardList className="w-3.5 h-3.5 mr-2" /> Full Audit Log
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit drawer */}
      <ObjectFormDrawer
        open={editOpen}
        onOpenChange={setEditOpen}
        mode="edit"
        initial={{
          id: entity.id,
          typeKey: entity.typeKey,
          name: entity.name,
          description: entity.description ?? "",
          status: entity.status,
          lifecycleState: entity.lifecycleState ?? "active",
          priority: entity.priority ?? null,
          owner: entity.owner ?? "",
          location: entity.location ?? "",
          externalId: entity.externalId ?? "",
          sourceSystem: entity.sourceSystem ?? "",
          confidenceScore: entity.confidenceScore ?? 100,
          riskScore: entity.riskScore ?? 0,
          tagsJson: entity.tagsJson ?? [],
          propertiesJson: (entity.propertiesJson as Record<string, unknown>) ?? {},
        }}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${entity.name}"?`}
        description="This permanently removes the entity and all its relationship links from the knowledge graph. This action cannot be undone."
        confirmLabel="Delete Entity"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
