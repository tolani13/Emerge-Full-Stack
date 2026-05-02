# DEMO_SCRIPT.md — Emergent Chaos Foundry Live Demo

## Setup (2 minutes)

1. Open the app at your Replit URL
2. If the platform is empty, go to **Data Pipeline Center** and click **Initialize with Apex Automotive Data**
3. You should see: 46 objects, 56 relationships seeded across a full automotive manufacturing ontology

---

## Demo Flow (~18 minutes)

### 1. Command Dashboard — The Operations Snapshot (2 min)

**What to show:**
- Platform Overview cards: Total Objects, Relationships, Critical Objects, Recent Actions
- Top Risks panel — note critical risk scores: 92, 90, 88
- Objects by Type breakdown — 13 operational categories
- Recent Activity feed at the bottom

**What to say:**
> "Every time a manufacturing operation changes state — a risk is flagged, a supplier is linked, a machine goes critical — the entire ontology reflects that change in real time. This is the command view."

---

### 2. Entity Registry — The Full Object Inventory (2 min)

**What to show:**
- Navigate to **Entity Registry** — note "46 objects in the knowledge graph"
- Point out the column headers: Name, Type, Status, Priority, Owner, Location, Risk
- Show that every row has color-coded Status and Priority badges
- Filter by Type → **Machine** — 5 machines visible instantly
- Filter by Status → **Critical** — see only critical objects
- Filter by Priority → **Critical** — surfaces the most urgent items
- Search for "ArcelorMittal" — the supplier appears immediately
- Show that tags appear inline under each object name

**What to say:**
> "Every object in the operation is queryable from a single registry. You can filter by type, status, priority, owner, or search by name. This replaces the 12-tab spreadsheet your ops team uses today."

---

### 3. How to Open a Machine (2 min)

**What to show:**
- From the Entity Registry, filter Type → **Machine**
- Click **FANUC R-2000iB/165F Welding Robot #1** — opens the detail page
- Point to the red **DOWN** status banner at the top — it shows the full description immediately
- Core Properties: Owner = Mike Torres, Location = Body Weld Line, Risk Score = 88
- Tags: robot, welding, down, critical — the machine is self-describing

**What to say:**
> "This is what inspecting a real operational object looks like. Not a database row — full context: who owns it, where it lives, how risky it is, and exactly what's wrong with it right now."

---

### 4. How to See Affected Orders (2 min)

**Still on the FANUC Robot #1 detail page:**
- Scroll to the right panel → **Operational Context → Orders & Projects**
- You see **WO-2025-1847 — Body Side Assembly** with a **BLOCKED** badge and risk score 92
- The relationship label shows **BLOCKS** — the robot is blocking the production order
- Click the order name → opens WO-2025-1847 detail
- On the order detail, Operational Context → Machines shows the FANUC robot back as the cause

**What to say:**
> "The ontology knows that when Robot #1 goes down, it blocks the body weld production order. You didn't calculate that — you modeled the relationship. The impact is immediately visible without a single SQL query or manual report."

---

### 5. How to See Linked Risks (2 min)

**Navigate to the FANUC Robot #1 detail page:**
- Operational Context → **Risks & Incidents** shows 2 entries:
  - **Welding Robot Servo Failure Cascade** — Critical, risk score 88
  - **INC-2025-0012 — Robot #1 Servo Failure** — Active, risk score 85
- Click **Welding Robot Servo Failure Cascade** — opens the risk detail
- On the risk: description explains servo failure cascade threatening second robot
- Custom Properties show: impact 90, probability 65, mitigation plan on order
- Operational Context on the risk shows the machine, the order, and the work center all linked

**What to say:**
> "This is a live risk object with quantified impact and probability. It's connected to the machine that caused it, the order it's blocking, and the work center that's affected. One risk, full blast radius — visible in 2 clicks."

---

### 6. How to Explain Ontology Value to an Executive (2 min)

**Navigate to Executive Briefing:**
- The briefing auto-generates from live database state — no manual writing
- Shows: risk level, % critical objects, top risks with names and scores
- Operational alerts list the specific objects at risk with their status

**Then show the graph:**
- Navigate to **Ontology Graph**
- The default view shows all 46 objects as colored nodes — each color is an object type
- Edges are labeled with relationship types
- Point to the cluster around the FANUC robot — it's the most connected node in the graph

**What to say to an executive:**
> "Traditional systems store data in silos — the ERP knows about the order, the CMMS knows about the machine, the spreadsheet knows about the risk. This platform knows about all three, and — crucially — the relationships between them. When a servo fails in a robot, we know in seconds which orders are blocked, which customers are affected, and what decisions need to be made. That's what an industrial ontology buys you."

---

### 7. Create a New Object + Link (2 min)

**What to show:**
- Entity Registry → **New Entity** button (top right)
- Create a new Risk: name "MCU Chip Shortage Q2" / type: Risk / status: Warning / priority: High / risk score: 65 / tags: supply-chain, chip
- Save → observe it appears in the registry immediately
- Click into the new entity's detail page
- Use the **Trigger Action** panel on the right → select an action type → Create Workflow Action
- Navigate to **Action Center** — the pending action appears for approval

**What to say:**
> "You just modeled a new operational risk, added it to the graph, and triggered an approval workflow — in under 60 seconds. That's an ontology action: recorded, traceable, and queryable from day one."

---

### 8. Edit an Existing Entity (1 min)

**What to show:**
- On any entity detail page, click **Edit** in the top right
- The form drawer slides in with all fields pre-populated
- Change the status or add a tag
- Save — the page reflects the change immediately, no refresh

**What to say:**
> "Every field is editable inline with a full audit trail. Every change is timestamped and actor-attributed."

---

### 9. Risk Review — The Intelligence Layer (1 min)

**What to show:**
- Navigate to **Risk Review**
- High/Medium/Low counts at the top
- Critical Objects list with scores
- Bottleneck Analysis: Body Weld work center and FANUC robot appear as bottlenecks (high link density + critical status)

**What to say:**
> "Risk exposure is computed from the ontology itself — link density, object status, explicit risk scores — the system surfaces bottlenecks automatically. No manual risk register required."

---

### 10. Audit Log & Action Center (1 min)

**What to show:**
- **Audit Log** — every create, update, link, import logged with timestamp and actor
- **Action Center** — pending workflow actions awaiting approve/reject

**What to say:**
> "Every action is auditable. This is the foundation for SOX compliance, quality traceability, and root cause analysis."

---

## Closing (30 seconds)

> "What you've seen is a working industrial ontology platform backed by a real database, with real relationships, real risk intelligence, and a complete audit trail. The data model and API are production-ready. On top of this foundation, you can wire in ERP and MES feeds, run AI-assisted graph analysis, trigger alerts when risk scores cross thresholds, and build custom role-based views for maintenance, planning, and executive audiences."
