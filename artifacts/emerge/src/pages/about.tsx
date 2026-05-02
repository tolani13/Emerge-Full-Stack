import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/shared";
import { Box, GitMerge, Zap, ShieldAlert, AlertTriangle, Info } from "lucide-react";

const CONCEPTS = [
  {
    icon: Box,
    title: "Objects",
    color: "text-primary",
    bg: "bg-primary/10",
    description: "Objects represent real operational entities in your manufacturing environment — facilities, machines, work centers, processes, parts, materials, suppliers, customers, orders, employees, and more. Every entity that matters operationally is modeled as an object with typed properties and lifecycle state.",
  },
  {
    icon: GitMerge,
    title: "Links",
    color: "text-violet-400",
    bg: "bg-violet-400/10",
    description: "Links represent relationships between objects: a machine operates in a work center, a supplier sources material, a process requires a material, a risk mitigates a decision. Links are typed, directional, and carry metadata such as strength and source system. The graph of links forms your operational knowledge graph.",
  },
  {
    icon: Zap,
    title: "Actions",
    color: "text-amber-400",
    bg: "bg-amber-400/10",
    description: "Actions modify operational state — creating objects, updating properties, resolving incidents, approving decisions. Actions are fully audited. Workflow actions can require review before execution, creating a traceable approval chain for sensitive operations.",
  },
  {
    icon: ShieldAlert,
    title: "Risk Intelligence",
    color: "text-red-400",
    bg: "bg-red-400/10",
    description: "Risk functions evaluate the graph to detect cascading failure paths, bottlenecks, missing links, isolated entities, and objects with degraded operational status. Risk scores are computed from object status, link count, priority, and lifecycle state. No AI model is required — rules are deterministic and explainable.",
  },
];

const OBJECT_TYPES = [
  "Facility", "Work Center", "Machine", "Process",
  "Material", "Manufactured Part", "Purchased Component",
  "Supplier", "Customer", "Production Order", "Work Order",
  "Quality Inspection", "Maintenance Record", "Risk", "Incident",
  "Document", "Decision", "Employee", "Team", "Project", "Measurement",
];

const LINK_TYPES = [
  "contains", "operates", "executes", "sources_from", "supplies_to",
  "produces", "requires_material", "assigned_to", "related_to",
  "depends_on", "part_of", "triggers", "mitigates", "approves",
  "documents", "references", "inspects", "measures",
];

export default function About() {
  return (
    <div className="space-y-8">
      <SectionHeader
        title="About Emergent Chaos Foundry"
        subtitle="Industrial Ontology Operating System — v0.2.0"
      />

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="p-6">
          <div className="flex gap-4">
            <div className="p-3 rounded-md bg-primary/10 text-primary shrink-0 h-fit">
              <Info className="w-5 h-5" />
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-foreground">What is this?</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Emergent Chaos Foundry is an ontology-inspired manufacturing intelligence platform. It models your operational environment as a knowledge graph: real entities, real relationships, real state. The system ingests operational data, computes risk exposure, detects dependency gaps, and surfaces actionable intelligence — without hallucination, without an AI black box, without Palantir.
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                This is not Palantir. It does not claim compatibility with, endorsement by, or equivalence to Palantir Foundry or any Palantir product. It is an independent, open-model intelligence platform for manufacturing operations teams who need visibility without vendor lock-in.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {CONCEPTS.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.title} className="border-border">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-3 text-base">
                  <span className={`p-2 rounded-md ${c.bg} ${c.color}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  {c.title}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground leading-relaxed">{c.description}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">21 Object Types</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {OBJECT_TYPES.map(t => (
                <Badge key={t} variant="secondary" className="font-mono text-xs">{t}</Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">18 Link Types</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {LINK_TYPES.map(t => (
                <Badge key={t} variant="outline" className="font-mono text-xs text-primary border-primary/20">{t}</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Architecture</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Backend</p>
              <p className="text-muted-foreground font-mono">Express 5 + TypeScript</p>
              <p className="text-muted-foreground font-mono">PostgreSQL + Drizzle ORM</p>
              <p className="text-muted-foreground font-mono">Zod validation</p>
              <p className="text-muted-foreground font-mono">OpenAPI 3.1 contract</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Frontend</p>
              <p className="text-muted-foreground font-mono">React + Vite</p>
              <p className="text-muted-foreground font-mono">TanStack Query</p>
              <p className="text-muted-foreground font-mono">Tailwind CSS + shadcn/ui</p>
              <p className="text-muted-foreground font-mono">Wouter routing</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-foreground">Data Model</p>
              <p className="text-muted-foreground font-mono">10 DB tables</p>
              <p className="text-muted-foreground font-mono">21 object types</p>
              <p className="text-muted-foreground font-mono">18 link types</p>
              <p className="text-muted-foreground font-mono">Full audit trail</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
