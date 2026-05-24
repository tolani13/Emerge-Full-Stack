# Emerge

Emerge is a full-stack work-in-progress exploring how an operations team could model a manufacturing business as a typed ontology: machines, orders, suppliers, materials, incidents, risks, decisions, workflow tasks, and audit events.

Maintained by Polymathic Systems.

The goal is not to present a finished SaaS product. The goal is to show a serious architecture direction: operational data as a graph, deterministic risk analysis, governed workflow actions, and an AI-ready context layer that keeps humans in control.

![Emerge architecture overview](docs/assets/emerge-architecture.svg)

## What This Project Demonstrates

- A PostgreSQL-backed ontology model for manufacturing operations
- Typed operational objects and directed relationships
- Deterministic risk findings from graph state
- Governance scans for data-quality and topology issues
- Workflow queues generated from live ontology state
- Maker-checker style workflow actions
- Append-only audit events for important changes
- CSV import paths for entities and relationships
- An AI-ready prompt/context layer that performs dry runs and simulated outputs without calling external AI services
- A React interface for exploring graph state, risks, actions, governance flags, and workflow tasks

## Demo Scenario

The included seed scenario models a fictional manufacturing company, Apex Metal Works.

Example operational chain:

```text
Laser Cutter 1 is down
  -> PO-2001 is blocked
  -> SO-1001 is at risk
  -> a backup-routing decision is waiting for review
```

This lets the app demonstrate impact tracing, risk review, workflow action approval, audit history, and executive briefing generation from the same underlying graph.

## Current Status

This repository is a portfolio/workbench project, not production software.

Working areas:

- Backend API and database schema
- Demo data seed/reset
- Ontology graph and entity registry
- Risk review
- Governance center
- Workflow studio
- Action center
- Audit log
- Intelligence lab dry-run flow

Known current gaps:

- Automated test coverage is still early and focused on public-readiness smoke checks.
- Authentication/multi-user isolation is not implemented.
- Graph performance has not been tuned for large production datasets.
- AI integration is intentionally simulated; no external LLM calls are made.
- CSV import is mostly insert/preview oriented, not a full ERP sync engine.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, TypeScript, Wouter, TanStack Query |
| UI | Tailwind CSS 4, Radix UI, shadcn-style components |
| Backend | Node.js, Express 5, TypeScript |
| Database | PostgreSQL, Drizzle ORM |
| API Contract | OpenAPI + Orval-generated client/Zod types |
| Build | pnpm workspaces |

## Repository Structure

```text
artifacts/
  api-server/       Express API
  emerge/           React frontend
lib/
  api-spec/         OpenAPI contract
  api-client-react/ Generated React Query client
  api-zod/          Generated Zod schemas
  db/               Drizzle schema and database client
scripts/            Utility scripts
```

## Running Locally

Prerequisites:

- Node.js 20+
- pnpm 9+
- PostgreSQL 15+

Install dependencies:

```bash
pnpm install
```

Set environment variables:

```bash
DATABASE_URL=<postgres connection string>
PORT=8080
```

Push the database schema:

```bash
pnpm run db:push
```

Start the API:

```bash
pnpm run dev:api
```

Start the frontend in another terminal:

```bash
pnpm run dev:web
```

Load/reset the demo scenario:

```bash
curl -X POST http://localhost:8080/api/import/seed
```

## Demo Walkthrough

After loading the seed data:

1. Open the Command Dashboard to see the current operating picture.
2. Open Ontology Graph to inspect how machines, orders, customers, risks, and decisions connect.
3. Open Risk Review and inspect the blocked-order or machine-downtime finding.
4. Open Action Center to review the pending backup-routing decision.
5. Open Audit Log to confirm the state changes are traceable.
6. Open Intelligence Lab to preview the AI-ready context layer without calling an external model.

## Useful Commands

```bash
pnpm run typecheck
pnpm run build
pnpm test
```

`pnpm run typecheck` is expected to pass. `pnpm test` runs the public-readiness smoke tests and any package-level tests that are added later.

## Design Notes

Emerge is built around a few core ideas:

- Operational objects should be typed and queryable.
- Relationships should be first-class records, not implicit joins.
- Risk findings should be deterministic and explainable.
- Workflow tasks should be generated from real operational state.
- AI should read governed context and produce proposals, not directly mutate production state.
- Audit history should be part of the product model, not an afterthought.

## Why This Exists

This project is an exploration of ontology-driven operational software: the kind of system that can answer “what changed, what does it affect, who owns the response, and what decision is waiting?” without relying on spreadsheets, chat threads, or tribal knowledge.

It is unfinished, but it is intentionally unfinished in public: the architecture, tradeoffs, and next steps are visible.

## Next Improvements

- Add deeper tests for risk rules, governance scans, workflow generation, and audit writes
- Add auth for non-demo deployments
- Improve graph performance for larger datasets
- Add screenshots and a short demo video
- Add CI once checks are consistently green

## License

MIT
