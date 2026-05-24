import { useState, useMemo } from "react";
import { Link } from "wouter";
import {
  useListLinks,
  getListLinksQueryKey,
  useListLinkTypes,
  getListLinkTypesQueryKey,
  useListObjectTypes,
  getListObjectTypesQueryKey,
  useListObjects,
  getListObjectsQueryKey,
  useCreateLink,
  useDeleteLink,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { SectionHeader, StatusBadge, ObjectTypeBadge, ConfirmDialog, LoadingState, EmptyState } from "@/components/shared";
import { useToast } from "@/hooks/use-toast";
import { useDebounce } from "@/hooks/use-debounce";
import {
  Plus, Search, ArrowRight, Trash2, AlertTriangle, ChevronRight, ChevronLeft,
  Link as LinkIcon, Filter, X,
} from "lucide-react";

const PAGE_SIZE = 50;

// ─── Object search combobox ─────────────────────────────────────────────────

function ObjectSearchSelect({
  value,
  onSelect,
  placeholder,
  allObjects,
}: {
  value: number | null;
  onSelect: (id: number, name: string, typeKey: string) => void;
  placeholder: string;
  allObjects: { id: number; name: string; typeKey: string; typeLabel?: string | null; typeColor?: string | null; status: string }[];
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const selected = allObjects.find((o) => o.id === value);
  const filtered = q
    ? allObjects.filter((o) => o.name.toLowerCase().includes(q.toLowerCase()) || o.typeKey.includes(q.toLowerCase()))
    : allObjects;

  return (
    <div className="relative">
      {selected && !open ? (
        <div
          className="flex items-center gap-2 h-8 px-3 rounded border border-border bg-background cursor-pointer hover:bg-muted/30 text-sm"
          onClick={() => setOpen(true)}
        >
          <ObjectTypeBadge typeKey={selected.typeKey} typeLabel={selected.typeLabel ?? undefined} color={selected.typeColor ?? undefined} />
          <span className="flex-1 truncate">{selected.name}</span>
          <X className="w-3 h-3 text-muted-foreground" onClick={(e) => { e.stopPropagation(); onSelect(0, "", ""); setQ(""); }} />
        </div>
      ) : (
        <Input
          autoFocus={open}
          className="h-8 text-xs"
          placeholder={placeholder}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
      )}
      {open && filtered.length > 0 && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-popover border border-border rounded shadow-xl">
          {filtered.slice(0, 30).map((obj) => (
            <div
              key={obj.id}
              className="flex items-center gap-2 px-3 py-2 hover:bg-muted/50 cursor-pointer text-xs"
              onMouseDown={() => { onSelect(obj.id, obj.name, obj.typeKey); setQ(""); setOpen(false); }}
            >
              <ObjectTypeBadge typeKey={obj.typeKey} typeLabel={obj.typeLabel ?? undefined} color={obj.typeColor ?? undefined} />
              <span className="flex-1 truncate font-medium">{obj.name}</span>
              <StatusBadge status={obj.status} />
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="px-3 py-3 text-xs text-muted-foreground">No matches</div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Create link drawer ──────────────────────────────────────────────────────

interface CreateLinkFormData {
  fromObjectId: number;
  toObjectId: number;
  linkTypeKey: string;
  strength: number;
  confidenceScore: number;
  description: string;
  sourceSystem: string;
}

function CreateLinkDrawer({
  open,
  onOpenChange,
  existingLinks,
  allObjects,
  linkTypes,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  existingLinks: { fromObjectId: number; toObjectId: number; linkTypeKey: string }[];
  allObjects: { id: number; name: string; typeKey: string; typeLabel?: string | null; typeColor?: string | null; status: string }[];
  linkTypes: { id: number; slug: string; name: string; fromObjectTypeSlug?: string | null; toObjectTypeSlug?: string | null }[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createMutation = useCreateLink();

  const [fromId, setFromId] = useState<number>(0);
  const [fromName, setFromName] = useState("");
  const [fromTypeKey, setFromTypeKey] = useState("");
  const [toId, setToId] = useState<number>(0);
  const [toName, setToName] = useState("");
  const [toTypeKey, setToTypeKey] = useState("");
  const [linkTypeKey, setLinkTypeKey] = useState("");
  const [strength, setStrength] = useState(100);
  const [confidence, setConfidence] = useState(100);
  const [description, setDescription] = useState("");
  const [sourceSystem, setSourceSystem] = useState("");

  const reset = () => {
    setFromId(0); setFromName(""); setFromTypeKey("");
    setToId(0); setToName(""); setToTypeKey("");
    setLinkTypeKey(""); setStrength(100); setConfidence(100);
    setDescription(""); setSourceSystem("");
  };

  const selectedLinkType = linkTypes.find((lt) => lt.slug === linkTypeKey);

  // Warnings
  const warnings: string[] = [];
  if (fromId && toId && fromId === toId) warnings.push("From and To objects are the same — self-links are usually incorrect.");
  if (confidence < 50) warnings.push(`Low confidence (${confidence}%) — consider reviewing before saving.`);
  if (fromId && toId && linkTypeKey) {
    const dup = existingLinks.find(
      (l) => l.fromObjectId === fromId && l.toObjectId === toId && l.linkTypeKey === linkTypeKey
    );
    if (dup) warnings.push("An identical relationship already exists between these objects.");
  }
  if (selectedLinkType?.fromObjectTypeSlug && fromTypeKey && selectedLinkType.fromObjectTypeSlug !== fromTypeKey) {
    warnings.push(`This link type expects a "${selectedLinkType.fromObjectTypeSlug}" as the source, but you selected a "${fromTypeKey}".`);
  }
  if (selectedLinkType?.toObjectTypeSlug && toTypeKey && selectedLinkType.toObjectTypeSlug !== toTypeKey) {
    warnings.push(`This link type expects a "${selectedLinkType.toObjectTypeSlug}" as the target, but you selected a "${toTypeKey}".`);
  }

  const canSubmit = fromId > 0 && toId > 0 && fromId !== toId && !!linkTypeKey;

  const handleSubmit = () => {
    if (!canSubmit) return;
    createMutation.mutate(
      { data: { fromObjectId: fromId, toObjectId: toId, linkTypeKey, strength, confidenceScore: confidence, description: description || undefined } },
      {
        onSuccess: () => {
          toast({ title: "Relationship created", description: `${fromName} → ${toName}` });
          queryClient.invalidateQueries();
          onOpenChange(false);
          reset();
        },
        onError: () => toast({ title: "Failed to create relationship", variant: "destructive" }),
      }
    );
  };

  return (
    <Sheet open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <SheetContent className="w-[520px] sm:max-w-[520px] overflow-y-auto bg-background border-border flex flex-col">
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="font-mono tracking-tight">New Relationship</SheetTitle>
        </SheetHeader>

        <div className="flex flex-col gap-5 py-4 flex-1">
          {/* From object */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">From Object *</Label>
            <ObjectSearchSelect
              value={fromId || null}
              onSelect={(id, name, typeKey) => { setFromId(id); setFromName(name); setFromTypeKey(typeKey); }}
              placeholder="Search objects…"
              allObjects={allObjects}
            />
          </div>

          {/* Link type */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Relationship Type *</Label>
            <Select value={linkTypeKey} onValueChange={setLinkTypeKey}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select type…" /></SelectTrigger>
              <SelectContent>
                {linkTypes.map((lt) => (
                  <SelectItem key={lt.slug} value={lt.slug} className="text-xs">
                    <div>
                      <span className="font-mono">{lt.name}</span>
                      {(lt.fromObjectTypeSlug || lt.toObjectTypeSlug) && (
                        <span className="text-muted-foreground ml-2 text-[10px]">
                          {lt.fromObjectTypeSlug ?? "any"} → {lt.toObjectTypeSlug ?? "any"}
                        </span>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* To object */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">To Object *</Label>
            <ObjectSearchSelect
              value={toId || null}
              onSelect={(id, name, typeKey) => { setToId(id); setToName(name); setToTypeKey(typeKey); }}
              placeholder="Search objects…"
              allObjects={allObjects}
            />
          </div>

          {/* Preview arrow */}
          {fromId > 0 && toId > 0 && linkTypeKey && (
            <div className="flex items-center gap-2 p-3 rounded border border-border bg-muted/20 text-xs">
              <span className="font-medium truncate max-w-[140px]">{fromName}</span>
              <div className="flex items-center gap-1 shrink-0">
                <div className="h-px w-8 bg-primary/50" />
                <Badge variant="outline" className="font-mono text-[9px] text-primary border-primary/30">{linkTypeKey}</Badge>
                <ArrowRight className="w-3.5 h-3.5 text-primary" />
              </div>
              <span className="font-medium truncate max-w-[140px]">{toName}</span>
            </div>
          )}

          {/* Warnings */}
          {warnings.length > 0 && (
            <div className="space-y-1.5">
              {warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 p-2.5 rounded border border-amber-500/30 bg-amber-500/5 text-xs text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  {w}
                </div>
              ))}
            </div>
          )}

          {/* Strength + Confidence */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Strength (0–100)</Label>
              <Input
                type="number" min={0} max={100} className="h-8 text-xs font-mono"
                value={strength} onChange={(e) => setStrength(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={`text-xs font-mono uppercase tracking-wider ${confidence < 50 ? "text-amber-400" : "text-muted-foreground"}`}>
                Confidence (0–100)
              </Label>
              <Input
                type="number" min={0} max={100} className={`h-8 text-xs font-mono ${confidence < 50 ? "border-amber-500/50" : ""}`}
                value={confidence} onChange={(e) => setConfidence(Number(e.target.value))}
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Description</Label>
            <Textarea
              className="text-sm min-h-[60px] resize-none"
              placeholder="Explain this relationship…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Source system */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Source System</Label>
            <Input className="h-8 text-xs font-mono" placeholder="e.g. SAP, Maximo…" value={sourceSystem} onChange={(e) => setSourceSystem(e.target.value)} />
          </div>
        </div>

        <SheetFooter className="border-t border-border pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!canSubmit || createMutation.isPending} onClick={handleSubmit}>
            {createMutation.isPending ? "Creating…" : "Create Relationship"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function Relationships() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [linkTypeFilter, setLinkTypeFilter] = useState("all");
  const [fromTypeFilter, setFromTypeFilter] = useState("all");
  const [toTypeFilter, setToTypeFilter] = useState("all");
  const [minConfidence, setMinConfidence] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; label: string } | null>(null);

  const { data: linkTypesRaw } = useListLinkTypes({ query: { queryKey: getListLinkTypesQueryKey() } });
  const { data: objectTypes } = useListObjectTypes({ query: { queryKey: getListObjectTypesQueryKey() } });
  const { data: allObjectsData } = useListObjects({ limit: 500 }, { query: { queryKey: getListObjectsQueryKey({ limit: 500 }) } });
  const { data: linksRaw, isLoading } = useListLinks({}, { query: { queryKey: getListLinksQueryKey({}) } });

  const deleteMutation = useDeleteLink();

  const linkTypes = linkTypesRaw ?? [];
  const allObjects = allObjectsData?.objects ?? [];
  const allLinks = Array.isArray(linksRaw) ? linksRaw : [];

  // Client-side filter + paginate
  const filtered = useMemo(() => {
    return allLinks.filter((l) => {
      if (linkTypeFilter !== "all" && l.linkTypeKey !== linkTypeFilter) return false;
      if (fromTypeFilter !== "all" && l.fromObject?.typeKey !== fromTypeFilter) return false;
      if (toTypeFilter !== "all" && l.toObject?.typeKey !== toTypeFilter) return false;
      if (minConfidence > 0 && (l.confidenceScore ?? 100) < minConfidence) return false;
      if (debouncedSearch) {
        const q = debouncedSearch.toLowerCase();
        if (
          !l.fromObject?.name?.toLowerCase().includes(q) &&
          !l.toObject?.name?.toLowerCase().includes(q) &&
          !l.linkTypeLabel?.toLowerCase().includes(q) &&
          !l.description?.toLowerCase().includes(q)
        ) return false;
      }
      return true;
    });
  }, [allLinks, linkTypeFilter, fromTypeFilter, toTypeFilter, minConfidence, debouncedSearch]);

  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const hasFilters = linkTypeFilter !== "all" || fromTypeFilter !== "all" || toTypeFilter !== "all" || minConfidence > 0 || !!debouncedSearch;

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate({ id: deleteTarget.id }, {
      onSuccess: () => {
        toast({ title: "Relationship deleted" });
        queryClient.invalidateQueries();
        setDeleteTarget(null);
      },
      onError: () => { toast({ title: "Delete failed", variant: "destructive" }); setDeleteTarget(null); },
    });
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Relationship Manager"
        subtitle={`${allLinks.length} relationships · ${filtered.length} matching`}
      >
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="w-3.5 h-3.5 mr-1.5" /> New Relationship
        </Button>
      </SectionHeader>

      {/* Filters */}
      <Card className="border-border">
        <CardContent className="p-3">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[160px] max-w-xs">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search objects, type, description…"
                className="pl-8 h-8 text-xs"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              />
            </div>

            <Select value={linkTypeFilter} onValueChange={(v) => { setLinkTypeFilter(v); setPage(0); }}>
              <SelectTrigger className="h-8 w-[160px] text-xs"><SelectValue placeholder="Rel Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">All Rel Types</SelectItem>
                {linkTypes.map((lt) => (
                  <SelectItem key={lt.slug} value={lt.slug} className="text-xs font-mono">{lt.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={fromTypeFilter} onValueChange={(v) => { setFromTypeFilter(v); setPage(0); }}>
              <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue placeholder="From Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">Any From Type</SelectItem>
                {objectTypes?.map((t) => (
                  <SelectItem key={t.slug} value={t.slug} className="text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color ?? "#64748b" }} />
                      {t.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={toTypeFilter} onValueChange={(v) => { setToTypeFilter(v); setPage(0); }}>
              <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue placeholder="To Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">Any To Type</SelectItem>
                {objectTypes?.map((t) => (
                  <SelectItem key={t.slug} value={t.slug} className="text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.color ?? "#64748b" }} />
                      {t.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono text-muted-foreground">Min conf:</span>
              <Input
                type="number" min={0} max={100} className="h-8 w-16 text-xs font-mono"
                value={minConfidence} onChange={(e) => { setMinConfidence(Number(e.target.value)); setPage(0); }}
              />
            </div>

            {hasFilters && (
              <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground"
                onClick={() => { setSearch(""); setLinkTypeFilter("all"); setFromTypeFilter("all"); setToTypeFilter("all"); setMinConfidence(0); setPage(0); }}>
                Clear
              </Button>
            )}
            <span className="ml-auto text-[10px] font-mono text-muted-foreground">{filtered.length} shown</span>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState rows={6} />
          ) : paginated.length === 0 ? (
            <EmptyState
              icon={<LinkIcon className="w-7 h-7" />}
              title={hasFilters ? "No relationships match" : "No relationships yet"}
              description={hasFilters ? "Try clearing your filters." : "Create the first relationship or seed demo data."}
            />
          ) : (
            <>
              <div className="hidden lg:grid grid-cols-[1.4fr_auto_1.4fr_auto_auto_auto_1.5fr_auto] gap-2 px-4 py-2 border-b border-border bg-muted/20">
                {["From Object", "", "Rel Type", "", "To Object", "Conf", "Description", ""].map((h, i) => (
                  <div key={i} className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{h}</div>
                ))}
              </div>

              <div className="divide-y divide-border">
                {paginated.map((link) => (
                  <div
                    key={link.id}
                    className="grid grid-cols-1 lg:grid-cols-[1.4fr_auto_1.4fr_auto_1.4fr_auto_1.5fr_auto] gap-2 px-4 py-2.5 hover:bg-white/2 transition-colors items-center group"
                  >
                    {/* From */}
                    <div className="min-w-0">
                      <Link href={`/entities/${link.fromObjectId}`} className="text-sm font-medium hover:underline hover:text-primary truncate block">
                        {link.fromObject?.name ?? `#${link.fromObjectId}`}
                      </Link>
                      {link.fromObject && (
                        <ObjectTypeBadge typeKey={link.fromObject.typeKey} typeLabel={link.fromObject.typeLabel} color={link.fromObject.typeColor} />
                      )}
                    </div>

                    {/* Arrow */}
                    <div className="flex flex-col items-center">
                      <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40" />
                    </div>

                    {/* Rel type */}
                    <div className="flex items-center">
                      <Badge variant="outline" className="font-mono text-[9px] uppercase text-primary border-primary/30">
                        {link.linkTypeLabel ?? link.linkTypeKey}
                      </Badge>
                    </div>

                    {/* Arrow */}
                    <div className="flex flex-col items-center">
                      <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/40" />
                    </div>

                    {/* To */}
                    <div className="min-w-0">
                      <Link href={`/entities/${link.toObjectId}`} className="text-sm font-medium hover:underline hover:text-primary truncate block">
                        {link.toObject?.name ?? `#${link.toObjectId}`}
                      </Link>
                      {link.toObject && (
                        <ObjectTypeBadge typeKey={link.toObject.typeKey} typeLabel={link.toObject.typeLabel} color={link.toObject.typeColor} />
                      )}
                    </div>

                    {/* Confidence */}
                    <div className="text-right">
                      <span className={`text-xs font-mono ${(link.confidenceScore ?? 100) < 50 ? "text-amber-400" : "text-muted-foreground"}`}>
                        {link.confidenceScore ?? 100}%
                      </span>
                    </div>

                    {/* Description */}
                    <div className="text-xs text-muted-foreground truncate">
                      {link.description ?? <span className="italic text-muted-foreground/40">—</span>}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity justify-end">
                      <Button
                        size="sm" variant="ghost"
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                        title="Delete"
                        onClick={() => setDeleteTarget({
                          id: link.id,
                          label: `${link.fromObject?.name ?? "#" + link.fromObjectId} → ${link.toObject?.name ?? "#" + link.toObjectId}`,
                        })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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
      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="w-3.5 h-3.5 mr-1" /> Previous
          </Button>
          <span className="text-xs font-mono text-muted-foreground">
            Page {page + 1} · {Math.ceil(filtered.length / PAGE_SIZE)} total
          </span>
          <Button variant="outline" size="sm" disabled={paginated.length < PAGE_SIZE} onClick={() => setPage((p) => p + 1)}>
            Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
          </Button>
        </div>
      )}

      {/* Create drawer */}
      <CreateLinkDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        existingLinks={allLinks.map((l) => ({ fromObjectId: l.fromObjectId, toObjectId: l.toObjectId, linkTypeKey: l.linkTypeKey }))}
        allObjects={allObjects.map((o) => ({ id: o.id, name: o.name, typeKey: o.typeKey, typeLabel: o.typeLabel, typeColor: o.typeColor, status: o.status }))}
        linkTypes={linkTypes.map((lt) => ({ id: lt.id, slug: lt.slug, name: lt.name, fromObjectTypeSlug: lt.fromObjectTypeSlug, toObjectTypeSlug: lt.toObjectTypeSlug }))}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete relationship?"
        description={`This permanently removes the "${deleteTarget?.label}" link. The objects themselves are not affected.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}
