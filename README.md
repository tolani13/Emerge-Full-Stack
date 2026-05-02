# Emergent Chaos Foundry

**Industrial Ontology OS for manufacturing operations.**

Model every machine, order, supplier, risk, and relationship as a live knowledge graph. Detect failures, trace impact paths, govern decisions, and prepare for AI augmentation — all without spreadsheets or phone calls.

---

## What it does

- **Operational knowledge graph** — 21 entity types and 18 relationship types model your full production environment
- **Live risk engine** — deterministic rule-based findings across 6 categories (blocked orders, machine downtime, supplier gaps, missing data, unresolved incidents, high-priority risks)
- **Governance Center** — 19-rule ontology quality scanner detecting duplicates, incomplete records, stale decisions, topology gaps, and low-confidence data; tracks flags and cleanup proposals with full audit trail
- **Workflow Studio** — configurable operational work queues that turn ontology objects, risk findings, governance flags, and actions into user-facing task inboxes; 8 pre-built templates, live runtime engine, full task lifecycle
- **Governance layer** — typed workflow actions with maker-checker review and an append-only audit trail
- **AI-ready layer** — 10 prompt templates, context builder, dry-run preview, and simulated outputs; zero external AI calls
- **CSV pipeline** — import any entity or relationship from an ERP, MES, or CMMS CSV export

## Demo scenario

The app ships with a complete **Apex Metal Works** scenario:

- **Laser Cutter 1** is DOWN (servo fault) → blocks **PO-2001** → threatens **SO-1001** (Industrial Dust Systems Co., due in 6 days)
- **DEC-001** — backup routing via Press Brake 2 — is pending approval
- **Supplier gap** — Backup Steel Supplier exists but has no qualified material links
- **Weld Cell 3** — quality warning, active QA hold on Reducer Assembly batch
- **4 risk findings** (critical → medium), 1 open incident, 1 pending decision, 8 audit events

---

## Quick start

### Prerequisites

- Node.js 20+ with pnpm 9+
- PostgreSQL 15+ (or the Replit built-in DB)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Set environment variables

```bash
DATABASE_URL=postgresql://user:password@host:5432/dbname
PORT=8080          # API server port
```

### 3. Run database migrations

```bash
pnpm --filter @workspace/api-server run db:push
```

### 4. Start the servers

**API server** (port 8080):
```bash
pnpm --filter @workspace/api-server run dev
```

**Frontend** (port auto-assigned):
```bash
pnpm --filter @workspace/emerge run dev
```

### 5. Load the demo scenario

```bash
curl -X POST localhost:8080/api/import/seed
```

Or use the **Reset Demo** button on the **Data Pipeline Center** page.

---

## Project structure

```
artifacts/
  api-server/         Express 5 + Drizzle ORM backend
  emerge/             React 19 + Vite + Tailwind CSS frontend
lib/
  api-spec/           OpenAPI 3.1 spec (source of truth for types)
  api-client-react/   Generated TanStack Query hooks (from Orval)
  api-zod/            Generated Zod validators (from Orval)
  db/                 Drizzle schema, migrations
scripts/              Utility scripts
```

## Architecture

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, Wouter, TanStack Query, Tailwind CSS 4, Radix UI, Shadcn |
| API | Express 5, Zod, Pino |
| ORM | Drizzle ORM |
| Database | PostgreSQL 15 |
| API contract | OpenAPI 3.1 → Orval codegen |
| Graph | Custom force-simulation SVG (no D3 dependency) |
| Risk engine | Deterministic rule functions, zero ML |
| AI layer | Prompt templates + context builder; zero external API calls |

---

## Pages

| Path | Page |
|---|---|
| `/` | Command Dashboard |
| `/graph` | Ontology Graph (force-simulation) |
| `/entities` | Entity Registry |
| `/entities/:id` | Entity Detail |
| `/explorer` | Object Explorer (search, filter, compare, export) |
| `/governance` | Governance Center (scan, flags, proposals) |
| `/workflow-studio` | Workflow Studio (operational task queues) |
| `/relationships` | Relationship Manager |
| `/pipeline` | Data Pipeline Center (CSV import + demo reset) |
| `/risks` | Risk Review (12 findings across 6 categories) |
| `/actions` | Action Center (maker-checker workflow) |
| `/briefing` | Executive Briefing (live narrative) |
| `/audit` | Audit Log |
| `/intelligence` | Ontology Intelligence Lab |
| `/settings` | Settings |
| `/about` | About & Concepts |

---

## Key API routes

```
GET  /api/dashboard/stats          Dashboard KPIs
GET  /api/graph/data               Full graph (nodes + edges)
GET  /api/objects                  Entity list (filterable)
GET  /api/objects/:id              Entity detail
GET  /api/links                    Relationship list
GET  /api/risks/findings           Risk findings (rule-based)
GET  /api/briefing                 Executive briefing narrative
GET  /api/workflow-actions         Workflow action queue
POST /api/workflow-actions/:id/review   Approve or reject action
GET  /api/audit-events             Immutable audit trail
GET  /api/explorer/search           Advanced multi-filter object search
GET  /api/explorer/summary         Aggregate stats for filtered result set
POST /api/explorer/compare         Side-by-side object comparison
GET  /api/explorer/filter-options  Available filter values (types, owners, locations)
GET  /api/governance/summary       Aggregate governance health metrics
GET  /api/governance/flags         Filtered flag list (severity/category/status/type)
GET  /api/governance/flags/:id     Flag detail with audit events
POST /api/governance/scan          Run idempotent 19-rule quality scan
POST /api/governance/flags/:id/review      Mark flag reviewed
POST /api/governance/flags/:id/snooze      Snooze flag N days
POST /api/governance/flags/:id/dismiss     Dismiss flag
POST /api/governance/flags/:id/resolve     Resolve flag
POST /api/governance/flags/:id/assign-owner  Assign owner to flag
GET  /api/governance/proposals     Cleanup proposal list
POST /api/governance/proposals     Create cleanup proposal with flag bundle
PATCH /api/governance/proposals/:id  Update proposal status (approve/reject/complete)
GET  /api/workflows                 List all workflow definitions (auto-seeds 8 templates)
POST /api/workflows                 Create a new workflow definition
GET  /api/workflows/:id             Workflow detail with recent tasks
PATCH /api/workflows/:id            Update workflow (name/filter/status/owner)
POST /api/workflows/:id/run         Run workflow — generate deduped tasks from live data
GET  /api/workflows/:id/tasks       Tasks for a specific workflow
GET  /api/workflow-tasks            Task inbox (filterable by severity/status/source/owner)
PATCH /api/workflow-tasks/:id       Update task (status, owner, dueDate)
POST /api/workflow-tasks/:id/complete  Mark task completed
POST /api/workflow-tasks/:id/dismiss   Dismiss task
GET  /api/workflow-tasks/summary    Inbox summary metrics (open/inProgress/severity/source)
GET  /api/intelligence/templates   Prompt template registry
GET  /api/intelligence/context/:id Context assembly for entity
POST /api/intelligence/preview     Dry-run prompt preview
GET  /api/intelligence/simulate/:objectId/:templateId  Simulated output
POST /api/import/seed              Reset demo scenario
POST /api/import/entities          CSV entity import (preview or commit)
POST /api/import/relationships     CSV relationship import
```

Full reference: see `API.md`.

---

## Resetting the demo

Any time during a demo, navigate to **Data Pipeline Center** → click **Reset Demo** (header) or **Reset to Demo Scenario** (Overview tab). This wipes all data and reloads the full Apex Metal Works scenario in ~300ms.

See `DEMO_SCRIPT.md` for 3-minute, 7-minute, and 15-minute demo walkthroughs.
