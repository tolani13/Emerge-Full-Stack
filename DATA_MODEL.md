# DATA_MODEL.md — Emergent Chaos Foundry

Database: PostgreSQL. ORM: Drizzle. Schema defined in `lib/db/src/schema.ts`.

---

## Tables

### `object_types` — Entity type definitions

| Column          | Type    | Notes                                          |
|----------------|---------|------------------------------------------------|
| id             | serial  | Primary key                                    |
| name           | text    | Human-readable name (e.g. "Machine")           |
| slug           | text    | Unique URL-safe identifier (e.g. "machine")    |
| category       | text    | Grouping: Infrastructure, Operations, Supply Chain, Commercial, People, Governance, Intelligence |
| icon           | text    | Lucide icon name                               |
| color          | text    | Hex color for graph visualization              |
| description    | text    | What this type represents                      |
| property_schema| jsonb   | JSON Schema for type-specific properties       |
| created_at     | timestamptz | Auto-set                                  |

**21 built-in object types**: facility, department, work_center, machine, tooling, process, material, purchased_component, manufactured_part, supplier, customer, sales_order, production_order, shipment, employee_role, risk, incident, document, decision, metric, rule

---

### `objects` — All entity instances

| Column           | Type    | Notes                                             |
|-----------------|---------|---------------------------------------------------|
| id              | serial  | Primary key                                       |
| object_type_id  | integer | FK → object_types.id                             |
| name            | text    | Entity name                                       |
| description     | text    | Optional description                              |
| status          | text    | active, warning, critical, down, blocked, delayed, inactive, archived, pending |
| lifecycle_state | text    | active, proposed, approved, deprecated, archived  |
| owner           | text    | Responsible person or team                        |
| location        | text    | Physical or logical location                      |
| external_id     | text    | Unique ID from source system (ERP, MES, etc.)     |
| risk_score      | integer | 0–100, computed or manually set                   |
| priority        | text    | critical, high, medium, low                       |
| confidence_score| integer | 0–100, data confidence                            |
| link_count      | integer | Denormalized count of relationships (updated on link create/delete) |
| properties_json | jsonb   | Type-specific properties (validated against object_type.property_schema) |
| tags_json       | jsonb   | Array of string tags                              |
| created_at      | timestamptz | Auto-set                                     |
| updated_at      | timestamptz | Auto-updated                                 |

---

### `link_types` — Relationship type definitions

| Column        | Type    | Notes                                        |
|--------------|---------|----------------------------------------------|
| id           | serial  | Primary key                                  |
| name         | text    | Human-readable (e.g. "Located In")           |
| slug         | text    | Unique identifier (e.g. "located_in")        |
| description  | text    | What this relationship means                 |
| is_directional| boolean | True = from → to has meaning                |
| cardinality  | text    | one_to_one, one_to_many, many_to_one, many_to_many |
| created_at   | timestamptz |                                          |

**18 built-in link types**: located_in, owns, assigned_to, depends_on, supplies, consumes, produces, routes_through, blocks, risks, fulfills, ships_to, caused_by, documented_by, decided_by, measured_by, replaces, related_to

---

### `links` — Relationship instances

| Column          | Type    | Notes                                         |
|----------------|---------|-----------------------------------------------|
| id             | serial  | Primary key                                   |
| link_type_id   | integer | FK → link_types.id                           |
| from_object_id | integer | FK → objects.id (CASCADE DELETE)              |
| to_object_id   | integer | FK → objects.id (CASCADE DELETE)              |
| description    | text    | Optional human note on this specific link     |
| strength       | integer | 0–100, relationship strength                  |
| confidence_score| integer| 0–100, data confidence                        |
| source_system  | text    | Origin system (SAP, MES, manual, etc.)        |
| properties_json| jsonb   | Link-specific properties                      |
| created_at     | timestamptz |                                           |

---

### `action_types` — Workflow action type definitions

| Column        | Type    | Notes                                          |
|--------------|---------|------------------------------------------------|
| id           | serial  | Primary key                                    |
| name         | text    | Human-readable (e.g. "Mark Machine Down")      |
| slug         | text    | Unique identifier (e.g. "mark_machine_down")   |
| description  | text    | What this action does                          |
| requires_review| boolean| True = must go through review before executing|
| created_at   | timestamptz |                                            |

---

### `workflow_actions` — Action queue (maker-checker)

| Column          | Type    | Notes                                           |
|----------------|---------|--------------------------------------------------|
| id             | serial  | Primary key                                      |
| action_type_id | integer | FK → action_types.id                            |
| target_object_id| integer| FK → objects.id (nullable)                      |
| status         | text    | draft, pending_review, approved, rejected, completed, failed |
| requested_by   | text    | Name of requester                                |
| reviewed_by    | text    | Name of reviewer (nullable)                      |
| payload_json   | jsonb   | Action parameters                                |
| result_json    | jsonb   | Execution result (before/after state)            |
| created_at     | timestamptz | Auto-set                                    |
| reviewed_at    | timestamptz | Set on review                               |
| completed_at   | timestamptz | Set on completion                           |

---

### `audit_events` — Immutable event log

| Column     | Type    | Notes                                              |
|-----------|---------|-----------------------------------------------------|
| id        | serial  | Primary key                                         |
| event_type| text    | seed.completed, object.status_changed, link.created, action.approved, risk.escalated, incident.created, etc. |
| actor     | text    | Who triggered this event                            |
| object_id | integer | FK → objects.id (nullable)                         |
| link_id   | integer | FK → links.id (nullable)                           |
| action_id | integer | FK → workflow_actions.id (nullable)                |
| summary   | text    | Human-readable event summary                        |
| before_json| jsonb  | State before the change (nullable)                  |
| after_json | jsonb  | State after the change (nullable)                   |
| created_at | timestamptz | Auto-set. **Never updated.**                  |

**Invariant**: `audit_events` is insert-only. No UPDATE or DELETE is ever issued against this table.

---

### `imports` — Import job records

| Column      | Type    | Notes                                             |
|------------|---------|---------------------------------------------------|
| id         | serial  | Primary key                                       |
| import_type| text    | entities, relationships, seed                     |
| status     | text    | pending, processing, completed, partial, failed   |
| total_rows | integer |                                                   |
| valid_rows | integer |                                                   |
| error_rows | integer |                                                   |
| created_at | timestamptz |                                               |
| completed_at| timestamptz|                                              |

### `import_rows` — Row-level validation detail

| Column     | Type    | Notes                                              |
|-----------|---------|-----------------------------------------------------|
| id        | serial  |                                                     |
| import_id | integer | FK → imports.id                                    |
| row_number| integer |                                                     |
| status    | text    | valid, invalid                                      |
| summary   | text    | Row description                                     |
| errors_json| jsonb  | Array of validation error strings                   |
| data_json  | jsonb  | Parsed row data                                     |

---

### `saved_views` — Persisted UI filter state

| Column    | Type    | Notes                                              |
|----------|---------|-----------------------------------------------------|
| id       | serial  |                                                     |
| name     | text    | User-visible name                                   |
| view_type| text    | entity_registry, graph                              |
| config_json| jsonb | Filter/config payload                              |
| created_at| timestamptz |                                                |

---

## Status Values

| Status    | Meaning |
|----------|---------|
| active   | Fully operational |
| warning  | Needs attention, still running |
| critical | Severely degraded, immediate attention required |
| down     | Offline, not producing |
| blocked  | Cannot proceed due to upstream dependency |
| delayed  | Behind schedule |
| pending  | Awaiting approval or action |
| inactive | Not in use but not archived |
| archived | Retired, kept for history |

---

## Seed Data — Apex Metal Works

The demo scenario (loaded via `POST /api/import/seed`) inserts:
- 21 object types, 18 link types, 10 action types
- 42 objects: 1 facility, 3 departments, 5 work centers, 4 machines, 3 materials, 1 purchased component, 4 manufactured parts, 3 suppliers, 3 customers, 2 sales orders, 3 production orders, 4 risks, 1 incident, 1 decision, 2 documents, 2 metrics
- 58 links across all 18 link type categories
- 5 workflow actions (3 completed, 2 pending_review)
- 8 audit events
- 6 saved views
