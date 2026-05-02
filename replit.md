# Emergent Chaos Foundry

## Overview

Industrial Ontology Operating System for manufacturing operations. Models a real company as connected operational objects across 21 object types and 18 link types, fully backed by PostgreSQL. Features risk intelligence, a graph explorer, audit log, workflow actions, CSV import, and comprehensive seeded demo data (automotive manufacturing scenario).

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod, drizzle-zod
- **API codegen**: Orval (from OpenAPI spec → React Query hooks + Zod schemas)
- **Build**: esbuild (ESM bundle)
- **Frontend**: React + Vite, Wouter, TanStack React Query, Shadcn/ui, Tailwind CSS

## Application Pages

- `/` — Dashboard: platform stats, top risks, recent activity, objects by type
- `/entities` — Entity Registry: searchable/filterable list of all objects with type badges
- `/entities/:id` — Object Detail: full object view, links, audit trail, edit/delete
- `/graph` — Graph Explorer: interactive force-directed SVG graph of all relationships
- `/relationships` — Relationship Manager: create and delete links between objects
- `/risks` — Risk Review: risk summary, bottleneck detection, missing-link analysis
- `/actions` — Action Center: full audit log of all platform events + workflow actions
- `/import` — Import Center: CSV import, seed demo data button
- `/settings` — Settings: DB-backed object type and link type definitions

## Object Types (21)

facility, work_center, machine, process, material, manufactured_part, purchased_component, supplier, customer, production_order, work_order, quality_inspection, maintenance_record, risk, incident, document, decision, employee, team, project, measurement

## Link Types (18)

contains, operates, executes, sources_from, supplies_to, produces, requires_material, assigned_to, related_to, depends_on, part_of, triggers, mitigates, approves, documents, references, inspects, measures

## Database Tables (10)

- `object_types` — DB-backed type definitions (slug, label, color, icon, category)
- `link_types` — DB-backed relationship type definitions (cardinality, directionality)
- `objects` — All ontology object instances (JSONB properties, status, risk score)
- `links` — Relationships between objects (link type FK, strength, source system)
- `action_types` — Workflow action type definitions
- `workflow_actions` — Triggered workflow actions with approval tracking
- `audit_events` — Append-only audit trail of all platform events
- `imports` — Import job records (CSV and seed)
- `import_rows` — Per-row import status and error tracking
- `saved_views` — Persisted filter/graph view configurations

## API Routes

All routes under `/api/`:

- `GET /healthz` — Health check
- `GET/POST /object-types` — List / create object types
- `GET/PUT/DELETE /object-types/:id` — Single object type CRUD
- `GET/POST /link-types` — List / create link types
- `GET /objects` — Paginated list with filters (typeId, status, search, riskMin/Max)
- `POST /objects` — Create object
- `GET/PUT/DELETE /objects/:id` — Single object CRUD
- `GET /objects/:id/links` — All links for an object
- `GET /objects/:id/history` — Audit trail for an object
- `GET/POST /links` — List / create links
- `DELETE /links/:id` — Delete link
- `GET /audit-events` — Paginated audit log
- `GET /action-types` — List workflow action types
- `GET/POST /workflow-actions` — List / create workflow actions
- `PUT /workflow-actions/:id/approve` — Approve a workflow action
- `PUT /workflow-actions/:id/reject` — Reject a workflow action
- `GET /dashboard/summary` — KPI summary (totalObjects, totalLinks, criticalObjects, blockedObjects, downObjects, recentActions)
- `GET /dashboard/stats` — Extended stats including objectsByType, topRisks, recentActivity
- `GET /graph/data` — Full graph payload (nodes + edges) for visualisation
- `GET /risks/findings` — Top risk objects with scores
- `GET /risks/bottlenecks` — Objects with highest link degree (bottleneck detection)
- `GET /risks/impact/:objectId` — Impact analysis: all objects reachable from a given object
- `GET /ontology/:typeKey` — All objects of a given type with their links
- `POST /import/csv` — CSV import (creates import job + rows)
- `POST /import/seed` — Seed full automotive manufacturing demo scenario
- `GET/POST /saved-views` — List / create saved views
- `GET/DELETE /saved-views/:id` — Single saved view CRUD

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only, never in prod)

## Important Implementation Notes

- **Zod imports**: always `import { z } from "zod"` — NOT `"zod/v4"` (esbuild cannot resolve the subpath)
- **Drizzle query functions**: use imported `eq()`, `inArray()`, `or()`, `and()` from `"drizzle-orm"` — do NOT chain `.eq()` on column references (not supported in this version)
- **db.ts in api-server**: re-exports `db` and `schema` from `@workspace/db` — do NOT create a new Pool/pg connection in the service layer
- **drizzle-zod + Zod version**: `drizzle-zod` v0.8 uses Zod v4 internals; do NOT use `z.infer<typeof insertXSchema>` in `lib/db` schema files — they will fail tsc. Use `typeof table.$inferSelect` / `$inferInsert` instead.
- **esbuild externals**: `pg` is NOT bundled (it's in `@workspace/db`); the api-server uses the shared db instance
- **Health route**: mounted at `router.use("/healthz", healthRouter)` with `router.get("/", ...)` inside — not `/healthz` inside

## Seeding Demo Data

Hit `POST /api/import/seed` or click "Seed Data" on the Import Center page.
Seeds **46 objects** and **56 relationships** across 21 object types and 18 link types, representing a complete automotive parts manufacturing operation (Apex Automotive Components GmbH scenario).
