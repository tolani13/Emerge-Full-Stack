# BUILD_PLAN.md — Emergent Chaos Foundry

## Product Summary

Emergent Chaos Foundry is an Industrial Ontology Operating System for manufacturing operations. It lets operations leaders model a real company as a graph of connected operational objects — facilities, machines, processes, suppliers, risks, decisions — and analyze the dependencies, risks, and bottlenecks across them.

## Architecture

### Frontend
- React + Vite (TypeScript)
- Wouter for client-side routing
- TanStack React Query for server state
- Shadcn/ui component library
- Tailwind CSS (dark industrial theme, amber accent)
- Framer Motion for transitions
- Force-simulation SVG graph for the Graph Explorer

### Backend
- Express 5 (Node.js / TypeScript)
- PostgreSQL via Drizzle ORM
- Zod for request validation
- Pino for structured logging
- esbuild bundler

### API Layer
- OpenAPI 3.1 spec in `lib/api-spec/openapi.yaml`
- Orval codegen for React Query hooks (`lib/api-client-react`) and Zod validators (`lib/api-zod`)

## Application Layers

### 1. Data Intake
- CSV import with field mapping (`POST /api/import/csv`)
- Manual record creation via Entity Registry forms
- Seed demo data (`POST /api/import/seed`) — complete automotive manufacturing scenario

### 2. Ontology Layer
- 13 object types: facility, work_center, machine, process, material, part, supplier, customer, order, risk, incident, document, decision
- 15 link types with directional semantics (contains, houses, executes, produces, consumes, supplied_by, etc.)
- Objects store type-specific properties as JSONB
- Tags and status fields on all objects

### 3. Action Layer
- Every CRUD operation writes an audit entry to the `actions` table
- Audit log surfaced in the Action Center and on each object's detail page

### 4. Function/Rules Layer
- Risk scoring: stored as `risk_score` integer (0–100) on each object
- Bottleneck detection: link density + status + risk score composite scoring
- Missing link detection: objects with no relationships, risks with no targets, machines with no processes
- Risk summary: high/medium/low groupings, per-type averages

### 5. Application Layer
- `/` — Dashboard (stats, top risks, recent activity, objects by type)
- `/entities` — Entity Registry (searchable, filterable, all types)
- `/entities/:id` — Object Detail (properties, links, audit trail)
- `/graph` — Graph Explorer (SVG force simulation, type/root filters)
- `/relationships` — Relationship Manager (create/delete links)
- `/risks` — Risk Review (summary, bottlenecks, missing links)
- `/actions` — Action Center (full audit log)
- `/import` — Import Center (CSV, seed demo)
- `/settings` — Settings (object type and link type definitions)

### 6. AI-Ready Layer (Placeholder)
- Architecture reserved in Settings page
- Prompt templates and explainers documented but not executed
- All AI actions designed to be reviewable before application

## Key Commands

```bash
# Run API server (development)
pnpm --filter @workspace/api-server run dev

# Run frontend (development)
pnpm --filter @workspace/emerge run dev

# Push DB schema changes
pnpm --filter @workspace/db run push

# Regenerate API hooks from OpenAPI spec
pnpm --filter @workspace/api-spec run codegen
```

## File Structure

```
artifacts/
  api-server/src/routes/   — All API route handlers
  emerge/src/pages/        — Frontend pages
  emerge/src/components/   — Shared UI components
lib/
  api-spec/openapi.yaml    — Single source of truth for API contract
  api-client-react/        — Generated React Query hooks
  api-zod/                 — Generated Zod validation schemas
  db/src/schema/           — Drizzle ORM table definitions
```
