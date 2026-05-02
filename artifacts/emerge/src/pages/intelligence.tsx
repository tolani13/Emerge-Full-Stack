import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Brain,
  BookOpen,
  FlaskConical,
  Eye,
  ShieldCheck,
  Cpu,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  AlertTriangle,
  Info,
  ArrowRight,
  Layers,
  Network,
  FileText,
  User,
  Lock,
  ClipboardCheck,
  Zap,
  GitBranch,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface PromptTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  inputRequirements: string[];
  promptText: string;
  expectedOutputFormat: string;
  safetyNotes: string[];
}

interface ContextSummary {
  inboundLinkCount: number;
  outboundLinkCount: number;
  linkedRiskCount: number;
  linkedOrderCount: number;
  linkedSupplierCount: number;
  recentAuditEventCount: number;
  impactPathDepth: number;
}

interface PreviewResult {
  templateName: string;
  objectName: string;
  objectType: string;
  renderedPrompt: string;
  estimatedTokens: number;
  contextSummary: ContextSummary;
  generatedAt: string;
  warning: string;
}

interface SimulateResult {
  simulated: boolean;
  disclaimer: string;
  templateName: string;
  objectName: string;
  output: string;
  generatedAt: string;
}

interface OntologyObject {
  id: number;
  name: string;
  typeKey: string;
  typeLabel: string;
  status: string;
  riskScore: number;
}

// ── API helpers ───────────────────────────────────────────────────────────────

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function fetchTemplates(): Promise<PromptTemplate[]> {
  const r = await fetch(`${BASE}/api/intelligence/templates`);
  if (!r.ok) throw new Error("Failed to load templates");
  return r.json();
}

async function fetchObjects(): Promise<{ objects: OntologyObject[] }> {
  const r = await fetch(`${BASE}/api/objects?limit=200`);
  if (!r.ok) throw new Error("Failed to load objects");
  return r.json();
}

async function postPreview(objectId: number, templateId: string): Promise<PreviewResult> {
  const r = await fetch(`${BASE}/api/intelligence/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ objectId, templateId }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    throw new Error((err as any).error ?? "Preview failed");
  }
  return r.json();
}

async function fetchSimulate(objectId: number, templateId: string): Promise<SimulateResult> {
  const r = await fetch(`${BASE}/api/intelligence/simulate/${objectId}/${templateId}`);
  if (!r.ok) throw new Error("Simulation failed");
  return r.json();
}

// ── Category colours ──────────────────────────────────────────────────────────

const CATEGORY_STYLE: Record<string, string> = {
  "Impact Analysis":  "bg-orange-500/12 text-orange-300 border-orange-500/25",
  "Risk Intelligence":"bg-red-500/12    text-red-300    border-red-500/25",
  "Supply Chain":     "bg-amber-500/12  text-amber-300  border-amber-500/25",
  "Data Quality":     "bg-blue-500/12   text-blue-300   border-blue-500/25",
  "Reporting":        "bg-violet-500/12 text-violet-300 border-violet-500/25",
  "Governance":       "bg-emerald-500/12 text-emerald-300 border-emerald-500/25",
};

function CategoryBadge({ category }: { category: string }) {
  return (
    <span className={cn("text-[10px] font-mono uppercase tracking-widest px-1.5 py-0.5 rounded border", CATEGORY_STYLE[category] ?? "bg-muted text-muted-foreground border-border")}>
      {category}
    </span>
  );
}

// ── Section header ─────────────────────────────────────────────────────────────

function SectionHeader({ icon: Icon, title, subtitle }: { icon: React.ElementType; title: string; subtitle?: string }) {
  return (
    <div className="flex items-start gap-3 mb-5">
      <div className="flex items-center justify-center w-8 h-8 rounded-md bg-primary/15 text-primary shrink-0 mt-0.5">
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}

// ── Copy button ───────────────────────────────────────────────────────────────

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={handleCopy} className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors">
      {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
      {copied ? "copied" : "copy"}
    </button>
  );
}

// ── Template card ─────────────────────────────────────────────────────────────

function TemplateCard({ template }: { template: PromptTemplate }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="border-border bg-card/60">
      <CardHeader className="py-3 px-4 cursor-pointer" onClick={() => setOpen((v) => !v)}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-foreground">{template.name}</span>
              <CategoryBadge category={template.category} />
            </div>
            <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{template.description}</p>
          </div>
          {open ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-1" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-1" />}
        </div>
      </CardHeader>
      {open && (
        <CardContent className="px-4 pb-4 pt-0 space-y-4 border-t border-border/60">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1.5">Input Requirements</p>
            <div className="flex flex-wrap gap-1.5">
              {template.inputRequirements.map((req) => (
                <span key={req} className="text-[10px] font-mono bg-muted/50 text-muted-foreground px-2 py-0.5 rounded border border-border/50">
                  {req}
                </span>
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Prompt Template</p>
              <CopyButton text={template.promptText} />
            </div>
            <pre className="text-[11px] font-mono bg-muted/30 border border-border/50 rounded-md p-3 whitespace-pre-wrap leading-relaxed text-foreground/80 overflow-x-auto">
              {template.promptText}
            </pre>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Expected Output Format</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">{template.expectedOutputFormat}</p>
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Safety Notes</p>
              <ul className="space-y-0.5">
                {template.safetyNotes.map((note, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-[11px] text-amber-300/80">
                    <ShieldCheck className="w-3 h-3 shrink-0 mt-0.5" />
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-muted-foreground/50">id:</span>
            <code className="text-[10px] font-mono text-muted-foreground/60">{template.id}</code>
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// ── Section 1: Templates Registry ─────────────────────────────────────────────

function TemplatesRegistry() {
  const { data, isLoading, isError } = useQuery({ queryKey: ["intelligence-templates"], queryFn: fetchTemplates });
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const categories = useMemo(() => {
    if (!data) return [];
    return ["all", ...Array.from(new Set(data.map((t) => t.category)))];
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.filter((t) => {
      const matchCat = categoryFilter === "all" || t.category === categoryFilter;
      const matchSearch = !search || t.name.toLowerCase().includes(search.toLowerCase()) || t.description.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [data, search, categoryFilter]);

  return (
    <div>
      <SectionHeader
        icon={BookOpen}
        title="Prompt Templates Registry"
        subtitle="10 curated templates covering operational analysis, risk explanation, supply chain, data quality, reporting, and governance."
      />
      {isLoading && <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>}
      {isError && <p className="text-xs text-red-400">Failed to load templates.</p>}
      {data && (
        <>
          <div className="flex items-center gap-2 mb-4">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search templates…"
                className="w-full pl-8 pr-3 py-1.5 text-[12px] bg-muted/30 border border-border rounded-md text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50"
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-40 h-8 text-[12px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c} value={c} className="text-[12px]">{c === "all" ? "All categories" : c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Badge variant="outline" className="text-[10px] font-mono">{filtered.length} / {data.length}</Badge>
          </div>
          <div className="space-y-2">
            {filtered.map((t) => <TemplateCard key={t.id} template={t} />)}
          </div>
        </>
      )}
    </div>
  );
}

// ── Section 2 + 3: Context Builder + Dry Run Preview ─────────────────────────

function DryRunPreview() {
  const { data: objectsData } = useQuery({ queryKey: ["objects-list"], queryFn: fetchObjects });
  const { data: templates } = useQuery({ queryKey: ["intelligence-templates"], queryFn: fetchTemplates });

  const [selectedObjectId, setSelectedObjectId] = useState<string>("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null);
  const [simulateResult, setSimulateResult] = useState<SimulateResult | null>(null);
  const [tab, setTab] = useState<"prompt" | "simulate">("prompt");

  const previewMut = useMutation({
    mutationFn: () => postPreview(parseInt(selectedObjectId), selectedTemplateId),
    onSuccess: (data) => { setPreviewResult(data); setSimulateResult(null); },
  });

  const simulateMut = useMutation({
    mutationFn: () => fetchSimulate(parseInt(selectedObjectId), selectedTemplateId),
    onSuccess: (data) => { setSimulateResult(data); },
  });

  const objects = objectsData?.objects ?? [];
  const canRun = !!selectedObjectId && !!selectedTemplateId;

  return (
    <div>
      <SectionHeader
        icon={FlaskConical}
        title="Context Builder & Dry Run Preview"
        subtitle="Select an entity and a prompt template. See exactly what would be sent to a future LLM — no external calls are made."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        <div>
          <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground block mb-1.5">Select Entity</label>
          <Select value={selectedObjectId} onValueChange={setSelectedObjectId}>
            <SelectTrigger className="h-9 text-[12px]">
              <SelectValue placeholder="Choose an entity…" />
            </SelectTrigger>
            <SelectContent>
              {objects.map((o) => (
                <SelectItem key={o.id} value={String(o.id)} className="text-[12px]">
                  <span className="font-medium">{o.name}</span>
                  <span className="text-muted-foreground ml-2">· {o.typeLabel ?? o.typeKey}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground block mb-1.5">Select Prompt Template</label>
          <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
            <SelectTrigger className="h-9 text-[12px]">
              <SelectValue placeholder="Choose a template…" />
            </SelectTrigger>
            <SelectContent>
              {(templates ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id} className="text-[12px]">
                  {t.name}
                  <span className="text-muted-foreground ml-2">· {t.category}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-2 mb-4">
        <Button
          size="sm"
          disabled={!canRun || previewMut.isPending}
          onClick={() => previewMut.mutate()}
          className="h-8 text-[12px]"
        >
          <Eye className="w-3.5 h-3.5 mr-1.5" />
          {previewMut.isPending ? "Building context…" : "Generate Prompt Preview"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!canRun || simulateMut.isPending}
          onClick={() => simulateMut.mutate()}
          className="h-8 text-[12px]"
        >
          <Cpu className="w-3.5 h-3.5 mr-1.5" />
          {simulateMut.isPending ? "Simulating…" : "Simulated Output"}
        </Button>
      </div>

      {(previewMut.isError) && (
        <div className="text-xs text-red-400 mb-3">
          {(previewMut.error as Error)?.message ?? "Preview failed."}
        </div>
      )}

      {previewResult && (
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader className="py-3 px-4 border-b border-primary/15">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-mono text-primary/60 uppercase tracking-widest">Dry Run — No external call made</p>
                <p className="text-sm font-semibold text-foreground mt-0.5">{previewResult.templateName} → {previewResult.objectName}</p>
                <p className="text-[11px] text-muted-foreground">{previewResult.objectType} · ~{previewResult.estimatedTokens.toLocaleString()} tokens</p>
              </div>
              <CopyButton text={previewResult.renderedPrompt} />
            </div>
          </CardHeader>
          <CardContent className="px-4 py-3 space-y-4">
            <div className="flex items-start gap-2 text-[11px] text-amber-300/90 bg-amber-500/8 border border-amber-500/20 rounded-md p-2.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {previewResult.warning}
            </div>

            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Context Summary</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {[
                  { label: "Inbound links",  value: previewResult.contextSummary.inboundLinkCount },
                  { label: "Outbound links", value: previewResult.contextSummary.outboundLinkCount },
                  { label: "Risk findings",  value: previewResult.contextSummary.linkedRiskCount },
                  { label: "Orders linked",  value: previewResult.contextSummary.linkedOrderCount },
                  { label: "Suppliers",      value: previewResult.contextSummary.linkedSupplierCount },
                  { label: "Audit events",   value: previewResult.contextSummary.recentAuditEventCount },
                  { label: "Impact depth",   value: previewResult.contextSummary.impactPathDepth },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-muted/30 rounded border border-border/50 px-2.5 py-1.5">
                    <p className="text-[10px] text-muted-foreground">{label}</p>
                    <p className="text-sm font-semibold text-foreground">{value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Rendered Prompt</p>
              <pre className="text-[11px] font-mono bg-background/60 border border-border rounded-md p-3 whitespace-pre-wrap leading-relaxed text-foreground/85 max-h-96 overflow-y-auto">
                {previewResult.renderedPrompt}
              </pre>
            </div>
          </CardContent>
        </Card>
      )}

      {simulateResult && (
        <Card className="border-violet-500/25 bg-violet-500/5 mt-4">
          <CardHeader className="py-3 px-4 border-b border-violet-500/15">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-violet-400" />
              <div>
                <p className="text-[10px] font-mono text-violet-400/70 uppercase tracking-widest">Simulated Output — Deterministic Rules</p>
                <p className="text-sm font-semibold text-foreground mt-0.5">{simulateResult.templateName} → {simulateResult.objectName}</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-4 py-3 space-y-3">
            <div className="flex items-start gap-2 text-[11px] text-violet-300/90 bg-violet-500/8 border border-violet-500/20 rounded-md p-2.5">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {simulateResult.disclaimer}
            </div>
            <pre className="text-[11px] font-mono bg-background/60 border border-border rounded-md p-3 whitespace-pre-wrap leading-relaxed text-foreground/85 max-h-80 overflow-y-auto">
              {simulateResult.output}
            </pre>
            <p className="text-[10px] font-mono text-muted-foreground/40">Generated at {new Date(simulateResult.generatedAt).toLocaleTimeString()}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ── Section 4: AI Action Guardrails ──────────────────────────────────────────

const GUARDRAILS = [
  {
    icon: Lock,
    title: "AI suggestions must not modify ontology directly.",
    detail: "Any output from an LLM is treated as unverified text. It cannot write to the database, create links, or change object state.",
    color: "text-red-400",
    bg: "bg-red-500/8 border-red-500/20",
  },
  {
    icon: FileText,
    title: "AI outputs must become Proposed Actions.",
    detail: "Before any AI recommendation can have effect, it must be formalised as a Proposed Action in the Action Center, with a target object, action type, and justification.",
    color: "text-amber-400",
    bg: "bg-amber-500/8 border-amber-500/20",
  },
  {
    icon: User,
    title: "Proposed Actions require human review.",
    detail: "The maker-checker workflow enforces that a human reviews and explicitly approves or rejects every proposed action before execution.",
    color: "text-blue-400",
    bg: "bg-blue-500/8 border-blue-500/20",
  },
  {
    icon: ClipboardCheck,
    title: "Every accepted action creates an audit log entry.",
    detail: "When a human approves and executes an action — even one originally drafted by an AI — the audit trail records who approved it, when, and what changed.",
    color: "text-emerald-400",
    bg: "bg-emerald-500/8 border-emerald-500/20",
  },
  {
    icon: Layers,
    title: "The system separates observation, recommendation, and execution.",
    detail: "Observation = the ontology context assembled by the Context Builder. Recommendation = the LLM draft. Execution = human-approved action in the Action Center. These three layers must never merge automatically.",
    color: "text-violet-400",
    bg: "bg-violet-500/8 border-violet-500/20",
  },
];

function GuardrailsPanel() {
  return (
    <div>
      <SectionHeader
        icon={ShieldCheck}
        title="AI Action Guardrails"
        subtitle="Architecture constraints that ensure AI outputs are always advisory, never autonomous. These rules are not optional."
      />
      <div className="space-y-3">
        {GUARDRAILS.map((g, i) => {
          const Icon = g.icon;
          return (
            <div key={i} className={cn("flex items-start gap-3 rounded-lg border p-4", g.bg)}>
              <Icon className={cn("w-4 h-4 shrink-0 mt-0.5", g.color)} />
              <div>
                <p className={cn("text-xs font-semibold", g.color)}>{g.title}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{g.detail}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Section 5: Simulated Output Mode standalone note ─────────────────────────

function SimulatedOutputNote() {
  return (
    <div>
      <SectionHeader
        icon={Cpu}
        title="Simulated Output Mode"
        subtitle="For demonstration: deterministic rule-based output shows the structure of AI responses without calling any model."
      />
      <Card className="border-violet-500/20 bg-violet-500/5">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-violet-400 animate-pulse" />
            <span className="text-[11px] font-mono text-violet-300 uppercase tracking-widest">Simulation mode active</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The <span className="text-foreground font-medium">Simulated Output</span> button in the Dry Run Preview uses hand-crafted deterministic rules to generate realistic-looking output for any entity. 
            This demonstrates exactly what an LLM response would <em>look like</em> without actually calling one.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px]">
            {[
              { label: "Source", value: "Ontology DB + rule engine" },
              { label: "External calls", value: "Zero — none whatsoever" },
              { label: "Label", value: "Always marked SIMULATED" },
            ].map(({ label, value }) => (
              <div key={label} className="bg-background/40 rounded border border-border/50 px-3 py-2">
                <p className="text-[10px] font-mono text-muted-foreground">{label}</p>
                <p className="font-medium text-foreground">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-violet-300/70">
            Output labelled <code className="bg-violet-500/15 px-1 rounded">SIMULATED OUTPUT — Deterministic Rules</code> must never be presented as AI-generated or as expert analysis.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Section 6: Future AI Architecture README ─────────────────────────────────

const PIPELINE_STEPS = [
  { icon: Network,       step: "1", label: "Read",     desc: "LLM reads ontology context assembled by the Context Builder (entity, links, risks, audit events, impact path)." },
  { icon: Brain,         step: "2", label: "Draft",    desc: "LLM drafts an explanation, recommendation, or analysis using a prompt from the template registry." },
  { icon: Eye,           step: "3", label: "Review",   desc: "A human operator reads the LLM output in the Dry Run Preview pane before taking any action." },
  { icon: GitBranch,     step: "4", label: "Propose",  desc: "If accepted, the human creates a formal Action Proposal in the Action Center — the LLM output becomes the justification text." },
  { icon: User,          step: "5", label: "Approve",  desc: "A second human (maker-checker) reviews the proposed action and approves or rejects it." },
  { icon: Zap,           step: "6", label: "Execute",  desc: "The system executes the approved action — changing object state, creating links, or logging a decision." },
  { icon: ClipboardCheck,step: "7", label: "Audit",    desc: "The audit trail records the full chain: context snapshot → LLM session ID → proposal ID → approver → execution timestamp." },
];

function ArchitectureReadme() {
  return (
    <div>
      <SectionHeader
        icon={BookOpen}
        title="Future AI Integration Architecture"
        subtitle="How this system will incorporate LLM reasoning without sacrificing governance, auditability, or human control."
      />
      <Card className="border-border bg-card/60">
        <CardContent className="p-4 space-y-6">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Seven-step AI integration pipeline</p>
            <div className="relative">
              <div className="absolute left-5 top-6 bottom-6 w-px bg-border/50" />
              <div className="space-y-4">
                {PIPELINE_STEPS.map(({ icon: Icon, step, label, desc }) => (
                  <div key={step} className="flex items-start gap-4 relative">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary/10 border border-primary/20 shrink-0 z-10">
                      <Icon className="w-4 h-4 text-primary" />
                    </div>
                    <div className="pt-2">
                      <p className="text-xs font-semibold text-foreground">
                        <span className="text-primary/60 font-mono mr-1.5">Step {step}:</span>
                        {label}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-border/60 pt-4">
            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Key architectural principles</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
              {[
                ["No ambient authority", "The LLM has read access to context only. It cannot initiate writes."],
                ["Context snapshots", "The exact context sent to the LLM is stored alongside the audit event for reproducibility."],
                ["Model agnostic", "The prompt template registry works with any LLM — GPT-4, Claude, Gemini, or local models."],
                ["Graceful degradation", "If the LLM is unavailable, all deterministic features continue to function normally."],
                ["Confidence scoring", "LLM outputs will carry a confidence label, clearly distinguished from rule-based analysis."],
                ["Rate limiting", "Production LLM calls will be rate-limited and logged to control cost and surface anomalies."],
              ].map(([title, body]) => (
                <div key={title} className="bg-muted/20 rounded border border-border/40 px-3 py-2">
                  <p className="font-semibold text-foreground/90">{title}</p>
                  <p className="text-muted-foreground mt-0.5">{body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-emerald-300/80 bg-emerald-500/8 border border-emerald-500/20 rounded-md p-3">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              This system is AI-ready today. The ontology graph, context builder, prompt registry, and guardrail architecture are all in place.
              Adding a live LLM connection requires only: (1) an API key, (2) one POST call replacing the simulated output, and (3) storing the LLM session reference in the audit log.
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

const TABS = [
  { id: "templates",    label: "Templates",    icon: BookOpen },
  { id: "dryrun",      label: "Dry Run",      icon: FlaskConical },
  { id: "guardrails",  label: "Guardrails",   icon: ShieldCheck },
  { id: "simulate",    label: "Simulation",   icon: Cpu },
  { id: "readme",      label: "Architecture", icon: GitBranch },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function IntelligenceLab() {
  const [activeTab, setActiveTab] = useState<TabId>("templates");

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-violet-500/15 text-violet-400 shrink-0">
              <Brain className="w-4.5 h-4.5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Ontology Intelligence Lab</h1>
              <p className="text-[11px] text-muted-foreground font-mono uppercase tracking-widest">AI-ready architecture layer · No external AI calls</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
            This lab proves the system is ready for large-language-model integration — with a full prompt registry, context builder, dry-run preview, and governance guardrails — without calling any paid AI API.
          </p>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-500/20 bg-emerald-500/6 shrink-0">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">Zero AI calls</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-border pb-0">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium rounded-t-md transition-all border-b-2 -mb-px",
              activeTab === id
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div>
        {activeTab === "templates"   && <TemplatesRegistry />}
        {activeTab === "dryrun"      && <DryRunPreview />}
        {activeTab === "guardrails"  && <GuardrailsPanel />}
        {activeTab === "simulate"    && <SimulatedOutputNote />}
        {activeTab === "readme"      && <ArchitectureReadme />}
      </div>
    </div>
  );
}
