import { useState, useRef } from "react";
import { useImportCsv, useSeedDemoData } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SectionHeader, StatusBadge } from "@/components/shared";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Database, Upload, FileText, CheckCircle2, XCircle } from "lucide-react";

export default function PipelinePage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedType, setSelectedType] = useState("machine");
  const [csvResult, setCsvResult] = useState<{ created: number; errors: string[]; importId: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const seedMutation = useSeedDemoData();
  const importMutation = useImportCsv();

  const handleSeed = () => {
    seedMutation.mutate(undefined, {
      onSuccess: (res) => {
        toast({
          title: "Demo environment initialized",
          description: `${res?.created ?? "—"} objects seeded across 21 types with 56 relationships.`,
        });
        queryClient.invalidateQueries();
      },
      onError: () => {
        toast({ title: "Seed failed", variant: "destructive" });
      },
    });
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const csvData = e.target?.result as string;
      importMutation.mutate(
        { data: { csvData, objectTypeKey: selectedType } },
        {
          onSuccess: (res) => {
            setCsvResult({ created: res.created, errors: res.errors ?? [], importId: res.importId });
            toast({ title: `Import complete — ${res.created} objects created` });
            queryClient.invalidateQueries();
          },
          onError: () => {
            toast({ title: "Import failed", variant: "destructive" });
          },
        }
      );
    };
    reader.readAsText(file);
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Data Pipeline Center"
        subtitle="Ingest objects via CSV import or seed the demo environment."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Demo seed */}
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="w-4 h-4 text-primary" />
              Initialize Demo Environment
            </CardTitle>
            <CardDescription className="text-xs">
              Populate with a complete automotive parts manufacturing scenario: 46 objects across 21 types, 56 relationships, realistic risk scores, and cascading incidents.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5 text-xs text-muted-foreground">
              {[
                "Facility · Work Centers · Machines · Processes",
                "Materials · Manufactured Parts · Purchased Components",
                "Suppliers · Customers · Production & Work Orders",
                "Risks · Incidents · Documents · Decisions",
              ].map((line) => (
                <div key={line} className="flex items-center gap-2">
                  <CheckCircle2 className="w-3 h-3 text-primary/60 shrink-0" />
                  <span>{line}</span>
                </div>
              ))}
            </div>

            <div className="flex items-start gap-2 p-2.5 bg-background/50 border border-primary/20 rounded text-xs text-muted-foreground">
              <AlertTriangle className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
              Seed is idempotent — existing data is not deleted.
            </div>

            <Button
              onClick={handleSeed}
              disabled={seedMutation.isPending}
              className="w-full font-mono font-bold"
              size="lg"
            >
              {seedMutation.isPending ? "INJECTING SCENARIO…" : "INITIALIZE DEMO DATA"}
            </Button>

            {seedMutation.isSuccess && (
              <div className="flex items-center gap-2 text-xs text-emerald-400 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5" /> Seed complete
              </div>
            )}
          </CardContent>
        </Card>

        {/* CSV import */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="w-4 h-4 text-muted-foreground" />
              CSV Bulk Import
            </CardTitle>
            <CardDescription className="text-xs">
              Import objects from a CSV file. First row must be a header. Required columns: <code className="font-mono bg-muted/50 px-1 rounded">name</code>. Optional: <code className="font-mono bg-muted/50 px-1 rounded">description</code>, <code className="font-mono bg-muted/50 px-1 rounded">status</code>, <code className="font-mono bg-muted/50 px-1 rounded">owner</code>, <code className="font-mono bg-muted/50 px-1 rounded">externalId</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Target Object Type</label>
              <Select value={selectedType} onValueChange={setSelectedType}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["machine", "process", "supplier", "material", "facility", "work_center", "employee", "risk", "incident"].map((t) => (
                    <SelectItem key={t} value={t} className="text-xs font-mono">{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
                dragOver ? "border-primary bg-primary/5" : "border-border hover:bg-muted/20"
              }`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const file = e.dataTransfer.files[0];
                if (file) handleFile(file);
              }}
            >
              <Upload className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm font-medium">Drop CSV or click to browse</p>
              <p className="text-xs text-muted-foreground mt-1 font-mono">max 50 MB · UTF-8</p>
              <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={onFileChange} />
            </div>

            <Button
              variant="outline"
              className="w-full"
              disabled={importMutation.isPending}
              onClick={() => fileRef.current?.click()}
            >
              {importMutation.isPending ? "Importing…" : "Select File & Import"}
            </Button>

            {csvResult && (
              <div className="p-3 bg-muted/30 border border-border rounded text-xs space-y-2">
                <div className="flex items-center gap-2 font-mono">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">{csvResult.created} objects created</span>
                  <Badge variant="outline" className="font-mono text-[9px]">import #{csvResult.importId}</Badge>
                </div>
                {csvResult.errors.length > 0 && (
                  <div className="space-y-1">
                    {csvResult.errors.slice(0, 5).map((err, i) => (
                      <div key={i} className="flex items-start gap-1.5 text-red-400">
                        <XCircle className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{err}</span>
                      </div>
                    ))}
                    {csvResult.errors.length > 5 && (
                      <p className="text-muted-foreground">…and {csvResult.errors.length - 5} more errors</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Format reference */}
      <Card>
        <CardHeader className="py-3 px-5 border-b border-border">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">CSV Format Reference</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <pre className="text-[11px] font-mono text-muted-foreground bg-muted/30 p-3 rounded border border-border overflow-x-auto leading-relaxed">
{`name,description,status,owner,externalId
"Hydraulic Press #3","Main stamping press","active","Plant Ops","HP-003"
"CMM Station B","Coordinate measuring machine","warning","Quality","CMM-B"`}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
