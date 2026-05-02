# DATA_MODEL.md — Emergent Chaos Foundry

## Database Tables

### `objects` — All ontology object instances

| Column       | Type      | Notes                                               |
|-------------|-----------|-----------------------------------------------------|
| id           | serial PK |                                                     |
| type_key     | text      | References an ObjectType key (e.g. "machine")       |
| name         | text      | Human-readable name                                 |
| description  | text      | Optional description                                |
| status       | text      | active, inactive, warning, critical, archived       |
| owner        | text      | Responsible person or team                          |
| tags         | jsonb     | Array of string tags                                |
| properties   | jsonb     | Type-specific fields (varies by object type)        |
| risk_score   | integer   | Computed 0–100 risk score                           |
| link_count   | integer   | Denormalized count of relationships                 |
| created_at   | timestamp |                                                     |
| updated_at   | timestamp |                                                     |

### `links` — Relationships between objects

| Column         | Type      | Notes                                             |
|---------------|-----------|---------------------------------------------------|
| id             | serial PK |                                                   |
| link_type_key  | text      | References a LinkType key (e.g. "contains")       |
| from_object_id | integer   | FK → objects.id (CASCADE DELETE)                  |
| to_object_id   | integer   | FK → objects.id (CASCADE DELETE)                  |
| properties     | jsonb     | Optional relationship-specific properties          |
| created_at     | timestamp |                                                   |

### `actions` — Audit log

| Column      | Type      | Notes                                              |
|------------|-----------|-----------------------------------------------------|
| id          | serial PK |                                                     |
| action_type | text      | create, update, delete, link, unlink, status_change, import |
| object_id   | integer   | Nullable — the object this action pertains to       |
| object_name | text      | Snapshot of the name at time of action              |
| object_type | text      | Snapshot of the type at time of action              |
| description | text      | Human-readable action description                   |
| actor       | text      | Who performed the action (user, system)             |
| metadata    | jsonb     | Additional context (changed fields, linked IDs, etc.) |
| created_at  | timestamp |                                                     |

---

## Object Types (Static Configuration)

Object types are defined in code (`src/routes/objectTypes.ts`) and served via `GET /api/object-types`. Each type defines a `propertySchema` describing the JSONB fields that belong to instances of that type.

| Type Key    | Label          | Domain Role                                         |
|------------|----------------|-----------------------------------------------------|
| facility    | Facility       | Physical plant or warehouse location                |
| work_center | Work Center    | Operational area within a facility                  |
| machine     | Machine        | Physical equipment or production asset              |
| process     | Process        | Manufacturing operation or step                     |
| material    | Material       | Raw material or input component                     |
| part        | Part           | Manufactured or purchased assembly                  |
| supplier    | Supplier       | External vendor                                     |
| customer    | Customer       | End buyer or OEM                                    |
| order       | Order          | Production or purchase order                        |
| risk        | Risk           | Operational, supply, or quality risk                |
| incident    | Incident       | Quality escape, safety event, or disruption         |
| document    | Document       | Specification, procedure, or drawing                |
| decision    | Decision       | Recorded operational decision with rationale        |

---

## Link Types (Static Configuration)

Link types are defined in code (`src/routes/linkTypes.ts`) and served via `GET /api/link-types`.

| Key             | Label           | Semantics                                         |
|----------------|-----------------|---------------------------------------------------|
| contains        | Contains        | Facility → WorkCenter/Machine                     |
| houses          | Houses          | WorkCenter → Machine                              |
| executes        | Executes        | Machine → Process                                 |
| produces        | Produces        | Process → Part/Material                           |
| consumes        | Consumes        | Process → Material                                |
| supplied_by     | Supplied By     | Material/Part → Supplier                          |
| ordered_by      | Ordered By      | Order → Customer                                  |
| orders          | Orders          | Order → Part                                      |
| affects         | Affects         | Risk/Incident → any operational object            |
| mitigated_by    | Mitigated By    | Risk → Decision/Document                          |
| governed_by     | Governed By     | Process/Part/Machine → Document                   |
| depends_on      | Depends On      | Process/Order → Process/Material/Part/Supplier    |
| triggered       | Triggered       | Incident → Risk/Process/Machine                   |
| investigated_by | Investigated By | Incident → Decision                               |
| relates_to      | Relates To      | Generic — any object to any object                |

---

## Demo Data — Automotive Manufacturing Scenario

The seed dataset (`POST /api/import/seed`) creates a complete industrial ontology representing an automotive parts manufacturer:

**Facilities:** Detroit Assembly Plant, Monterrey Stamping Facility  
**Work Centers:** Powertrain Assembly, Body Weld (critical), Quality Inspection  
**Machines:** FANUC R-2000iB Welding Robot (critical), Komatsu 400T Press (warning), Zeiss CMM  
**Processes:** Engine Block Machining, Body Panel Stamping, Spot Weld Assembly (critical)  
**Materials:** AHSS 780 Steel Coil, A380 Aluminum Alloy  
**Parts:** Door Inner Panel LH, Engine Mount Bracket  
**Suppliers:** ArcelorMittal NA (warning/single-source), Nemak Monterrey  
**Customers:** Ford Motor Company  
**Orders:** WO-2024-1847 Body Panels, PO-2024-0392 AHSS Steel  
**Risks:** Single-Source Steel Supply (critical, score 88), Welding Robot Downtime (critical, score 82), Monterrey Labor Action  
**Incidents:** INC-2024-0081 Panel Dimensional Escape  
**Decisions:** DEC-2024-047 Dual-Source Steel Qualification  

**29 relationships** connect these objects into a navigable operational graph.
