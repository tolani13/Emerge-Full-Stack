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

### 9. Graph Demo — Starting from a Down Machine (2 min)

**What to show:**
- Navigate to **Ontology Graph**
- The full graph loads with 46 nodes and 56 edges, colored by object type
- Filter by Type → **Machine** → the graph dims all non-machine nodes; only machines are visible with their direct connections
- Clear the type filter → return to full graph
- Filter by Status → **Down** → a single large node remains: the FANUC R-2000iB robot
- Click the robot node → the detail panel slides in on the right:
  - Status: DOWN · Risk Score: 88 (red ring around node)
  - "Focus on Impact" button → click it
  - The graph dims everything except the robot and its directly connected nodes
  - You can see: Body Weld Line, Welding Robot Servo Failure (risk), INC-2025-0012 (incident), WO-2025-1847 (blocked order)
  - Panel shows: Active Risks (2), Orders Affected (1), Depends On / Affects counts
- Click "Open Full Entity Detail" → navigates to the machine detail page

**What to say:**
> "I've just filtered the entire manufacturing ontology to a single downed machine and shown you — in two clicks — every object it's blocking. That's the difference between an ontology and a spreadsheet. The robot is the root cause. The graph shows you the full impact radius without a single manual lookup."

---

### 10. Graph Demo — Starting from a Production Order (2 min)

**What to show:**
- Navigate to **Ontology Graph**
- Clear all filters → full graph view
- Scroll and hover over nodes — notice edge labels appear: "Blocks", "Routes Through", "Produces", "Supplies To"
- Find **WO-2025-1847** (the large blocked production order node — orange/red border, typically in the center cluster)
- Click it → detail panel shows:
  - Status: BLOCKED · Risk Score: 92
  - Operational Context: Machines Affected (the robot blocking it), Risks linked to it
  - "Focus on Impact" → dims all non-connected nodes
  - Upstream dependencies: Body Weld Line, FANUC Robot #1
  - Downstream: the order is a leaf — nothing depends on it yet (missing link opportunity)
- Point out the red dashed ring — high risk indicator ≥70

**What to say:**
> "A production order with risk score 92 and status Blocked. The graph tells you immediately what's blocking it upstream — a work center running at 94% utilization with a downed robot. And it shows you there are no downstream links yet — meaning whoever is waiting on this order hasn't been modeled yet. That's a missing link the graph is surfacing for you."

---

### 11. Graph Demo — Missing Supplier Dependency (2 min)

**What to show:**
- Navigate to **Ontology Graph**
- Click **Risk Focus** toggle → graph filters to risk objects and high-risk nodes (≥60 risk score)
- Remaining nodes: FANUC robot, production orders, risks, the steel supply risk
- Click **Single-Source Steel Supply** risk node → detail panel:
  - Status: Critical · Risk Score: 90 · Priority: Critical
  - Active Risks: the risk itself
  - Depends On: ArcelorMittal NA (the sole supplier)
  - Affects: AHSS 780 Steel Coil, Body Side Assembly WO
- Navigate to the Relationship Manager (quick nav link in panel)
- In the Relationship Manager, filter By From Type → **Supplier** → shows only 2 outbound supplier links
- Search "ArcelorMittal" → you see it has exactly 1 outbound link: supplies steel to Apex Automotive
- Point out: **no backup supplier relationship exists** — the second source qualification (DEC-2025-003) is a Decision object, not a new supplier link
- Go back to the graph, navigate to ArcelorMittal node → Affects section shows the steel coil and the welding order

**What to say:**
> "The graph surfaced a structural vulnerability in the supply chain: a single supplier, ArcelorMittal, is the only source for a critical material. The decision to dual-source exists as a document — but the second supplier isn't in the ontology yet. That's the power of a connected knowledge graph. It doesn't just tell you what you know — it shows you what's missing."

---

### 12. Relationship Manager — Creating and Validating Links (1 min)

**What to show:**
- Navigate to **Relationship Manager** → "56 relationships · 56 matching"
- Filter by Rel Type → **risks** → shows all risk relationships
- Filter by From Type → **Machine** → see machine-originated links
- Click **New Relationship**:
  - From Object: type "ArcelorMittal" → select it
  - Relationship Type: **supplies_to**
  - To Object: type "Monterrey" → select the Monterrey supplier (for demo — flagging a suspicious direction)
  - Notice the warning: "This link type expects a different object type as the source"
  - Change To Object to a material → warning clears
  - Show Confidence set to 40 → yellow warning badge appears: "Low confidence — consider reviewing"
  - Cancel (don't save — keep demo data clean)

**What to say:**
> "The system validates the relationship before you save it. It checks for duplicate links, type mismatches, and low-confidence claims. You're not just creating connections — you're creating auditable, validated knowledge."

---

### 13. Risk Review — The Intelligence Layer (1 min)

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
