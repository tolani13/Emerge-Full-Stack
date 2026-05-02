import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  useListObjects,
  getListObjectsQueryKey,
  useListObjectTypes,
  getListObjectTypesQueryKey,
  useDeleteObject,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  SectionHeader,
  StatusBadge,
  PriorityBadge,
  ObjectTypeBadge,
  RiskScore,
  LoadingState,
  EmptyState,
  ConfirmDialog,
} from "@/components/shared";
import { ObjectFormDrawer } from "@/components/object-form";
import { useToast } from "@/hooks/use-toast";
import { useDebounce } from "@/hooks/use-debounce";
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  ChevronRight,
  ChevronLeft,
  Box,
  SlidersHorizontal,
} from "lucide-react";

const PAGE_SIZE = 50;

const STATUS_OPTS = ["all", "active", "warning", "critical", "down", "blocked", "delayed", "inactive", "archived"];
const PRIORITY_OPTS = ["all", "critical", "high", "medium", "low"];

export default function Entities() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("");
  const debouncedOwner = useDebounce(ownerFilter, 400);

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Parameters<typeof ObjectFormDrawer>[0]["initial"] | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const { data: types } = useListObjectTypes({ query: { queryKey: getListObjectTypesQueryKey() } });

  const queryParams = {
    search: debouncedSearch || undefined,
    type: typeFilter !== "all" ? typeFilter : undefined,
    status: statusFilter !== "all" ? statusFilter : undefined,
    priority: priorityFilter !== "all" ? priorityFilter : undefined,
    owner: debouncedOwner || undefined,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  };

  const { data, isLoading } = useListObjects(queryParams, {
    query: { queryKey: getListObjectsQueryKey(queryParams) },
  });

  const deleteMutation = useDeleteObject();

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate({ id: deleteTarget.id }, {
      onSuccess: () => {
        toast({ title: "Entity deleted", description: deleteTarget.name });
        queryClient.invalidateQueries();
        setDeleteTarget(null);
      },
      onError: () => {
        toast({ title: "Delete failed", variant: "destructive" });
        setDeleteTarget(null);
      },
    });
  };

  const openEdit = (obj: NonNullable<typeof data>["objects"][0]) => {
    setEditTarget({
      id: obj.id,
      typeKey: obj.typeKey,
      name: obj.name,
      description: obj.description ?? "",
      status: obj.status,
      lifecycleState: obj.lifecycleState ?? "active",
      priority: obj.priority ?? null,
      owner: obj.owner ?? "",
      location: obj.location ?? "",
      externalId: obj.externalId ?? "",
      sourceSystem: obj.sourceSystem ?? "",
      confidenceScore: obj.confidenceScore ?? 100,
      riskScore: obj.riskScore ?? 0,
      tagsJson: obj.tagsJson ?? [],
      propertiesJson: (obj.propertiesJson as Record<string, unknown>) ?? {},
    });
    setFormOpen(true);
  };

  const objects = data?.objects ?? [];
  const total = data?.total ?? 0;
  const hasFilters = typeFilter !== "all" || statusFilter !== "all" || priorityFilter !== "all" || !!debouncedSearch || !!debouncedOwner;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Entity Registry"
        subtitle={`${total} object${total !== 1 ? "s" : ""} in the knowledge graph`}
      >
        <Button size="sm" onClick={() => { setEditTarget(null); setFormOpen(true); }}>
          <Plus className="w-3.5 h-3.5 mr-1.5" />
          New Entity
        </Button>
      </SectionHeader>

      {/* Filters */}
      <Card className="border-border">
        <CardContent className="p-3">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[160px] max-w-xs">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search name, description…"
                className="pl-8 h-8 text-xs"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              />
            </div>

            <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setPage(0); }}>
              <SelectTrigger className="h-8 w-[160px] text-xs">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All Types</SelectItem>
                {types?.map((t) => (
                  <SelectItem key={t.slug} value={t.slug} className="text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color ?? "#64748b" }} />
                      {t.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(0); }}>
              <SelectTrigger className="h-8 w-[130px] text-xs">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTS.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs font-mono">{s === "all" ? "All Statuses" : s}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={priorityFilter} onValueChange={(v) => { setPriorityFilter(v); setPage(0); }}>
              <SelectTrigger className="h-8 w-[120px] text-xs">
                <SelectValue placeholder="All Priorities" />
              </SelectTrigger>
              <SelectContent>
                {PRIORITY_OPTS.map((p) => (
                  <SelectItem key={p} value={p} className="text-xs font-mono">{p === "all" ? "All Priorities" : p}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              placeholder="Owner filter…"
              className="h-8 w-[130px] text-xs"
              value={ownerFilter}
              onChange={(e) => { setOwnerFilter(e.target.value); setPage(0); }}
            />

            {hasFilters && (
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs text-muted-foreground"
                onClick={() => {
                  setSearch(""); setTypeFilter("all"); setStatusFilter("all");
                  setPriorityFilter("all"); setOwnerFilter(""); setPage(0);
                }}
              >
                Clear
              </Button>
            )}

            <div className="ml-auto text-[10px] font-mono text-muted-foreground">
              {objects.length} of {total}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState rows={6} />
          ) : objects.length === 0 ? (
            <EmptyState
              icon={<Box className="w-8 h-8" />}
              title={hasFilters ? "No matches" : "No entities yet"}
              description={hasFilters ? "Try adjusting your filters." : "Create an entity or seed demo data from the Data Pipeline Center."}
            />
          ) : (
            <>
              {/* Header row */}
              <div className="hidden lg:grid grid-cols-[2fr_1.2fr_auto_auto_1fr_0.8fr_auto_auto] gap-3 px-4 py-2 border-b border-border bg-muted/20">
                {["Name", "Type", "Status", "Priority", "Owner", "Location", "Risk", ""].map((h, i) => (
                  <div key={i} className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{h}</div>
                ))}
              </div>

              <div className="divide-y divide-border">
                {objects.map((obj) => (
                  <div
                    key={obj.id}
                    className="grid grid-cols-1 lg:grid-cols-[2fr_1.2fr_auto_auto_1fr_0.8fr_auto_auto] gap-3 px-4 py-3 hover:bg-white/2 transition-colors items-center group"
                  >
                    {/* Name */}
                    <div className="min-w-0">
                      <Link
                        href={`/entities/${obj.id}`}
                        className="font-medium text-sm text-foreground hover:text-primary hover:underline block truncate"
                      >
                        {obj.name}
                      </Link>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {obj.externalId && (
                          <span className="text-[10px] font-mono text-muted-foreground/60">{obj.externalId}</span>
                        )}
                        {obj.tagsJson && obj.tagsJson.slice(0, 3).map((tag) => (
                          <Badge key={tag} variant="secondary" className="font-mono text-[9px] py-0">{tag}</Badge>
                        ))}
                        {obj.tagsJson && obj.tagsJson.length > 3 && (
                          <span className="text-[9px] text-muted-foreground">+{obj.tagsJson.length - 3}</span>
                        )}
                      </div>
                    </div>

                    {/* Type */}
                    <div>
                      <ObjectTypeBadge typeKey={obj.typeKey} typeLabel={obj.typeLabel} color={obj.typeColor} />
                    </div>

                    {/* Status */}
                    <div>
                      <StatusBadge status={obj.status} />
                    </div>

                    {/* Priority */}
                    <div>
                      <PriorityBadge priority={obj.priority} />
                    </div>

                    {/* Owner */}
                    <div className="text-xs text-muted-foreground truncate">
                      {obj.owner ?? <span className="text-muted-foreground/40 italic">unassigned</span>}
                    </div>

                    {/* Location */}
                    <div className="text-xs text-muted-foreground truncate">
                      {obj.location ?? <span className="text-muted-foreground/40">—</span>}
                    </div>

                    {/* Risk */}
                    <div className="text-right">
                      <RiskScore score={obj.riskScore} />
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity justify-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        title="Edit"
                        onClick={(e) => { e.preventDefault(); openEdit(obj); }}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                        title="Delete"
                        onClick={(e) => { e.preventDefault(); setDeleteTarget({ id: obj.id, name: obj.name }); }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground" asChild>
                        <Link href={`/entities/${obj.id}`}>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="w-3.5 h-3.5 mr-1" /> Previous
          </Button>
          <span className="text-xs font-mono text-muted-foreground">
            Page {page + 1} · {Math.ceil(total / PAGE_SIZE)} total
          </span>
          <Button variant="outline" size="sm" disabled={objects.length < PAGE_SIZE} onClick={() => setPage((p) => p + 1)}>
            Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
          </Button>
        </div>
      )}

      {/* Form drawer */}
      <ObjectFormDrawer
        open={formOpen}
        onOpenChange={(v) => { setFormOpen(v); if (!v) setEditTarget(null); }}
        mode={editTarget ? "edit" : "create"}
        initial={editTarget ?? undefined}
        onSuccess={(id) => navigate(`/entities/${id}`)}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name}"?`}
        description="This permanently removes the entity and all its relationship links. This action cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
