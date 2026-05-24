# Emerge Demo Script

This script is for showing Emerge as an in-progress manufacturing ontology workbench. Do not present it as a production system.

Maintainer: Polymathic Systems.

## Setup

1. Start the API and frontend.
2. Push the database schema if needed.
3. Load the demo scenario:

```bash
curl -X POST http://localhost:8080/api/import/seed
```

The scenario uses the fictional company Apex Metal Works.

## Three-Minute Walkthrough

### 1. Command Dashboard

Open the dashboard and frame the situation:

```text
Laser Cutter 1 is down.
PO-2001 is blocked.
SO-1001 is at risk.
A backup-routing decision is waiting for review.
```

Point out that these are not separate cards invented for the demo. They come from connected operational records.

### 2. Ontology Graph

Open Ontology Graph.

Show the relationship path from the machine failure to the blocked production order and customer-facing risk. The important point is explainability: the system can show why a risk exists.

### 3. Risk Review

Open Risk Review.

Inspect the machine-downtime or blocked-order finding. Explain that the finding is deterministic and based on graph state, not a language-model guess.

### 4. Action Center

Open Action Center.

Show the pending workflow action and the review state. The important point is human control: proposed changes can require approval and produce audit history.

### 5. Audit Log

Open Audit Log.

Show that meaningful actions are traceable. The audit trail is part of the product model, not a separate afterthought.

## Seven-Minute Walkthrough

Add these stops after the three-minute flow:

- Entity Registry: filter by blocked production orders.
- Entity Detail: inspect linked risks, machines, orders, and decisions.
- Governance Center: show data-quality and topology flags.
- Workflow Studio: show how task queues are generated from ontology state.
- Intelligence Lab: preview the AI-ready context layer while clearly noting that external AI calls are not enabled.

## Closing Line

Emerge is not a finished product. It is a serious workbench for exploring how manufacturing operations can be represented as typed objects, relationships, deterministic findings, governed actions, and audit history.
