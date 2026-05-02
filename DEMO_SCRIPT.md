# DEMO_SCRIPT.md — Emergent Chaos Foundry Live Demo

## Setup (2 minutes)

1. Open the app at your Replit URL
2. If the platform is empty, go to **Import Center** and click **Seed Demo Data**
3. You should see: 25 objects, 29 relationships seeded across a full automotive manufacturing ontology

---

## Demo Flow (~15 minutes)

### 1. Dashboard — The Operations Snapshot (2 min)

**What to show:**
- Platform Overview cards: Total Objects, Relationships, Critical Objects (5), Recent Actions
- Top Risks panel — note the critical risk scores: 88, 82, 80
- Objects by Type breakdown — full coverage across 13 operational categories
- Recent Activity feed at the bottom

**What to say:**
> "Every time a manufacturing operation changes state — a risk is flagged, a supplier is linked, a machine goes critical — the entire ontology reflects that change. This is the command view."

---

### 2. Entity Registry — The Full Object Inventory (2 min)

**What to show:**
- Navigate to **Entity Registry**
- Filter by Type: "Risk" — shows 3 risks with color-coded status badges
- Filter by Status: "Critical" — shows 5 critical objects
- Search for "ArcelorMittal" — click through to open the supplier detail

**What to say:**
> "Every object in the operation is queryable. You can filter by type, status, or search by name. This replaces the 12-tab spreadsheet your ops team uses today."

---

### 3. Object Detail — The Full Operational Context (3 min)

**What to show (ArcelorMittal NA):**
- Type badge: Supplier
- Properties: Country, Tier, Quality Rating (82), On-Time Delivery (78%) — below standard
- Status badge: Warning
- Inbound Links: Steel coil supplied by this vendor, door panel depends on it
- Outbound Links: Connected to purchase order PO-2024-0392
- Audit trail at the bottom: creation and import actions

**Navigate to Single-Source Steel Supply Risk:**
- Risk score: 88 — highest in the system
- Affected objects: ArcelorMittal, AHSS Steel Coil, PO-2024-0392
- Mitigated by: DEC-2024-047 Dual-Source Steel Qualification decision

**What to say:**
> "This is the ontology working. A single risk object is connected to a supplier, a material, an order, and a decision — you can trace the entire dependency chain from one screen."

---

### 4. Graph Explorer — The Relationship Map (3 min)

**What to show:**
- Navigate to **Graph Explorer**
- Default view shows the full object graph — nodes colored by type, edges labeled by relationship type
- Click a node (e.g. Body Weld work center) — highlight its connections
- Filter by Type: "Risk" — shows risk objects and everything they're connected to
- Use Root Object ID filter: enter the ID of the FANUC robot to see its depth-2 neighborhood

**What to say:**
> "This is the ontology as a graph. Not a static org chart — a live dependency map. Every node is a real database object. Every edge is a real relationship you created or imported."

---

### 5. Risk Review — The Intelligence Layer (2 min)

**What to show:**
- Navigate to **Risk Review**
- High/Medium/Low risk counts at the top
- Critical Objects list with scores
- Bottleneck Analysis: Body Weld and FANUC robot appear as bottlenecks (high link density + critical status)
- Missing Links panel: any isolated objects or risks with no connections

**What to say:**
> "This isn't a risk register you fill in manually. The system computes risk exposure from the ontology — link density, object status, explicit risk scores — and surfaces the bottlenecks automatically."

---

### 6. Create a New Object + Link (2 min)

**What to show:**
- Go to **Entity Registry** → click **Create Object**
- Create a new Risk: "Chip Shortage — MCU Supply" / type: Risk / status: Warning / risk score: 70
- Save it — observe it appears in the registry
- Go to **Relationships** → Create Link → from the new risk → to a supplier or machine
- Navigate back to the new risk's detail page — the link appears immediately

**What to say:**
> "You just modeled a new operational risk, linked it to the supply chain it affects, and the graph updated in real time. That's an ontology action — recorded, traceable, and queryable."

---

### 7. Action Center — The Audit Trail (1 min)

**What to show:**
- Navigate to **Action Center**
- Every create, update, link, and import action is logged with timestamp, actor, and description
- Filter by Action Type: "link" or "create"

**What to say:**
> "Every action in the system is auditable. You know who changed what, when, and why. This is the foundation for SOX compliance, quality management, and root cause analysis."

---

### 8. Import Center (1 min)

**What to show:**
- Navigate to **Import Center**
- Show the CSV import form — explain the field mapping
- Re-seed demo data if you want to reset for another run

**What to say:**
> "Importing your existing data takes a CSV export from your ERP or spreadsheet. The system maps columns to object fields and ingests everything in seconds."

---

## Closing (30 seconds)

> "What you've seen is a working industrial ontology platform backed by a real database, with real relationships, real risk intelligence, and a complete audit trail. This is the foundation layer — on top of this, you can wire in ERP/MES feeds, run LLM-assisted analysis on the graph, trigger alerts when risk scores cross thresholds, or build custom views for specific operational roles. The data model and API are production-ready."
