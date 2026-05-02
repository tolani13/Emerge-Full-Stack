import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  useCreateObject,
  useUpdateObject,
  useListObjectTypes,
  getListObjectTypesQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { X, Plus } from "lucide-react";

interface ObjectFormProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: "create" | "edit";
  initial?: Partial<{
    id: number;
    typeKey: string;
    name: string;
    description: string;
    status: string;
    lifecycleState: string;
    priority: string | null;
    owner: string;
    location: string;
    externalId: string;
    sourceSystem: string;
    confidenceScore: number;
    riskScore: number;
    tagsJson: string[];
    propertiesJson: Record<string, unknown>;
  }>;
  onSuccess?: (id: number) => void;
}

const STATUS_OPTIONS = ["active", "warning", "critical", "down", "blocked", "delayed", "inactive", "archived"];
const LIFECYCLE_OPTIONS = ["active", "design", "commissioning", "maintenance", "decommissioned", "archived"];
const PRIORITY_OPTIONS = ["critical", "high", "medium", "low"];

export function ObjectFormDrawer({ open, onOpenChange, mode, initial, onSuccess }: ObjectFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: types } = useListObjectTypes({ query: { queryKey: getListObjectTypesQueryKey() } });

  const createMutation = useCreateObject();
  const updateMutation = useUpdateObject();

  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>(initial?.tagsJson ?? []);
  const [propInput, setPropInput] = useState("");
  const [propValueInput, setPropValueInput] = useState("");
  const [properties, setProperties] = useState<Record<string, unknown>>(initial?.propertiesJson ?? {});

  const { register, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm({
    defaultValues: {
      typeKey: initial?.typeKey ?? "",
      name: initial?.name ?? "",
      description: initial?.description ?? "",
      status: initial?.status ?? "active",
      lifecycleState: initial?.lifecycleState ?? "active",
      priority: initial?.priority ?? "",
      owner: initial?.owner ?? "",
      location: initial?.location ?? "",
      externalId: initial?.externalId ?? "",
      sourceSystem: initial?.sourceSystem ?? "",
      confidenceScore: initial?.confidenceScore ?? 100,
      riskScore: initial?.riskScore ?? 0,
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        typeKey: initial?.typeKey ?? "",
        name: initial?.name ?? "",
        description: initial?.description ?? "",
        status: initial?.status ?? "active",
        lifecycleState: initial?.lifecycleState ?? "active",
        priority: initial?.priority ?? "",
        owner: initial?.owner ?? "",
        location: initial?.location ?? "",
        externalId: initial?.externalId ?? "",
        sourceSystem: initial?.sourceSystem ?? "",
        confidenceScore: initial?.confidenceScore ?? 100,
        riskScore: initial?.riskScore ?? 0,
      });
      setTags(initial?.tagsJson ?? []);
      setProperties(initial?.propertiesJson ?? {});
    }
  }, [open, initial]);

  const addTag = () => {
    const t = tagInput.trim().toLowerCase().replace(/\s+/g, "-");
    if (t && !tags.includes(t)) setTags((prev) => [...prev, t]);
    setTagInput("");
  };

  const addProperty = () => {
    const key = propInput.trim();
    if (!key) return;
    setProperties((prev) => ({ ...prev, [key]: propValueInput.trim() }));
    setPropInput("");
    setPropValueInput("");
  };

  const onSubmit = handleSubmit((values) => {
    const payload = {
      ...values,
      priority: values.priority || undefined,
      tagsJson: tags,
      propertiesJson: properties,
      confidenceScore: Number(values.confidenceScore),
      riskScore: Number(values.riskScore),
    };

    if (mode === "create") {
      createMutation.mutate({ data: payload as Parameters<typeof createMutation.mutate>[0]["data"] }, {
        onSuccess: (res) => {
          toast({ title: "Entity created", description: res.name });
          queryClient.invalidateQueries();
          onOpenChange(false);
          if (onSuccess && res.id) onSuccess(res.id);
        },
        onError: () => toast({ title: "Failed to create entity", variant: "destructive" }),
      });
    } else {
      const id = initial?.id;
      if (!id) return;
      const { typeKey: _k, ...rest } = payload;
      updateMutation.mutate({ id, data: rest }, {
        onSuccess: (res) => {
          toast({ title: "Entity updated", description: res.name });
          queryClient.invalidateQueries();
          onOpenChange(false);
        },
        onError: () => toast({ title: "Failed to update entity", variant: "destructive" }),
      });
    }
  });

  const isPending = createMutation.isPending || updateMutation.isPending;
  const watchedTypeKey = watch("typeKey");
  const watchedStatus = watch("status");
  const watchedLifecycle = watch("lifecycleState");
  const watchedPriority = watch("priority");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[540px] sm:max-w-[540px] overflow-y-auto bg-background border-border flex flex-col">
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="font-mono tracking-tight">
            {mode === "create" ? "New Entity" : `Edit · ${initial?.name ?? "Entity"}`}
          </SheetTitle>
        </SheetHeader>

        <form onSubmit={onSubmit} className="flex flex-col gap-5 flex-1 py-4">
          {/* Type */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Object Type *</Label>
            <Select
              value={watchedTypeKey}
              onValueChange={(v) => setValue("typeKey", v)}
              disabled={mode === "edit"}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select type…" />
              </SelectTrigger>
              <SelectContent>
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
            {!watchedTypeKey && <p className="text-[10px] text-destructive">Required</p>}
          </div>

          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Name *</Label>
            <Input id="name" className="h-8 text-sm" {...register("name", { required: true })} />
            {errors.name && <p className="text-[10px] text-destructive">Required</p>}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Description</Label>
            <Textarea id="description" className="text-sm min-h-[72px] resize-none" {...register("description")} />
          </div>

          {/* Status + Lifecycle */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Status</Label>
              <Select value={watchedStatus} onValueChange={(v) => setValue("status", v)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s} className="text-xs font-mono">{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Lifecycle State</Label>
              <Select value={watchedLifecycle} onValueChange={(v) => setValue("lifecycleState", v)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LIFECYCLE_OPTIONS.map((s) => <SelectItem key={s} value={s} className="text-xs font-mono">{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Priority + Owner */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Priority</Label>
              <Select value={watchedPriority} onValueChange={(v) => setValue("priority", v)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="" className="text-xs">None</SelectItem>
                  {PRIORITY_OPTIONS.map((p) => <SelectItem key={p} value={p} className="text-xs font-mono">{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="owner" className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Owner</Label>
              <Input id="owner" className="h-8 text-sm" {...register("owner")} />
            </div>
          </div>

          {/* Location + ExternalId */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="location" className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Location</Label>
              <Input id="location" className="h-8 text-sm" {...register("location")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="externalId" className="text-xs font-mono uppercase tracking-wider text-muted-foreground">External ID</Label>
              <Input id="externalId" className="h-8 text-sm font-mono" {...register("externalId")} />
            </div>
          </div>

          {/* Source + Confidence */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sourceSystem" className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Source System</Label>
              <Input id="sourceSystem" className="h-8 text-sm font-mono" {...register("sourceSystem")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confidenceScore" className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Confidence (0–100)</Label>
              <Input id="confidenceScore" type="number" min={0} max={100} className="h-8 text-sm font-mono" {...register("confidenceScore")} />
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Tags</Label>
            <div className="flex gap-2">
              <Input
                className="h-8 text-sm flex-1 font-mono"
                placeholder="add-tag"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); }}}
              />
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={addTag}>
                <Plus className="w-3.5 h-3.5" />
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="font-mono text-[10px] gap-1 pr-1">
                    {tag}
                    <button type="button" onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}>
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Properties */}
          <div className="space-y-1.5">
            <Label className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Properties (key / value)</Label>
            <div className="flex gap-2">
              <Input
                className="h-8 text-xs font-mono flex-1"
                placeholder="key"
                value={propInput}
                onChange={(e) => setPropInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addProperty(); }}}
              />
              <Input
                className="h-8 text-xs flex-1"
                placeholder="value"
                value={propValueInput}
                onChange={(e) => setPropValueInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addProperty(); }}}
              />
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={addProperty}>
                <Plus className="w-3.5 h-3.5" />
              </Button>
            </div>
            {Object.keys(properties).length > 0 && (
              <div className="mt-1.5 border border-border rounded divide-y divide-border">
                {Object.entries(properties).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between px-2.5 py-1.5 text-xs font-mono">
                    <span className="text-muted-foreground">{k}</span>
                    <div className="flex items-center gap-2">
                      <span>{String(v)}</span>
                      <button type="button" onClick={() => setProperties((prev) => { const n = { ...prev }; delete n[k]; return n; })}>
                        <X className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <SheetFooter className="border-t border-border pt-4 mt-auto">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? (mode === "create" ? "Creating…" : "Saving…") : (mode === "create" ? "Create Entity" : "Save Changes")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
