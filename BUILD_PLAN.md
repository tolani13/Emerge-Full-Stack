# Emerge Build Plan

Emerge is a portfolio/workbench project for exploring ontology-driven manufacturing operations software. It is not positioned as a finished product. The goal is to make the architecture, constraints, and next steps visible.

Maintainer: Polymathic Systems.

## Current Baseline

- Full workspace typecheck passes.
- Host-specific scaffolding and scratch prompt artifacts have been removed.
- OpenAPI, generated client types, and frontend usage are aligned.
- The README now documents current status, local setup, architecture, and demo flow.
- Basic public-readiness smoke tests are wired into `pnpm test`.

## Working Surface

- PostgreSQL-backed ontology objects and links
- Demo seed/reset for the fictional Apex Metal Works scenario
- Command dashboard
- Ontology graph
- Entity registry and detail views
- Relationship manager
- Risk review
- Governance center
- Workflow studio
- Action center
- Audit log
- Intelligence Lab dry-run flow with no external model calls

## Known Gaps

- Authentication and multi-user authorization are not implemented.
- Test coverage is still shallow.
- Graph performance has not been tuned for large production datasets.
- CSV import is not a full ERP synchronization layer.
- AI output is simulated and deterministic by design.

## Next Engineering Sessions

### Session 1: Test Depth

- Add unit tests around risk finding categories.
- Add governance scan fixtures for missing links, stale decisions, and duplicate records.
- Add workflow generation tests for deduplication and severity mapping.
- Add audit write tests around required metadata.

### Session 2: Demo Polish

- Capture screenshots from the seeded local demo.
- Add a short walkthrough video or GIF.
- Tighten empty/loading/error states on the primary demo path.
- Add a small CI workflow once local checks are consistently clean.

### Session 3: Product Hardening

- Add authentication and authorization boundaries.
- Decide single-tenant versus multi-tenant deployment assumptions.
- Add rate limiting and request validation coverage.
- Add seed data versioning and reset safety checks.

### Session 4: Scale Readiness

- Profile graph loading with larger datasets.
- Add pagination or clustering to graph-heavy views.
- Add database indexes based on observed query paths.
- Split expensive risk/governance scans into explicit jobs if needed.

## Principle

Keep the project honest. It is acceptable for the repo to show active construction. It is not acceptable for the repo to overclaim readiness, hide failing checks, or blur deterministic logic with simulated AI behavior.
