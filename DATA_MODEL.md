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

## Governance Tables

### `governance_flags` — Ontology quality issues detected by the scan engine

| Column                | Type      | Notes                                                    |
|----------------------|-----------|----------------------------------------------------------|
| id                   | serial    | Primary key                                             |
| severity             | text      | critical \| high \| medium \| low \| informational      |
| category             | text      | duplicate \| incomplete \| stale \| low_confidence \| topology \| governance \| data_quality |
| title                | text      | Short issue title                                        |
| explanation          | text      | Full plain-English explanation of the issue              |
| suggested_remediation| text      | Actionable fix recommendation                            |
| status               | text      | open \| reviewed \| snoozed \| resolved \| dismissed    |
| owner                | text      | Assigned owner (nullable)                                |
| affected_object_id   | integer   | FK → objects (nullable)                                  |
| affected_link_id     | integer   | FK → links (nullable)                                    |
| affected_object_name | text      | Denormalized object name for quick display               |
| affected_type_key    | text      | Denormalized type slug                                   |
| fingerprint_key      | text      | Unique per-issue key; prevents duplicate open flags      |
| detection_rule       | text      | Rule identifier (e.g. `material_no_supplier`)            |
| meta_json            | jsonb     | Rule-specific metadata                                   |
| created_at           | timestamp | When the flag was first detected                         |
| updated_at           | timestamp | Last status change                                       |
| resolved_at          | timestamp | When resolved (nullable)                                 |
| snoozed_until        | timestamp | Snooze expiry (nullable)                                 |

### `governance_proposals` — Bundled cleanup proposals

| Column           | Type      | Notes                                                    |
|-----------------|-----------|----------------------------------------------------------|
| id               | serial    | Primary key                                             |
| name             | text      | Proposal name                                            |
| description      | text      | Optional description                                     |
| proposed_by      | text      | Actor who created the proposal                           |
| reviewer         | text      | Assigned reviewer (nullable)                             |
| status           | text      | draft \| pending_review \| approved \| rejected \| completed |
| risk_level       | text      | low \| medium \| high \| critical                        |
| proposed_changes | text      | Free-text description of planned changes                 |
| meta_json        | jsonb     | Additional metadata                                      |
| created_at       | timestamp |                                                          |
| reviewed_at      | timestamp | When approved/rejected (nullable)                        |
| completed_at     | timestamp | When completed (nullable)                                |

### `governance_proposal_items` — Junction between proposals and flags

| Column       | Type    | Notes                  |
|-------------|---------|------------------------|
| id           | serial  | Primary key            |
| proposal_id  | integer | FK → governance_proposals |
| flag_id      | integer | FK → governance_flags  |
| note         | text    | Optional note          |
| created_at   | timestamp |                      |

**Scan engine detection rules (19 total):**
- `duplicate_object_name_same_type` — same name within same type
- `unknown_status` — status not in recognized set
- `missing_owner` — owner-required types without owner
- `low_confidence_object` — object confidence < 60%
- `low_confidence_link` — link confidence < 60%
- `active_no_incoming_links` — non-leaf active objects with no inbound edges
- `active_no_outgoing_links` — non-root active objects with no outbound edges
- `risk_no_owner` — risks without assigned owner
- `risk_no_affected_object` — risks with no links at all
- `incident_no_owner` — incidents without owner
- `incident_no_context_link` — incidents not linked to machine/work_center/order/risk
- `stale_decision` — decisions in proposed/draft state for ≥14 days
- `archived_object_active_link` — archived objects still participating in links
- `production_order_no_sales_order` — POs not linked to any SO
- `manufactured_part_no_material` — manufactured parts with no material/component links
- `material_no_supplier` — materials/components with no supplier link
- `work_center_no_machine` — work centers with no machine links
- `machine_no_work_center` — machines not assigned to any work center
- `import_repeated_validation_errors` — import batches with ≥3 error rows

---

## Workflow Studio Tables

### `workflow_definitions` — configured operational work queues

| Column                | Type      | Notes                                                          |
|----------------------|-----------|----------------------------------------------------------------|
| id                   | serial    | Primary key                                                    |
| name                 | text      | Workflow name                                                  |
| description          | text      | Purpose description (nullable)                                 |
| source_type          | text      | ontology_objects \| risk_findings \| governance_flags \| actions \| incidents \| decisions |
| filter_config_json   | jsonb     | Source-specific filter rules evaluated at run time             |
| visible_fields_json  | jsonb     | Ordered list of fields shown in the task inbox                 |
| allowed_actions_json | jsonb     | Actions available on each generated task                       |
| escalation_rules_json| jsonb     | Optional auto-escalation config (autoEscalateAfterDays, escalateTo) |
| status               | text      | active \| paused \| archived                                   |
| owner                | text      | Assigned owner (nullable)                                      |
| is_template          | boolean   | True for the 8 pre-built templates                             |
| last_run_at          | timestamp | Last run timestamp (nullable)                                  |
| last_run_count       | integer   | Number of tasks created on last run                            |
| created_at           | timestamp |                                                                |
| updated_at           | timestamp |                                                                |

**Filter config by source type:**
- `ontology_objects` — `typeKey` (string or array), `status[]`, `priority[]`, `riskScoreMin`, `confidenceScoreMax`
- `risk_findings` — `severity[]`, `status[]`
- `governance_flags` — `status[]`, `category[]`, `severity[]`
- `actions` — `status[]`
- `incidents` / `decisions` — `status[]`

### `workflow_tasks` — work items generated by workflow runs

| Column              | Type      | Notes                                                    |
|--------------------|-----------|----------------------------------------------------------|
| id                  | serial    | Primary key                                             |
| workflow_id         | integer   | FK → workflow_definitions (cascade delete)              |
| source_record_type  | text      | Matches workflow source_type                             |
| source_record_id    | integer   | ID in the source table                                   |
| title               | text      | Generated task title                                     |
| explanation         | text      | Plain-English explanation of why this task exists        |
| severity            | text      | critical \| high \| medium \| low \| informational      |
| status              | text      | open \| in_progress \| waiting_review \| completed \| dismissed |
| owner               | text      | Assigned owner (nullable)                                |
| due_date            | timestamp | Optional due date (nullable)                             |
| recommended_action  | text      | Suggested next step                                      |
| meta_json           | jsonb     | Source-specific metadata                                 |
| created_at          | timestamp |                                                          |
| updated_at          | timestamp |                                                          |
| completed_at        | timestamp | When completed (nullable)                                |

**Dedup rule**: a workflow run never creates a second task for the same `(workflow_id, source_record_type, source_record_id)` while one task is in `open`, `in_progress`, or `waiting_review` status.

**Pre-built templates (8):**
1. Machine Downtime Triage — ontology_objects, typeKey: machine, status: [down, blocked]
2. Blocked Order Review — ontology_objects, typeKey: [production_order, sales_order], status: [blocked, delayed]
3. Supplier Dependency Cleanup — ontology_objects, typeKey: supplier, confidenceScoreMax: 80
4. Missing Material Link Cleanup — governance_flags, category: [incomplete]
5. Risk Escalation Review — risk_findings, severity: [critical, high]
6. Incident Resolution Review — incidents, status: [active]
7. Decision Approval Queue — actions, status: [pending_review]
8. Governance Cleanup Queue — governance_flags, status: [open]

---

## Seed Data — Apex Metal Works

The demo scenario (loaded via `POST /api/import/seed`) inserts:
- 21 object types, 18 link types, 10 action types
- 42 objects: 1 facility, 3 departments, 5 work centers, 4 machines, 3 materials, 1 purchased component, 4 manufactured parts, 3 suppliers, 3 customers, 2 sales orders, 3 production orders, 4 risks, 1 incident, 1 decision, 2 documents, 2 metrics
- 58 links across all 18 link type categories
- 5 workflow actions (3 completed, 2 pending_review)
- 8 audit events
- 6 saved views
