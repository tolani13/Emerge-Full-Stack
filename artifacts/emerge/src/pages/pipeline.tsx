import { useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useSeedDemoData,
  useImportEntities,
  useImportRelationships,
  useListImportHistory,
  useGetImportRows,
  getListImportHistoryQueryKey,
  getGetImportRowsQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { SectionHeader } from "@/components/shared";
import { useToast } from "@/hooks/use-toast";
import {
  Database, Upload, FileText, CheckCircle2, XCircle, AlertTriangle,
  ChevronRight, History, Download, Copy, Eye, Send, RefreshCw,
  ArrowRight, Info, LayoutGrid, Link as LinkIcon, Layers,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface PreviewRow {
  rowNumber: number;
  status: "valid" | "invalid";
  summary: string;
  errors: string[];
  data?: Record<string, unknown>;
}

interface PreviewResult {
  preview: boolean;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  message: string;
  importId?: number;
  rows: PreviewRow[];
}

// ─── Status badge ─────────────────────────────────────────────────────────────

function ImportStatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    completed: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    partial: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    failed: "bg-red-500/10 text-red-400 border-red-500/20",
    processing: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    pending: "bg-slate-500/10 text-slate-400 border-slate-500/20",
    seed: "bg-violet-500/10 text-violet-400 border-violet-500/20",
  };
  return (
    <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${colors[status] ?? colors.pending}`}>
      {status}
    </span>
  );
}

// ─── Preview table ────────────────────────────────────────────────────────────

function PreviewTable({
  result,
  onCommit,
  isCommitting,
}: {
  result: PreviewResult;
  onCommit: () => void;
  isCommitting: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const displayed = showAll ? result.rows : result.rows.slice(0, 30);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 flex-wrap p-3 rounded border border-border bg-muted/10">
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-mono text-emerald-400">{result.validCount} valid</span>
        </div>
        {result.invalidCount > 0 && (
          <div className="flex items-center gap-1.5">
            <XCircle className="w-4 h-4 text-red-400" />
            <span className="text-sm font-mono text-red-400">{result.invalidCount} errors</span>
          </div>
        )}
        <span className="text-xs text-muted-foreground">{result.totalRows} total rows</span>
        <div className="ml-auto flex gap-2 items-center">
          {result.preview && result.validCount > 0 && (
            <Button size="sm" onClick={onCommit} disabled={isCommitting} className="h-7 text-xs font-mono">
              <Send className="w-3 h-3 mr-1.5" />
              {isCommitting ? "Committing…" : `Commit ${result.validCount} rows`}
            </Button>
          )}
          {!result.preview && result.importId && (
            <Badge variant="outline" className="font-mono text-[9px]">Import #{result.importId}</Badge>
          )}
        </div>
      </div>

      <div className="border border-border rounded overflow-hidden">
        <div className="grid grid-cols-[40px_1fr_32px] gap-0 bg-muted/20 px-3 py-1.5 border-b border-border">
          <div className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">Row</div>
          <div className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">Summary / Errors</div>
          <div className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">OK</div>
        </div>
        <div className="divide-y divide-border max-h-72 overflow-y-auto">
          {displayed.map((row) => (
            <div
              key={row.rowNumber}
              className={`grid grid-cols-[40px_1fr_32px] gap-2 px-3 py-2 items-start text-xs ${
                row.status === "invalid" ? "bg-red-950/10" : ""
              }`}
            >
              <span className="font-mono text-muted-foreground">{row.rowNumber}</span>
              <div className="min-w-0">
                <div className="font-medium truncate">{row.summary}</div>
                {row.errors.length > 0 && (
                  <div className="mt-1 space-y-0.5">
                    {row.errors.map((e, i) => (
                      <div key={i} className="flex items-start gap-1.5 text-red-400 text-[10px]">
                        <XCircle className="w-3 h-3 shrink-0 mt-0.5" />{e}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-center pt-0.5">
                {row.status === "valid"
                  ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  : <XCircle className="w-3.5 h-3.5 text-red-400" />}
              </div>
            </div>
          ))}
          {!showAll && result.rows.length > 30 && (
            <div className="px-3 py-2 text-center">
              <Button variant="ghost" size="sm" className="text-xs text-muted-foreground h-6" onClick={() => setShowAll(true)}>
                Show {result.rows.length - 30} more rows
              </Button>
            </div>
          )}
        </div>
      </div>

      {!result.preview && (
        <div className={`flex items-center gap-2 text-xs font-mono ${result.invalidCount === 0 ? "text-emerald-400" : "text-amber-400"}`}>
          <CheckCircle2 className="w-3.5 h-3.5" />
          {result.message}
        </div>
      )}
    </div>
  );
}

// ─── CSV upload zone ──────────────────────────────────────────────────────────

function CsvUploadZone({
  onCsvReady,
  loading,
}: {
  onCsvReady: (csv: string) => void;
  loading: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasted, setPasted] = useState("");

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => onCsvReady(e.target?.result as string);
    reader.readAsText(file);
  };

  if (pasteMode) {
    return (
      <div className="space-y-2">
        <Textarea
          className="font-mono text-xs min-h-[140px] resize-none"
          placeholder="Paste CSV here (include header row)…"
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
        />
        <div className="flex gap-2">
          <Button
            size="sm" className="h-7 text-xs"
            disabled={!pasted.trim() || loading}
            onClick={() => onCsvReady(pasted)}
          >
            <Eye className="w-3 h-3 mr-1.5" /> Preview
          </Button>
          <Button
            size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground"
            onClick={() => { setPasteMode(false); setPasted(""); }}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
          dragOver ? "border-primary bg-primary/5" : "border-border hover:bg-muted/20"
        }`}
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault(); setDragOver(false);
          const file = e.dataTransfer.files[0];
          if (file) readFile(file);
        }}
      >
        <Upload className="w-6 h-6 text-muted-foreground mx-auto mb-2" />
        <p className="text-sm font-medium">Drop CSV or click to browse</p>
        <p className="text-xs text-muted-foreground mt-1">UTF-8 · First row must be a header</p>
        <input
          ref={fileRef} type="file" accept=".csv,.txt" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); }}
        />
      </div>
      <Button size="sm" variant="outline" className="w-full h-7 text-xs" onClick={() => setPasteMode(true)}>
        <Copy className="w-3 h-3 mr-1.5" /> Paste CSV text instead
      </Button>
    </div>
  );
}

// ─── Templates data ───────────────────────────────────────────────────────────

const ENTITY_TEMPLATES = [
  {
    id: "facilities",
    label: "Facilities & Work Centers",
    icon: "🏭",
    csv: `object_type,external_id,name,description,status,priority,owner,location,confidence_score,tags,properties_json
facility,FAC-002,Chicago Stamping Plant,Secondary stamping and body panel facility,active,high,Dave Kim,Chicago IL,100,stamping|body|tier1,{"capacity":800}
work_center,WC-010,Paint Shop A,Automated paint application cell,active,medium,Maria Lopez,Chicago - Bay 1,100,paint|finishing,{"shiftPattern":"2-shift"}
work_center,WC-011,Final Assembly A,Vehicle final assembly line,critical,high,James Park,Chicago - Bay 4,95,assembly|final,{"utilization":88}`,
  },
  {
    id: "machines",
    label: "Machines",
    icon: "⚙️",
    csv: `object_type,external_id,name,description,status,priority,owner,location,confidence_score,tags,properties_json
machine,MCH-010,Kuka KR 210 Welding Bot,6-axis robotic welder for door panels,active,high,Maintenance,Chicago Bay 1,100,welding|robot|kuka,{"model":"KR210 R2700","yearInstalled":2021}
machine,MCH-011,Fanuc CNC Lathe 5,CNC turning center for shaft components,warning,medium,CNC Team,Chicago Bay 3,100,cnc|lathe|fanuc,{"spindleSpeed":4000}
machine,MCH-012,ABB IRB 6700 Painter,Robotic paint applicator,active,high,Paint Team,Chicago Bay 2,100,paint|robot|abb,{}`,
  },
  {
    id: "suppliers",
    label: "Suppliers & Materials",
    icon: "📦",
    csv: `object_type,external_id,name,description,status,priority,owner,location,confidence_score,tags,properties_json
supplier,SUP-010,Novelis Inc,Aluminum sheet supplier for body panels,active,high,Procurement,Atlanta GA,100,aluminum|tier1|approved,{"annualVolume":5000,"leadTimeDays":21}
supplier,SUP-011,Benteler Automotive,Steel tube and structural components,active,medium,Procurement,Fort Worth TX,100,steel|structural|tier1,{"leadTimeDays":14}
material,MAT-010,AA6082 Aluminum Sheet,High-strength aluminum alloy for body panels,active,,,Chicago,100,aluminum|body,{"thickness":"1.5mm"}
material,MAT-011,HSLA Steel Tube,High-strength low-alloy steel structural tube,active,,,Detroit,100,steel|structural,{"grade":"HSLA350"}`,
  },
  {
    id: "parts",
    label: "Parts & Routings",
    icon: "🔩",
    csv: `object_type,external_id,name,description,status,priority,owner,location,confidence_score,tags,properties_json
manufactured_part,PART-010,Front Door Inner Panel,Stamped aluminum inner door structure,active,high,Engineering,Chicago,100,door|body|aluminum,{"partNumber":"FD-IP-001","weight":"4.2kg"}
manufactured_part,PART-011,Roof Rail Assembly,Structural roof rail welded assembly,active,medium,Engineering,Detroit,100,structural|roof|welded,{"partNumber":"RR-ASM-002"}
process,PROC-010,Aluminum Door Stamping,Progressive die stamping for aluminum door panels,active,high,Process Eng,Chicago Bay 1,100,stamping|aluminum,{"cycleTimeSec":45}`,
  },
  {
    id: "orders",
    label: "Production & Work Orders",
    icon: "📋",
    csv: `object_type,external_id,name,description,status,priority,owner,location,confidence_score,tags,properties_json
production_order,PO-2025-001,Chicago Q2 Body Run,Q2 body panel production run Chicago,active,high,Production,Chicago,100,q2|body,{"targetUnits":2400}
work_order,WO-2025-010,Door Panel WO,Work order for front door panel batch,active,medium,Production,Chicago Bay 1,100,door|batch,{"batchSize":200}
work_order,WO-2025-011,Roof Rail WO,Work order for roof rail assemblies,blocked,high,Production,Detroit,95,structural|blocked,{}`,
  },
  {
    id: "risks",
    label: "Risks & Incidents",
    icon: "⚠️",
    csv: `object_type,external_id,name,description,status,priority,owner,location,confidence_score,tags,properties_json
risk,RSK-010,Chicago Robot Maintenance Overdue,Kuka robot maintenance 30 days overdue,warning,high,Maintenance,Chicago Bay 1,95,maintenance|robot,{"daysOverdue":30}
risk,RSK-011,Novelis Lead Time Increase,Supplier increased lead time from 21 to 35 days,critical,critical,Procurement,Supply Chain,100,supply|leadtime,{}
incident,INC-010,Paint Robot Calibration Fault,ABB painter lost calibration causing defects,critical,high,Paint Team,Chicago Bay 2,100,paint|calibration,{"defectRate":"8%"}`,
  },
];

const RELATIONSHIP_TEMPLATE = {
  id: "relationships",
  label: "Relationships",
  icon: "🔗",
  csv: `from_external_id,relationship_type,to_external_id,description,strength,confidence_score,source_system,properties_json
MCH-010,located_in,WC-010,Kuka welder is in Paint Shop A,100,100,,{}
SUP-010,supplies_to,MAT-010,Novelis supplies AA6082 aluminum,100,100,SAP,{}
RSK-011,risks,SUP-010,Lead time increase risk at Novelis,90,95,,{}
WO-2025-010,routes_through,WC-010,Door WO routes through Paint Shop A,100,100,,{}`,
};

function copyText(text: string, toast: (o: { title: string }) => void) {
  navigator.clipboard.writeText(text).then(() => toast({ title: "Copied to clipboard" }));
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ─── 1. Overview tab ─────────────────────────────────────────────────────────

function OverviewTab({ onTabChange }: { onTabChange: (tab: string) => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const seedMutation = useSeedDemoData();

  const handleSeed = () => {
    seedMutation.mutate(undefined, {
      onSuccess: (res) => {
        toast({ title: "Demo environment initialized", description: `${res?.created ?? "—"} objects seeded with 56 relationships.` });
        queryClient.invalidateQueries();
      },
      onError: () => toast({ title: "Seed failed", variant: "destructive" }),
    });
  };

  return (
    <div className="space-y-5">
      {/* Data flow diagram */}
      <Card>
        <CardHeader className="pb-3 border-b border-border">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">How the Pipeline Works</CardTitle>
        </CardHeader>
        <CardContent className="p-5">
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { icon: <Upload className="w-4 h-4" />, label: "Raw CSV Data", sub: "Upload or paste a CSV file" },
              { icon: <CheckCircle2 className="w-4 h-4" />, label: "Validation", sub: "Every row checked against schema rules" },
              { icon: <Eye className="w-4 h-4" />, label: "Preview", sub: "Review valid/invalid rows before commit" },
              { icon: <Database className="w-4 h-4" />, label: "Ontology Objects", sub: "Valid rows become graph nodes or links" },
              { icon: <LayoutGrid className="w-4 h-4" />, label: "Graph · Risk · Dashboards", sub: "All surfaces update instantly" },
            ].map((step, i, arr) => (
              <div key={i} className="flex items-center gap-2">
                <div className="flex flex-col items-center p-3 rounded border border-border bg-muted/10 w-36 text-center">
                  <div className="text-primary mb-1">{step.icon}</div>
                  <div className="text-xs font-medium">{step.label}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{step.sub}</div>
                </div>
                {i < arr.length - 1 && <ArrowRight className="w-4 h-4 text-muted-foreground/40 shrink-0" />}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Demo seed */}
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <RefreshCw className="w-4 h-4 text-primary" /> Reset to Demo Scenario
            </CardTitle>
            <CardDescription className="text-xs">
              Reload the full Apex Metal Works scenario — laser cutter down, blocked order, supplier gap, and 2 pending decisions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5 text-xs text-muted-foreground">
              {[
                "1 machine DOWN · 1 order BLOCKED",
                "Critical risk → urgent customer order",
                "Supplier dependency gap (single source)",
                "2 workflow actions awaiting approval",
              ].map((l) => (
                <div key={l} className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-primary/60 shrink-0" />{l}
                </div>
              ))}
            </div>
            <div className="flex items-start gap-1.5 p-2 bg-background/50 border border-primary/20 rounded text-[10px] text-muted-foreground">
              <Info className="w-3 h-3 shrink-0 mt-0.5 text-primary" /> Wipes and reloads all demo data. Use anytime to restore the scenario.
            </div>
            <Button onClick={handleSeed} disabled={seedMutation.isPending} className="w-full font-mono font-bold" size="lg">
              {seedMutation.isPending ? "RESETTING DEMO…" : "RESET TO DEMO SCENARIO"}
            </Button>
            {seedMutation.isSuccess && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5" /> Demo reset — navigate to Dashboard or Entity Registry
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick navigation */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Import Your Own Data</CardTitle>
            <CardDescription className="text-xs">Upload CSV files of entities or relationships.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {[
              { tab: "entities", icon: <Layers className="w-4 h-4" />, label: "Entity CSV Import", desc: "Objects: facilities, machines, suppliers, risks, orders…" },
              { tab: "relationships", icon: <LinkIcon className="w-4 h-4" />, label: "Relationship CSV Import", desc: "Links between objects using their external IDs" },
              { tab: "templates", icon: <FileText className="w-4 h-4" />, label: "Sample Templates", desc: "Download ready-to-fill CSV templates for all object types" },
              { tab: "history", icon: <History className="w-4 h-4" />, label: "Import History", desc: "Review all past imports with row-level validation detail" },
            ].map(({ tab, icon, label, desc }) => (
              <button
                key={tab}
                className="w-full flex items-center gap-3 p-2.5 rounded border border-border hover:bg-muted/30 transition-colors text-left"
                onClick={() => onTabChange(tab)}
              >
                <div className="text-muted-foreground shrink-0">{icon}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{label}</div>
                  <div className="text-[10px] text-muted-foreground">{desc}</div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ─── 2. Entity import tab ─────────────────────────────────────────────────────

function EntityImportTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const importMutation = useImportEntities();
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [rawCsv, setRawCsv] = useState("");
  const [committed, setCommitted] = useState(false);

  const handleCsv = useCallback((csv: string) => {
    setRawCsv(csv);
    setCommitted(false);
    importMutation.mutate(
      { data: { csvData: csv, preview: true } },
      {
        onSuccess: (res) => {
          setPreview(res as unknown as PreviewResult);
          toast({ title: (res as unknown as PreviewResult).message });
        },
        onError: () => toast({ title: "Preview failed", variant: "destructive" }),
      }
    );
  }, []);

  const handleCommit = () => {
    importMutation.mutate(
      { data: { csvData: rawCsv, preview: false } },
      {
        onSuccess: (res) => {
          setPreview(res as unknown as PreviewResult);
          setCommitted(true);
          toast({ title: (res as unknown as PreviewResult).message });
          queryClient.invalidateQueries();
        },
        onError: () => toast({ title: "Commit failed", variant: "destructive" }),
      }
    );
  };

  return (
    <div className="space-y-5">
      {/* Column reference */}
      <Card>
        <CardHeader className="pb-2 border-b border-border">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Expected Columns</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-1.5 text-xs">
            {[
              { col: "object_type", req: true, note: "facility, machine, risk, supplier…" },
              { col: "name", req: true, note: "Display name" },
              { col: "external_id", req: false, note: "Your system ID (used for relationship imports)" },
              { col: "description", req: false, note: "" },
              { col: "status", req: false, note: "active | warning | critical | down | blocked | delayed" },
              { col: "lifecycle_state", req: false, note: "active | proposed | approved | deprecated | archived" },
              { col: "priority", req: false, note: "low | medium | high | critical" },
              { col: "owner", req: false, note: "Person or team name" },
              { col: "location", req: false, note: "Facility or location string" },
              { col: "source_system", req: false, note: "SAP, Maximo, manual…" },
              { col: "confidence_score", req: false, note: "0–100 (default 100)" },
              { col: "tags", req: false, note: "Pipe-separated: tag1|tag2|tag3" },
              { col: "properties_json", req: false, note: "Valid JSON object of extra fields" },
            ].map(({ col, req, note }) => (
              <div key={col} className="flex items-baseline gap-1.5 flex-wrap">
                <code className="font-mono text-[10px] text-primary whitespace-nowrap">{col}</code>
                {req && <span className="text-red-400 text-[9px]">*required</span>}
                {note && <span className="text-muted-foreground text-[10px]">{note}</span>}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Layers className="w-4 h-4" /> Upload Entity CSV
          </CardTitle>
          <CardDescription className="text-xs">
            Drop or paste your CSV. Preview validation results before committing to the database.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CsvUploadZone onCsvReady={handleCsv} loading={importMutation.isPending} />

          {importMutation.isPending && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Validating rows…
            </div>
          )}

          {preview && !importMutation.isPending && (
            <PreviewTable
              result={preview}
              onCommit={handleCommit}
              isCommitting={false}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── 3. Relationship import tab ───────────────────────────────────────────────

function RelationshipImportTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const importMutation = useImportRelationships();
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [rawCsv, setRawCsv] = useState("");

  const handleCsv = useCallback((csv: string) => {
    setRawCsv(csv);
    importMutation.mutate(
      { data: { csvData: csv, preview: true } },
      {
        onSuccess: (res) => {
          setPreview(res as unknown as PreviewResult);
          toast({ title: (res as unknown as PreviewResult).message });
        },
        onError: () => toast({ title: "Preview failed", variant: "destructive" }),
      }
    );
  }, []);

  const handleCommit = () => {
    importMutation.mutate(
      { data: { csvData: rawCsv, preview: false } },
      {
        onSuccess: (res) => {
          setPreview(res as unknown as PreviewResult);
          toast({ title: (res as unknown as PreviewResult).message });
          queryClient.invalidateQueries();
        },
        onError: () => toast({ title: "Commit failed", variant: "destructive" }),
      }
    );
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-2 border-b border-border">
          <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Expected Columns</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-1.5 text-xs">
            {[
              { col: "from_external_id", req: true, note: "Source object external_id" },
              { col: "relationship_type", req: true, note: "e.g. supplies_to, located_in, risks, blocks" },
              { col: "to_external_id", req: true, note: "Target object external_id" },
              { col: "description", req: false, note: "Human-readable description" },
              { col: "strength", req: false, note: "0–100 (default 100)" },
              { col: "confidence_score", req: false, note: "0–100 (default 100)" },
              { col: "source_system", req: false, note: "SAP, Maximo, manual…" },
              { col: "properties_json", req: false, note: "Valid JSON object" },
            ].map(({ col, req, note }) => (
              <div key={col} className="flex items-baseline gap-1.5 flex-wrap">
                <code className="font-mono text-[10px] text-primary whitespace-nowrap">{col}</code>
                {req && <span className="text-red-400 text-[9px]">*required</span>}
                {note && <span className="text-muted-foreground text-[10px]">{note}</span>}
              </div>
            ))}
          </div>
          <div className="mt-3 p-2.5 bg-amber-500/5 border border-amber-500/20 rounded text-[10px] text-amber-300 flex items-start gap-1.5">
            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
            Both objects must already exist in the database (matched by external_id). Import entities first, then relationships.
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <LinkIcon className="w-4 h-4" /> Upload Relationship CSV
          </CardTitle>
          <CardDescription className="text-xs">
            Links objects by external ID. Preview shows which rows resolve successfully before you commit.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CsvUploadZone onCsvReady={handleCsv} loading={importMutation.isPending} />

          {importMutation.isPending && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Validating rows…
            </div>
          )}

          {preview && !importMutation.isPending && (
            <PreviewTable
              result={preview}
              onCommit={handleCommit}
              isCommitting={false}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── 4. Import history tab ────────────────────────────────────────────────────

function ImportHistoryTab() {
  const { data: history, isLoading, refetch } = useListImportHistory({
    query: { queryKey: getListImportHistoryQueryKey() },
  });
  const [expanded, setExpanded] = useState<number | null>(null);

  const { data: rows } = useGetImportRows(expanded ?? 0, {
    query: {
      queryKey: getGetImportRowsQueryKey(expanded ?? 0),
      enabled: expanded !== null && expanded > 0,
    },
  });

  const importTypeLabel: Record<string, string> = {
    entity_csv: "Entity CSV",
    relationship_csv: "Relationship CSV",
    csv: "CSV (Legacy)",
    seed: "Demo Seed",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{history?.length ?? 0} import records</p>
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => refetch()}>
          <RefreshCw className="w-3 h-3 mr-1.5" /> Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="text-xs text-muted-foreground font-mono animate-pulse">Loading history…</div>
      ) : !history?.length ? (
        <Card>
          <CardContent className="py-10 text-center">
            <History className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No imports yet</p>
            <p className="text-xs text-muted-foreground/60 mt-1">Initialize demo data or upload a CSV to see history here.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {(history as {
            id: number; importType: string; filename?: string | null;
            status: string; rowsReceived: number; rowsValid: number;
            rowsInvalid: number; createdAt: string; completedAt?: string | null;
          }[]).map((rec) => (
            <Card key={rec.id} className={`border-border ${expanded === rec.id ? "border-primary/30" : ""}`}>
              <div
                className="flex items-center gap-3 p-3 cursor-pointer hover:bg-muted/10"
                onClick={() => setExpanded(expanded === rec.id ? null : rec.id)}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">{rec.filename ?? "Unnamed import"}</span>
                    <ImportStatusBadge status={rec.status} />
                    <Badge variant="outline" className="text-[9px] font-mono">
                      {importTypeLabel[rec.importType] ?? rec.importType}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-[10px] text-muted-foreground font-mono flex-wrap">
                    <span>{new Date(rec.createdAt).toLocaleString()}</span>
                    <span>
                      {rec.rowsReceived} rows ·{" "}
                      <span className="text-emerald-400">{rec.rowsValid} valid</span>
                      {rec.rowsInvalid > 0 && (
                        <> · <span className="text-red-400">{rec.rowsInvalid} errors</span></>
                      )}
                    </span>
                  </div>
                </div>
                <ChevronRight className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${expanded === rec.id ? "rotate-90" : ""}`} />
              </div>

              {expanded === rec.id && (
                <div className="border-t border-border">
                  {!rows ? (
                    <div className="px-3 py-3 text-xs text-muted-foreground font-mono">Loading rows…</div>
                  ) : (
                    <>
                      <div className="grid grid-cols-[40px_1fr_80px_1fr] gap-0 px-3 py-1.5 bg-muted/10 border-b border-border text-[9px] font-mono uppercase tracking-wider text-muted-foreground">
                        <div>Row</div>
                        <div>Raw Input</div>
                        <div>Status</div>
                        <div>Error / Output</div>
                      </div>
                      <div className="max-h-64 overflow-y-auto divide-y divide-border">
                        {(rows as {
                          id: number; rowNumber: number; status: string;
                          rawJson?: Record<string, unknown>;
                          normalizedJson?: Record<string, unknown>;
                          errorMessage?: string | null;
                        }[]).map((row) => (
                          <div
                            key={row.id}
                            className={`grid grid-cols-[40px_1fr_80px_1fr] gap-2 px-3 py-2 items-start text-[10px] ${
                              row.status === "invalid" ? "bg-red-950/10" : ""
                            }`}
                          >
                            <span className="font-mono text-muted-foreground">{row.rowNumber}</span>
                            <div className="font-mono text-muted-foreground truncate">
                              {Object.entries(row.rawJson ?? {}).slice(0, 3).map(([k, v]) => `${k}:${v}`).join(" · ")}
                            </div>
                            <div>
                              {row.status === "valid"
                                ? <span className="text-emerald-400 font-mono">valid</span>
                                : <span className="text-red-400 font-mono">error</span>}
                            </div>
                            <div className="truncate">
                              {row.errorMessage
                                ? <span className="text-red-400" title={row.errorMessage}>{row.errorMessage}</span>
                                : <span className="text-emerald-400/70 font-mono">
                                    {Object.entries(row.normalizedJson ?? {}).slice(0, 2).map(([k, v]) => `${k}:${v}`).join(", ")}
                                  </span>}
                            </div>
                          </div>
                        ))}
                        {rows.length === 0 && (
                          <div className="px-3 py-4 text-xs text-muted-foreground">No row records for this import.</div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 5. Templates tab ─────────────────────────────────────────────────────────

function TemplatesTab() {
  const { toast } = useToast();
  const [active, setActive] = useState("facilities");

  const allTemplates = [...ENTITY_TEMPLATES, RELATIONSHIP_TEMPLATE];
  const template = allTemplates.find((t) => t.id === active);

  const entityErrors = [
    "object_type must be a valid slug (e.g. machine, not Machine or machines)",
    "name is required on every data row",
    "properties_json must be valid JSON — use {\"key\":\"value\"} with double quotes",
    "tags are pipe-separated: tag1|tag2 (no spaces around pipe)",
    "status must be one of: active, inactive, warning, critical, down, blocked, delayed, archived",
    "confidence_score must be 0–100, not a percentage string",
  ];
  const relErrors = [
    "from_external_id and to_external_id must match existing objects in the database",
    "Import entities before importing relationships",
    "relationship_type must be an exact slug (e.g. supplies_to, not Supplies To)",
    "Both external IDs must reference objects that are already in the system",
  ];

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Download or copy sample CSV templates. Use these as starting points — replace the example rows with your own data.</p>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
        {allTemplates.map((t) => (
          <button
            key={t.id}
            onClick={() => setActive(t.id)}
            className={`p-3 rounded border text-left transition-colors ${
              active === t.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/20"
            }`}
          >
            <div className="text-lg mb-1">{t.icon}</div>
            <div className="text-xs font-medium leading-tight">{t.label}</div>
          </button>
        ))}
      </div>

      {template && (
        <Card>
          <CardHeader className="pb-2 border-b border-border">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">{template.icon} {template.label}</CardTitle>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => copyText(template.csv, toast)}>
                  <Copy className="w-3 h-3 mr-1.5" /> Copy
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => downloadCsv(`${template.id}_template.csv`, template.csv)}>
                  <Download className="w-3 h-3 mr-1.5" /> Download
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <pre className="text-[10px] font-mono text-muted-foreground bg-muted/20 p-3 rounded border border-border overflow-x-auto leading-relaxed whitespace-pre-wrap break-words">
              {template.csv}
            </pre>

            <div>
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Common errors to avoid:</p>
              <ul className="text-[10px] text-muted-foreground space-y-1">
                {(template.id === "relationships" ? relErrors : entityErrors).map((e, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-400/60" />{e}
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─── Root page ────────────────────────────────────────────────────────────────

export default function PipelinePage() {
  const [tab, setTab] = useState("overview");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const quickSeed = useSeedDemoData();

  const handleQuickReset = () => {
    quickSeed.mutate(undefined, {
      onSuccess: () => {
        toast({ title: "Demo scenario restored", description: "Apex Metal Works — laser cutter down, blocked order, 2 pending actions." });
        queryClient.invalidateQueries();
      },
      onError: () => toast({ title: "Reset failed", variant: "destructive" }),
    });
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Data Pipeline Center"
        subtitle="Ingest, validate, and commit CSV data into the ontology. Always preview before you commit."
      >
        <Button
          size="sm"
          variant="outline"
          onClick={handleQuickReset}
          disabled={quickSeed.isPending}
          className="border-primary/30 text-primary hover:bg-primary/10"
        >
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${quickSeed.isPending ? "animate-spin" : ""}`} />
          {quickSeed.isPending ? "Resetting…" : "Reset Demo"}
        </Button>
      </SectionHeader>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-8">
          <TabsTrigger value="overview" className="text-xs font-mono">Overview</TabsTrigger>
          <TabsTrigger value="entities" className="text-xs font-mono">Entity Import</TabsTrigger>
          <TabsTrigger value="relationships" className="text-xs font-mono">Relationship Import</TabsTrigger>
          <TabsTrigger value="history" className="text-xs font-mono">History</TabsTrigger>
          <TabsTrigger value="templates" className="text-xs font-mono">Templates</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <OverviewTab onTabChange={setTab} />
        </TabsContent>
        <TabsContent value="entities" className="mt-4">
          <EntityImportTab />
        </TabsContent>
        <TabsContent value="relationships" className="mt-4">
          <RelationshipImportTab />
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          <ImportHistoryTab />
        </TabsContent>
        <TabsContent value="templates" className="mt-4">
          <TemplatesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
