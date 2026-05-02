# Emergent Chaos Foundry

## Overview

Industrial Ontology Operating System for manufacturing operations. Models a real company as connected operational objects: facilities, work centers, machines, processes, materials, parts, suppliers, customers, orders, risks, incidents, documents, and decisions.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod, drizzle-zod
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite, Wouter, TanStack React Query, Shadcn/ui, Tailwind CSS

## Application Pages

- `/` — Dashboard: platform stats, top risks, recent activity, objects by type
- `/entities` — Entity Registry: searchable/filterable list of all objects
- `/entities/:id` — Object Detail: full object view, links, audit trail, edit/delete
- `/graph` — Graph Explorer: interactive force-directed SVG graph of relationships
- `/relationships` — Relationship Manager: create and delete links between objects
- `/risks` — Risk Review: risk summary, bottleneck detection, missing link analysis
- `/actions` — Action Center: full audit log of all platform actions
- `/import` — Import Center: CSV import, seed demo data
- `/settings` — Settings: object type and link type definitions

## Object Types

facility, work_center, machine, process, material, part, supplier, customer, order, risk, incident, document, decision

## Database Tables

- `objects` — All ontology object instances (with JSONB properties)
- `links` — Relationships between objects with link type key
- `actions` — Audit log of all platform actions

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Planning Documents

- `BUILD_PLAN.md` — Architecture overview, layer descriptions, file structure
- `DATA_MODEL.md` — Database schema, object types, link types, demo data
- `DEMO_SCRIPT.md` — 15-minute live demo walkthrough script

## Seeding Demo Data

Hit `POST /api/import/seed` or use the "Seed Data" button on the Import Center page. Seeds 25 objects and 29 relationships representing a complete automotive parts manufacturing operation.
