# API.md — Emergent Chaos Foundry API Reference

Base path: `/api`

All responses are JSON. All write operations are audited. Errors return `{ error: string, details?: unknown }`.

---

## Healthcheck

```
GET /api/healthz
→ { status: "ok", uptime: number }
```

---

## Object Types

```
GET /api/object-types
→ { objectTypes: ObjectType[] }

GET /api/object-types/:id
→ ObjectType

POST /api/object-types
Body: { name, slug, category, icon?, color?, description?, propertySchema? }
→ ObjectType

PATCH /api/object-types/:id
→ ObjectType

DELETE /api/object-types/:id
→ { success: true }
```

**ObjectType fields**: `id, name, slug, category, icon, color, description, propertySchema, createdAt`

---

## Link Types

```
GET /api/link-types
→ { linkTypes: LinkType[] }

GET /api/link-types/:id
→ LinkType

POST /api/link-types
Body: { name, slug, description?, isDirectional?, cardinality? }
→ LinkType

PATCH /api/link-types/:id
→ LinkType

DELETE /api/link-types/:id
→ { success: true }
```

---

## Objects (Entities)

```
GET /api/objects
Query params:
  type=<slug>          filter by object type slug
  status=<status>      filter by status (active|warning|critical|down|blocked|pending…)
  search=<text>        full-text search on name and description
  limit=<n>            default 200
  offset=<n>           default 0
→ { objects: Object[], total: number }

GET /api/objects/:id
→ Object

POST /api/objects
Body: { objectTypeId, name, description?, status?, lifecycleState?, owner?, location?,
        externalId?, riskScore?, priority?, confidenceScore?, propertiesJson?, tagsJson? }
→ Object

PATCH /api/objects/:id
Body: Partial<above>
→ Object

DELETE /api/objects/:id
→ { success: true }
```

**Object fields**: `id, objectTypeId, objectTypeName, objectTypeSlug, name, description, status, lifecycleState, owner, location, externalId, riskScore, priority, confidenceScore, linkCount, propertiesJson, tagsJson, createdAt, updatedAt`

---

## Links (Relationships)

```
GET /api/links
Query params:
  fromObjectId=<id>
  toObjectId=<id>
  linkTypeId=<id>
  limit=<n>
→ { links: Link[] }

GET /api/links/:id
→ Link

POST /api/links
Body: { linkTypeId, fromObjectId, toObjectId, description?, strength?, confidenceScore?, sourceSystem? }
→ Link

PATCH /api/links/:id
→ Link

DELETE /api/links/:id
→ { success: true }
```

---

## Dashboard

```
GET /api/dashboard/stats
→ {
    totalObjects: number,
    totalLinks: number,
    downObjects: number,
    blockedObjects: number,
    criticalObjects: number,
    warningObjects: number,
    pendingWorkflowActions: number,
    recentActionsCount: number,
    objectsByType: { typeSlug, typeName, count }[],
    topRiskObjects: Object[]
  }
```

---

## Ontology Graph

```
GET /api/graph/data
Query params:
  type=<slug>          filter nodes to single type (all edges still returned)
  status=<status>      filter nodes by status
→ {
    nodes: GraphNode[],
    edges: GraphEdge[]
  }
```

**GraphNode**: `id, objectId, label, typeKey, typeLabel, status, color, riskScore, linkCount, x?, y?`
**GraphEdge**: `id, source, target, linkTypeKey, label`

---

## Risk Intelligence

```
GET /api/risks/findings
→ {
    findings: RiskFinding[],
    generatedAt: string
  }

GET /api/risks/summary
→ { highRiskCount, mediumRiskCount, lowRiskCount, criticalObjects: Object[] }

GET /api/risks/bottlenecks
→ { bottlenecks: Object[] }

GET /api/risks/impact/:objectId
→ { impactPath: Object[], depth: number }
```

**RiskFinding fields**: `id, category, severity, title, description, triggerReason, affectedObjectId, affectedObjectName, affectedObjectType, recommendedAction, confidence`

**Severity values**: `critical | high | medium | low`
**Categories**: `Blocked Orders | Machine Downtime Impact | High-Priority Risks | Supplier Dependency Gaps | Missing Material Links | Unresolved Incidents`

---

## Workflow Actions

```
GET /api/workflow-actions
Query params:
  status=<status>    pending_review|approved|rejected|completed|failed|draft
→ { actions: WorkflowAction[] }

POST /api/workflow-actions
Body: { actionTypeId, targetObjectId?, requestedBy, payloadJson? }
→ WorkflowAction

POST /api/workflow-actions/:id/review
Body: { decision: "approve"|"reject", reviewedBy: string, notes?: string }
→ WorkflowAction
```

**WorkflowAction fields**: `id, actionTypeId, actionTypeName, actionTypeSlug, requiresReview, targetObjectId, targetObjectName, targetObjectType, status, requestedBy, reviewedBy, payloadJson, resultJson, createdAt, reviewedAt, completedAt`

---

## Action Types

```
GET /api/action-types
→ { actionTypes: ActionType[] }
```

**ActionType fields**: `id, name, slug, description, requiresReview`

Built-in action types: `mark_machine_down, restore_machine, block_production_order, release_production_order, escalate_risk, resolve_risk, add_supplier_dependency, assign_owner, approve_decision, archive_object`

---

## Audit Events

```
GET /api/audit-events
Query params:
  eventType=<type>
  actor=<name>
  objectId=<id>
  from=<ISO date>
  to=<ISO date>
  limit=<n>
→ { events: AuditEvent[], total: number }
```

**AuditEvent fields**: `id, eventType, actor, objectId, linkId, actionId, summary, beforeJson, afterJson, createdAt`

---

## Ontology Entity Detail

```
GET /api/ontology/entity/:id
→ {
    object: Object,
    outboundLinks: Link[],
    inboundLinks: Link[],
    recentAuditEvents: AuditEvent[]
  }
```

---

## Executive Briefing

```
GET /api/briefing
→ {
    generatedAt: string,
    operationalState: { ... },
    attentionItems: AttentionItem[],
    dependencyExposure: { ... },
    dataConfidence: { ... },
    decisionQueue: { ... },
    executiveSummary: string
  }
```

---

## Ontology Intelligence Lab

```
GET /api/intelligence/templates
→ PromptTemplate[]   (array, 10 templates)

GET /api/intelligence/templates/:id
→ PromptTemplate

GET /api/intelligence/context/:objectId
→ {
    object: Object,
    outboundLinks: Link[],
    inboundLinks: Link[],
    linkedRisks: RiskFinding[],
    linkedOrders: Object[],
    linkedSuppliers: Object[],
    recentAuditEvents: AuditEvent[],
    impactPath: Object[],
    assembledAt: string
  }

POST /api/intelligence/preview
Body: { objectId: number, templateId: string }
→ {
    templateName: string,
    objectName: string,
    objectType: string,
    renderedPrompt: string,
    estimatedTokens: number,
    contextSummary: { inboundLinkCount, outboundLinkCount, linkedRiskCount,
                      linkedOrderCount, linkedSupplierCount,
                      recentAuditEventCount, impactPathDepth },
    generatedAt: string,
    warning: string
  }

GET /api/intelligence/simulate/:objectId/:templateId
→ {
    simulated: true,
    disclaimer: string,
    templateName: string,
    objectName: string,
    output: string,
    generatedAt: string
  }
```

---

## Data Import Pipeline

```
POST /api/import/entities
Body: { csvData: string, preview: boolean }
→ { preview, totalRows, validCount, invalidCount, message, importId?, rows: ImportRow[] }

POST /api/import/relationships
Body: { csvData: string, preview: boolean }
→ same shape as above

POST /api/import/seed
→ { success: true, created: number, errors: [], message: string }

GET /api/import/history
→ { imports: Import[] }

GET /api/import/:id/rows
→ { rows: ImportRow[] }
```

### Entity CSV format

```csv
object_type,external_id,name,description,status,priority,owner,location,confidence_score,tags,properties_json
machine,MCH-010,My Machine,Description here,active,high,Owner Name,Location,100,tag1|tag2,{"model":"X"}
```

### Relationship CSV format

```csv
from_external_id,relationship_type,to_external_id,description,strength,confidence_score,source_system,properties_json
MCH-010,located_in,WC-001,Machine is in work center,100,100,,{}
```

---

## Saved Views

```
GET /api/saved-views
→ { savedViews: SavedView[] }

POST /api/saved-views
Body: { name, viewType, configJson }
→ SavedView

DELETE /api/saved-views/:id
→ { success: true }
```
