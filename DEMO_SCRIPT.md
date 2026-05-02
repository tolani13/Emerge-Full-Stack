# Emergent Chaos Foundry — Demo Script

**Company**: Apex Metal Works — industrial sheet-metal fabricator making ducting and dust-collection components.

**Today's crisis**: Laser Cutter 1 went down at 06:15 with a servo fault. It is the primary cutting machine for Duct Branch Assemblies. Production Order PO-2001 is now blocked. Sales Order SO-1001 — an urgent order for Industrial Dust Systems Co. — is due in 6 days. The repair ETA is 8 days. A decision to route through backup equipment is pending human approval.

**Demo reset**: Go to **Data Pipeline Center** (`/pipeline`) → click **Reset to Demo Scenario** at the top to restore all seed data instantly.

---

## 3-Minute Demo (Investor / Executive)

**Goal**: Show that the system gives full situational awareness in seconds — no phone calls, no spreadsheets.

1. **Command Dashboard** (`/`)
   - Point to the red metrics: 1 machine DOWN, 1 order BLOCKED, 2 pending actions.
   - Read the situation bar aloud: *"Laser Cutter 1 is offline — production capacity reduced. PO-2001 blocked. SO-1001 (Industrial Dust Systems Co., due in 6 days) is at risk."*
   - "You would normally find this out via phone calls and spreadsheets. Here it's live, computed from the operational graph."

2. **Risk Review** (`/risks`)
   - Click **Laser Downtime Threatens Urgent Customer Order** (CRITICAL, risk score 92).
   - Show: trigger reason, affected objects, impact depth, recommended action.
   - "Every risk knows which orders, machines, and customers it touches. No manual entry."

3. **Action Center** (`/actions`)
   - Show 2 pending actions awaiting review. Point to **Approve DEC-001 — Backup Cutting Route**.
   - Click Approve → system records who approved, when, and what changed.
   - "Maker-checker governance. No change without a named approver and an audit trail."

4. **Audit Log** (`/audit`)
   - Show the trail: machine marked down → order blocked → risk escalated → action approved.
   - "Every change is immutable. This is your compliance record by default."

**Close**: "Three minutes. You know what's broken, why it matters, what the options are, who approved the decision, and what the audit trail says. That's Emergent Chaos Foundry."

---

## 7-Minute Demo (Operations Leader / Plant Manager)

**Goal**: Walk the causal chain from machine failure to customer impact.

1. **Command Dashboard** (`/`)
   - Read situation bar. Note the blocked count and pending actions.
   - Click **Full Briefing →** to show the executive narrative auto-generated from live data.

2. **Entity Detail: Laser Cutter 1** (`/entities` → search "Laser Cutter 1")
   - Status: DOWN. Risk Score: 91/100.
   - **Links** tab: located in Cutting Work Center. Blocks PO-2001. Caused INC-001. Documented by SOP-CUT-001.
   - **Audit** tab: timeline — down at 06:15, order blocked at 07:00, risk escalated at 08:00.
   - "Seven links. One machine failure — and the system already knows which order is blocked and which customer is at risk."

3. **Ontology Graph** (`/graph`)
   - Show the dependency network. Trace the chain: **Laser Cutter 1 → Cutting WC → PO-2001 → SO-1001 → Industrial Dust Systems Co.**
   - Also show the supplier gap: Backup Steel Supplier has no links — it exists in the system but isn't yet qualified for any material.
   - "This is your full impact path in one view."

4. **Risk Review** (`/risks`)
   - Walk all 4 findings: CRITICAL, HIGH, HIGH, MEDIUM.
   - Point to RSK-003: *"Missing material link on Welded Transition — risk analysis may be incomplete for this part."*
   - "This is a data-quality gap the system detected automatically. No one wrote this rule specifically for Welded Transition."

5. **Object Explorer** (`/explorer`)
   - Filter to `status: blocked` + `type: production_order` → one result, PO-2001, risk score 92.
   - Click the row → right-side detail drawer slides in: shows inbound/outbound links, audit trail, integration buttons.
   - Click "Open Full Detail" → entity detail page.
   - Back in Explorer: select Laser Cutter 1 + Cutting Work Center → Compare. Show inbound/outbound counts side-by-side.
   - Export selected as CSV. "Any analyst can pull a structured export in one click — no API access needed."

6. **Governance Center** (`/governance`)
   - Click **Run Governance Scan** → 24 flags appear in under 2 seconds.
   - Summary strip shows: 0 critical · 1 high · 5 medium · 18 low.
   - Show the HIGH flag: *"Material with no supplier: Gasket Material"* — a real supply gap.
   - Click the flag → detail drawer opens: explanation, suggested remediation, audit events, action buttons.
   - Select 3 flags → click **Create Proposal** → name it "Initial Cleanup — Missing Links" → create.
   - Switch to **Proposals** tab → show the draft. Click **Submit for Review** → click **Approve**.
   - "The governance scan just showed you where the knowledge graph is unreliable — before those gaps cause a miss."

7. **Workflow Studio** (`/workflow-studio`)
   - Go to **Templates** tab → show 8 pre-built templates. Click **Run This Workflow** on "Governance Cleanup Queue".
   - Switch to **Task Inbox** → 34 tasks appear: 3 critical, 1 high, 12 medium, 18 low.
   - Click the `critical: 3` chip → inbox filters to critical tasks only.
   - On a governance flag task → click **Assign** → type "Dave Kowalski" → Assign.
   - Click **In Progress** → status changes to blue "in progress".
   - Click **Complete** → task disappears from active queue. Completed count increments.
   - Go to **Audit Log** → show the workflow.run, workflow_task.owner_assigned, workflow_task.status_changed, workflow_task.completed events.
   - "Every operational task is generated from real ontology state. No manual entry. No stale tickets."

8. **Action Center** (`/actions`)
   - Show completed actions (machine marked down at 06:30, order blocked at 07:15).
   - Show pending: **Approve DEC-001** and **Release PO-2001**.
   - Approve DEC-001. The audit log entry appears immediately.

8. **Executive Briefing** (`/briefing`)
   - Show auto-generated narrative. Point to: operational state, attention items, dependency exposure, decision queue.
   - "Generated from live ontology data every time you load it. No templates, no manual writing."

9. **Intelligence Lab** (`/intelligence`)
   - **Dry Run** tab → select Laser Cutter 1, template "Entity Impact Summary" → Generate Prompt Preview.
   - Show rendered prompt with context summary (inbound links, outbound links, risk findings, impact depth).
   - Click **Simulated Output** — clearly labelled SIMULATED.
   - "Zero AI calls today. But when we connect an LLM, this is exactly what it will receive — and every output becomes a proposal requiring human review."

---

## 15-Minute Demo (Technical Architect / CTO)

**Goal**: Explain the full system architecture and how all layers connect.

### Part 1: Data Model (3 min)

- Open **Object Explorer** (`/explorer`). This is the walk-up analysis interface.
  - The summary strip at the top reads live: "42 objects · 11 high-risk · 9 blocked/down · 2 isolated."
  - Filter by type "Machine" — instantly shows 4 machines with their statuses, risk scores, and link counts.
  - Switch to "blocked" status filter — see the 4 blocked/down objects sorted by risk score.
  - Search "laser" — 11 objects found because descriptions, tags, and external IDs all searched simultaneously.
  - Select Laser Cutter 1 + PO-2001 → click **Compare** → side-by-side property comparison with link counts, risk scores, and recent audit events.
  - "Every analyst question that used to be a phone call or a spreadsheet is now 3 clicks."

- Open **Entity Registry** (`/entities`). Show all 21 object types.
- "Every entity has: a typed property schema, lifecycle state, operational status, risk score, link count, and confidence score. Relationships are first-class objects with their own type, direction, cardinality, and strength."

- Open **Relationship Manager** (`/relationships`). Show link types: Located In, Blocks, Fulfills, Supplies, Routes Through, Risks.
- "The graph schema is explicit. No implicit joins. Every edge has a governed meaning."

### Part 2: Causal Chain (3 min)

- Open **Entity Detail: PO-2001** (filter blocked production orders).
- **Links** tab: routes through Cutting WC, fulfills SO-1001, is blocked by Laser Cutter 1, is targeted by RSK-001.
- **Audit** tab: created, then blocked with reason and actor recorded.

- Open **Entity Detail: Laser Cutter 1**.
- Outbound links: blocks PO-2001, caused INC-001.
- Inbound links: located in Cutting WC, documented by SOP-CUT-001, targeted by RSK-001.
- Risk score 91 — computed by the rule engine from entity status and graph context.

### Part 3: Risk Engine (2 min)

- Open **Risk Review** (`/risks`). Show all 4 findings.
- "No ML. Every finding has a trigger reason in plain English. Fully explainable. Fully auditable."
- Walk RSK-003: Missing Material Link — data quality detection from graph topology.
- Walk RSK-004: Weld Cell 3 quality warning — triggered by status pattern on a machine plus linked order.
- "The risk engine is pure deterministic functions. Same inputs → same outputs. Testable. Debuggable."

### Part 4: Governance Layer (3 min)

- Open **Action Center** (`/actions`).
- Show completed actions. Click **Mark Machine Down** — show payload (fault code, timestamp), result (status before → after).
- Click **Approve DEC-001** (pending). Approve. Show the audit event created instantly.
- "Every write goes through a typed action. Actions can require review. Reviews are named and timestamped. The audit trail is append-only."

- Open **Audit Log** (`/audit`). Show immutable trail.

### Part 5: AI Readiness (2 min)

- Open **Intelligence Lab** (`/intelligence`).
- **Templates** tab — 10 templates across 6 categories: impact analysis, risk explanation, supply chain, data quality, reporting, governance.
- **Dry Run** tab → select SO-1001, "Customer Order Impact Analysis" → Generate Preview.
- Show: context summary (entity type, link counts, risk findings, impact depth, recent audit events).
- Show: rendered prompt — exactly what an LLM would receive.
- **Guardrails** tab — walk 5 guardrails (observation-only, human-in-loop, no autonomous writes, auditability, scope control).
- "When we connect an LLM, its output becomes a proposal. Proposals need human approval. Every approved action creates an audit entry. The LLM is a reasoning assistant, not an autonomous actor."

### Part 6: Data Pipeline (2 min)

- Open **Data Pipeline Center** (`/pipeline`).
- Show CSV entity import format and validation flow (preview → commit).
- Show the **Reset to Demo Scenario** button — reloads all 40+ objects, 60+ links, and 5 workflow actions.
- "This is how you connect ERP, MES, or CMMS. Any system that can export CSV can feed the ontology. We also support direct API ingestion for real-time updates."

---

## System Architecture Reference

```
Frontend (React 19, Vite, Tailwind CSS 4)
  └── TanStack Query — data fetching, caching, optimistic updates
  └── Wouter — lightweight client-side routing
  └── Radix UI / Shadcn — accessible component primitives
  └── Framer Motion — transitions and animated states

API Server (Node.js, Express 5)
  └── OpenAPI 3.1 spec → Zod validation → Orval-generated client hooks
  └── Pino structured logging
  └── Route handlers → service layer → Drizzle ORM

Database (PostgreSQL, Drizzle ORM)
  ├── object_types      — entity type schemas (21 types)
  ├── objects           — all entities (machines, orders, risks, etc.)
  ├── link_types        — relationship type schemas (18 types)
  ├── links             — all relationships with strength + confidence
  ├── action_types      — governance action schemas (10 types)
  ├── workflow_actions  — maker-checker action queue with review state
  ├── audit_events      — append-only immutable event log
  ├── imports / rows    — CSV ingestion pipeline with validation
  └── saved_views       — persisted UI filter / graph state

Risk Engine (deterministic, server-side, zero ML)
  └── 10+ rule categories → findings with severity, trigger reason, recommended action
  └── Risk score computed from entity status + linked object statuses
  └── Fully explainable — every finding cites its trigger logic

Intelligence Layer (AI-ready, zero external calls in demo)
  └── Prompt template registry (10 templates, 6 categories)
  └── Context builder (entity + links + risks + recent audit events)
  └── Dry-run preview (renders full prompt, no API call)
  └── Simulated output (deterministic demo output, clearly labelled SIMULATED)
  └── Guardrail architecture (read-only AI, human-in-loop, audit on every approved action)
```

**Key design decisions**:
- **Contract-first API**: OpenAPI → Zod schemas → generated React Query hooks. Client and server share types by construction.
- **Typed directed graph**: every edge has a governed type, direction, and cardinality. No implicit relationships.
- **Append-only audit log**: `audit_events` is insert-only. No updates or deletes.
- **Maker-checker enforced at API layer**: workflow actions with `requiresReview: true` cannot execute without a reviewer.
- **Risk engine is pure functions**: same ontology state → same risk findings. Deterministic, testable.
- **AI layer is read-only**: Intelligence endpoints never write to the ontology. Output is a proposal only.

---

## Executive Explanation (Non-Technical Audience)

**The problem**: Manufacturing operational knowledge lives in people's heads, spreadsheets, and disconnected systems. When a machine breaks, a supplier is late, or a customer order is at risk — you find out by phone call. By the time you have the full picture, you've already lost time.

**Emergent Chaos Foundry** is an operational knowledge graph. Every entity that matters — machines, orders, suppliers, customers, risks — is a node. Every relationship — "this machine blocks this order," "this order fulfills this customer commitment," "this supplier is the only source for this component" — is an edge.

When something changes, the system immediately shows you:
- What broke and why
- What it's connected to
- Which customer commitment is at risk
- What your options are
- Who needs to make a decision

Every decision goes through a governance workflow: someone proposes an action, someone approves it, and the system records both — with a full, immutable audit trail.

When you're ready to add AI, language models can read the full context of any situation and draft a recommendation. The human always reviews. The human always approves. The audit trail always records who decided what.

**Operational intelligence without the guesswork.**
