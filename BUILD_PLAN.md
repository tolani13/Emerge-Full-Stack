# BUILD_PLAN.md — Emergent Chaos Foundry

## Product Summary

Emergent Chaos Foundry is an **Industrial Ontology OS** for manufacturing operations. It lets operations leaders model a real company as a graph of connected operational objects — facilities, machines, processes, suppliers, risks, decisions — and analyze the dependencies, risks, and bottlenecks across them.

## Current Status: MVP Complete

All core features are built, seeded, and demo-ready. See `DEMO_SCRIPT.md` for 3/7/15-minute walkthroughs.

---

## Architecture

### Frontend (`artifacts/emerge`)
- React 19 + Vite 7 (TypeScript)
- Wouter for client-side routing
- TanStack React Query for server state and caching
- Shadcn/ui + Radix UI component primitives
- Tailwind CSS 4 (dark industrial theme, amber accent)
- Framer Motion for transitions
- Custom force-simulation SVG graph (no D3 dependency)

### Backend (`artifacts/api-server`)
- Express 5 (Node.js / TypeScript)
- PostgreSQL via Drizzle ORM
- Zod for request/response validation
- Pino for structured JSON logging
- esbuild bundler

### API Layer (`lib/api-spec`, `lib/api-client-react`, `lib/api-zod`)
- OpenAPI 3.1 spec as source of truth
- Orval codegen for React Query hooks and Zod validators
- Contract-first: every endpoint is typed end-to-end

---

## Feature Inventory

### 1. Data Model

**21 object types** across 5 categories:
- Infrastructure: Facility, Department
- Operations: Work Center, Machine, Tooling, Process
- Supply Chain: Material, Purchased Component, Manufactured Part, Supplier
- Commercial: Customer, Sales Order, Production Order, Shipment
- People: Employee Role
- Governance: Risk, Incident, Document, Decision
- Intelligence: Metric, Rule

**18 link types** with direction and cardinality:
Located In, Owns, Assigned To, Depends On, Supplies, Consumes, Produces, Routes Through, Blocks, Risks, Fulfills, Ships To, Caused By, Documented By, Decided By, Measured By, Replaces, Related To

**10 workflow action types**:
Mark Machine Down, Restore Machine, Block Production Order, Release Production Order, Escalate Risk, Resolve Risk, Add Supplier Dependency, Assign Owner, Approve Decision, Archive Object

### 2. Application Pages

| Page | Status |
|---|---|
| Command Dashboard | ✅ Complete |
| Ontology Graph | ✅ Complete (force simulation, 42 nodes, 58 edges) |
| Entity Registry | ✅ Complete (search, filter, sort) |
| Entity Detail | ✅ Complete (properties, links, audit, workflow) |
| Relationship Manager | ✅ Complete |
| Data Pipeline Center | ✅ Complete (entity + relationship CSV import, demo reset) |
| Risk Review | ✅ Complete (12 findings, 6 categories, deterministic) |
| Action Center | ✅ Complete (maker-checker, approve/reject) |
| Executive Briefing | ✅ Complete (live narrative from ontology) |
| Audit Log | ✅ Complete (filterable, expandable, linked to objects) |
| Ontology Intelligence Lab | ✅ Complete (10 templates, context builder, dry run, simulation) |
| Settings | ✅ Complete |
| About | ✅ Complete |

### 3. Risk Engine

6 finding categories (deterministic, zero ML):
1. Blocked Orders — production orders in blocked status
2. Machine Downtime Impact — machines in DOWN status
3. High-Priority Risks — risk objects with critical/high priority
4. Supplier Dependency Gaps — materials with no supplier link
5. Missing Material Links — manufactured parts with no consumption chain
6. Unresolved Incidents — incidents still in active status

Each finding includes: severity, category, title, trigger reason, affected object, recommended action, confidence score.

### 4. Governance Layer

- Workflow actions with `requiresReview` flag for maker-checker enforcement
- Review endpoint records reviewer name, timestamp, and decision
- All writes create immutable audit events
- Audit log is append-only (no deletes or updates)

### 5. Intelligence Lab

- 10 prompt templates across 6 categories (Impact Analysis, Risk Intelligence, Supply Chain, Data Quality, Reporting, Governance)
- Context builder: assembles object + all links + risks + orders + suppliers + audit events + impact path
- Dry-run preview: renders full prompt with token estimate, no external API call
- Simulated output: deterministic demo output, clearly labelled SIMULATED
- 5-guardrail architecture: observation-only output, human-in-loop, no autonomous writes, auditability, scope control

### 6. Governance Center

- **19-rule scan engine** — idempotent, fingerprinted, never creates duplicates on re-run
- **7 detection categories**: duplicate, incomplete, stale, low_confidence, topology, governance, data_quality
- **5 flag statuses**: open, reviewed, snoozed, resolved, dismissed
- **Per-flag actions**: mark reviewed, snooze N days, assign owner, resolve, dismiss
- **Cleanup proposals**: bundle multiple flags → draft → pending_review → approved/rejected → completed
- **Full audit trail**: every scan, flag action, and proposal state change creates an immutable audit event
- **Summary dashboard**: open count, severity breakdown, category distribution, aging flags, critical items
- **Filter system**: severity, category, status, object type, text search
- **3 new DB tables**: `governance_flags`, `governance_proposals`, `governance_proposal_items`
- **12 API endpoints** under `/api/governance`

### 7. Workflow Studio

- **8 pre-built templates**: Machine Downtime Triage, Blocked Order Review, Supplier Dependency Cleanup, Missing Material Link Cleanup, Risk Escalation Review, Incident Resolution Review, Decision Approval Queue, Governance Cleanup Queue
- **6 source types**: ontology_objects, risk_findings, governance_flags, actions, incidents, decisions
- **Runtime engine**: evaluates filter_config_json against live data, creates deduped tasks (no double-counting open tasks for the same record)
- **Task lifecycle**: open → in_progress → waiting_review → completed / dismissed
- **Per-task actions**: mark in progress, needs review, assign owner, navigate to source, open graph, create action, complete, dismiss
- **Inbox summary**: open/in-progress/waiting-review/completed counts, severity breakdown, source type breakdown, filter chips
- **Workflow Builder**: full form UI with JSON editors for filter config, visible fields, allowed actions, escalation rules
- **Full audit trail**: every run, task status change, and owner assignment creates an immutable audit event
- **Dedup logic**: re-running a workflow skips records with an existing open/in_progress/waiting_review task
- **2 new DB tables**: `workflow_definitions`, `workflow_tasks`
- **11 API endpoints** under `/api/workflows` and `/api/workflow-tasks`

### 8. Data Pipeline

- CSV entity import: validates, previews, commits
- CSV relationship import: validates external IDs, previews, commits
- Import history with row-level validation detail
- Sample templates for all object types
- Demo reset: wipes and reloads full scenario in ~300ms

---

## Demo Scenario — Apex Metal Works

42 objects, 58 relationships:
- **1 machine DOWN** (Laser Cutter 1 — servo fault)
- **1 blocked production order** (PO-2001 — Duct Branch Assembly)
- **1 blocked sales order** (SO-1001 — Industrial Dust Systems Co., due in 6 days)
- **4 risk findings** (critical, high, high, medium)
- **1 open incident** (INC-001 — Laser Cutter 1 downtime)
- **1 pending decision** (DEC-001 — approve backup routing via Press Brake 2)
- **2 pending workflow actions** (approve decision, release production order)
- **8 audit events** (machine down → order blocked → risk escalated → incident opened → actions submitted)
- **Supplier gap** — Backup Steel Supplier exists with 0 supply links (not yet qualified)
- **Missing material link** — Welded Transition has no material consumption chain

---

## Known Limitations (MVP)

- Graph performance: force simulation may be slow with 200+ nodes (no virtualization)
- No real-time updates: all data is polling-based via TanStack Query staleTime
- No user auth: single-tenant, no login required (by design for demo)
- No real AI calls: intelligence layer is demonstration-only
- CSV import doesn't support update-in-place (insert only)

---

## Next Build Steps (Priority Order)

1. **Graph performance** — virtualize large graphs, add clustering by category
2. **CSV update mode** — upsert by externalId to enable incremental sync from ERP/MES
3. **Real LLM integration** — connect intelligence layer to OpenAI/Anthropic with guardrail enforcement
4. **Multi-tenant auth** — add Clerk or Replit Auth for user isolation
5. **Saved graph views** — persist graph layout (positions) per user
6. **Webhook ingestion** — real-time object status updates from machines/SCADA
7. **Export** — PDF briefing export, graph PNG export
8. **Governance auto-remediation** — one-click apply for safe fixes (assign owner, add missing tag, archive isolated object)
9. **Workflow scheduling** — cron-based auto-run for active workflows (currently run on demand)
10. **Workflow due-date escalation** — auto-escalate overdue tasks based on escalation_rules_json
