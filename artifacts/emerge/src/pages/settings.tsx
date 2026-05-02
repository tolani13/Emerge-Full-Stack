import { useState } from "react";
import {
  useListObjectTypes,
  getListObjectTypesQueryKey,
  useListLinkTypes,
  getListLinkTypesQueryKey,
  useSeedDemoData,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SectionHeader, LoadingState, ConfirmDialog } from "@/components/shared";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  Box,
  GitMerge,
  ArrowRight,
  RefreshCw,
  PlugZap,
  BrainCircuit,
  Download,
  Lock,
} from "lucide-react";

function OntologyTab() {
  const { data: objectTypes, isLoading: loadingObj } = useListObjectTypes({
    query: { queryKey: getListObjectTypesQueryKey() },
  });
  const { data: linkTypes, isLoading: loadingLinks } = useListLinkTypes({
    query: { queryKey: getListLinkTypesQueryKey() },
  });

  if (loadingObj || loadingLinks) return <LoadingState rows={4} />;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="py-3 px-5 border-b border-border">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
            Object Types ({objectTypes?.length ?? 0})
          </CardTitle>
          <CardDescription className="text-xs">DB-backed entity schemas registered in this environment.</CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {objectTypes?.map((t) => (
              <div key={t.slug} className="flex items-start gap-3 p-3 border border-border rounded-md bg-card hover:border-primary/30 transition-colors">
                <div className="w-3 h-3 rounded-full mt-1 shrink-0" style={{ backgroundColor: t.color ?? "#64748b" }} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold leading-tight">{t.name}</span>
                    <Badge variant="outline" className="font-mono text-[9px] shrink-0">{t.slug}</Badge>
                  </div>
                  {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}
                  {t.category && <p className="text-[10px] font-mono text-muted-foreground/60 mt-1">{t.category}</p>}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-3 px-5 border-b border-border">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">
            Link Types ({linkTypes?.length ?? 0})
          </CardTitle>
          <CardDescription className="text-xs">Permitted relationship vectors between ontology objects.</CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {linkTypes?.map((t) => (
              <div key={t.slug} className="p-3 border border-border rounded-md bg-card hover:border-primary/30 transition-colors">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-sm font-semibold">{t.name}</span>
                  <Badge variant="outline" className="font-mono text-[9px] text-primary border-primary/20 shrink-0">{t.slug}</Badge>
                </div>
                {t.description && <p className="text-xs text-muted-foreground mb-2">{t.description}</p>}
                <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground bg-muted/30 rounded px-2 py-1.5">
                  <span className="text-muted-foreground/60">FROM</span>
                  {t.fromObjectTypeSlug
                    ? <Badge variant="secondary" className="font-mono text-[9px] py-0">{t.fromObjectTypeSlug}</Badge>
                    : <span className="italic">any</span>}
                  <ArrowRight className="w-3 h-3 shrink-0" />
                  {t.toObjectTypeSlug
                    ? <Badge variant="secondary" className="font-mono text-[9px] py-0">{t.toObjectTypeSlug}</Badge>
                    : <span className="italic">any</span>}
                </div>
                <div className="mt-1.5 text-[9px] font-mono text-muted-foreground/40 uppercase">
                  {t.isDirectional ? "directed" : "undirected"} · {t.cardinality ?? "many-to-many"}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function PlaceholderCard({
  icon: Icon,
  title,
  description,
  badgeLabel,
  children,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  badgeLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="border-border">
      <CardHeader className="pb-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-md bg-muted/50 text-muted-foreground shrink-0">
            <Icon className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm">{title}</CardTitle>
              {badgeLabel && (
                <Badge variant="secondary" className="font-mono text-[9px] uppercase">{badgeLabel}</Badge>
              )}
            </div>
            <CardDescription className="text-xs mt-1">{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      {children && (
        <CardContent className="pt-0">
          {children}
        </CardContent>
      )}
    </Card>
  );
}

function SystemTab() {
  const [confirmSeed, setConfirmSeed] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const seedMutation = useSeedDemoData();

  const handleSeed = () => {
    seedMutation.mutate(undefined, {
      onSuccess: (res) => {
        toast({
          title: "Demo data refreshed",
          description: `${res?.created ?? "—"} objects seeded.`,
        });
        queryClient.invalidateQueries();
        setConfirmSeed(false);
      },
      onError: () => {
        toast({ title: "Seed failed", variant: "destructive" });
        setConfirmSeed(false);
      },
    });
  };

  return (
    <div className="space-y-4">
      <PlaceholderCard
        icon={RefreshCw}
        title="Demo Reset"
        description="Re-seed the environment with the full automotive manufacturing scenario. This does not delete existing data — it adds/overwrites the standard demo objects."
      >
        <Button
          size="sm"
          variant="outline"
          className="font-mono"
          onClick={() => setConfirmSeed(true)}
          disabled={seedMutation.isPending}
        >
          {seedMutation.isPending ? "Seeding…" : "Re-seed Demo Data"}
        </Button>
        <ConfirmDialog
          open={confirmSeed}
          onOpenChange={setConfirmSeed}
          title="Re-seed demo data?"
          description="This will inject the full Apex Automotive manufacturing scenario (46 objects, 56 relationships) into the active environment. Existing data is not deleted."
          confirmLabel="Seed"
          onConfirm={handleSeed}
        />
      </PlaceholderCard>

      <PlaceholderCard
        icon={PlugZap}
        title="Data Source Connectors"
        description="Connect to external manufacturing systems: ERP (SAP / Oracle), MES, CMMS, SCADA, and CSV feeds. Connectors map source records to ontology objects via configurable field mappings."
        badgeLabel="coming soon"
      >
        <div className="flex flex-wrap gap-2">
          {["SAP S/4HANA", "Oracle ERP", "Siemens MES", "Maximo CMMS", "REST API", "CSV / SFTP"].map((src) => (
            <div key={src} className="flex items-center gap-1.5 px-2.5 py-1 border border-border rounded text-[10px] font-mono text-muted-foreground">
              <Lock className="w-2.5 h-2.5" />
              {src}
            </div>
          ))}
        </div>
      </PlaceholderCard>

      <PlaceholderCard
        icon={BrainCircuit}
        title="AI Integration"
        description="Augment risk detection and gap analysis with LLM-based reasoning. Configure model provider, API key, temperature, and which risk functions to augment. All AI suggestions are flagged as non-deterministic and require human review."
        badgeLabel="coming soon"
      >
        <div className="space-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2 p-2 bg-muted/30 rounded border border-border/50 font-mono">
            <Lock className="w-3 h-3" /> Provider: not configured
          </div>
          <p className="text-[10px] leading-relaxed">
            When configured, AI analysis will be clearly labeled as AI-assisted and distinguished from deterministic rule outputs.
          </p>
        </div>
      </PlaceholderCard>

      <PlaceholderCard
        icon={Download}
        title="Export"
        description="Export the full knowledge graph or filtered subsets as JSON, CSV, or GraphML for external analysis, backup, or migration."
        badgeLabel="coming soon"
      >
        <div className="flex gap-2">
          {["JSON", "CSV", "GraphML", "XLSX"].map((fmt) => (
            <Button key={fmt} size="sm" variant="outline" className="font-mono text-[10px] h-7" disabled>
              {fmt}
            </Button>
          ))}
        </div>
      </PlaceholderCard>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings"
        subtitle="Platform configuration, ontology schema, and system integrations."
      />

      <Tabs defaultValue="ontology">
        <TabsList className="h-8">
          <TabsTrigger value="ontology" className="text-xs">
            <Box className="w-3.5 h-3.5 mr-1.5" />
            Ontology Schema
          </TabsTrigger>
          <TabsTrigger value="system" className="text-xs">
            <GitMerge className="w-3.5 h-3.5 mr-1.5" />
            System
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ontology" className="mt-4">
          <OntologyTab />
        </TabsContent>

        <TabsContent value="system" className="mt-4">
          <SystemTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
