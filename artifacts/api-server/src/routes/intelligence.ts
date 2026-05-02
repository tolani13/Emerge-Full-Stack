/**
 * GET /api/intelligence/templates        — prompt templates registry
 * GET /api/intelligence/context/:objectId — assembles rich context for an object
 * POST /api/intelligence/preview          — dry-run prompt preview (no external calls)
 * GET /api/intelligence/simulate/:objectId/:templateId — deterministic simulated output
 *
 * Zero external AI calls. All logic is deterministic and rule-based.
 */
import { Router } from "express";
import { eq, desc, inArray } from "drizzle-orm";
import { db, schema } from "../services/db";
import { getObjectById, enrichObjects } from "../services/objectService";
import { getObjectTypeMap } from "../services/objectTypeService";
import { getLinkTypeMap } from "../services/linkTypeService";
import { getRiskFindings } from "../services/riskService";

const router = Router();

// ── Prompt Templates Registry ─────────────────────────────────────────────────

export interface PromptTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  inputRequirements: string[];
  promptText: string;
  expectedOutputFormat: string;
  safetyNotes: string[];
}

const PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: "entity-impact-summary",
    name: "Entity Impact Summary",
    category: "Impact Analysis",
    description: "Summarises the operational impact of a selected entity, including its upstream and downstream dependencies.",
    inputRequirements: ["object.name", "object.type", "object.status", "object.riskScore", "inboundLinks", "outboundLinks"],
    promptText: `You are an operational intelligence assistant for an industrial manufacturing company.
Given the following ontology context for entity "{{object.name}}" (type: {{object.type}}, status: {{object.status}}, risk score: {{object.riskScore}}/100):

Outbound links (this object depends on):
{{outboundLinks}}

Inbound links (other objects depend on this):
{{inboundLinks}}

Risk findings related to this entity:
{{riskFindings}}

Provide a concise impact summary covering:
1. Current operational state
2. What depends on this entity (downstream risk)
3. What this entity depends on (upstream vulnerabilities)
4. Recommended immediate actions (if any)

Keep the response factual, structured, and under 300 words.`,
    expectedOutputFormat: "Structured plain text with numbered sections. No markdown formatting.",
    safetyNotes: [
      "Output must not modify any ontology data.",
      "Output is a draft recommendation only — human review required before any action.",
      "Do not invent data not present in the context.",
    ],
  },
  {
    id: "risk-explanation",
    name: "Risk Explanation",
    category: "Risk Intelligence",
    description: "Explains a specific risk finding in plain language suitable for non-technical stakeholders.",
    inputRequirements: ["risk.title", "risk.severity", "risk.description", "risk.triggerReason", "risk.affectedObjects", "risk.recommendedAction"],
    promptText: `You are an operational risk advisor translating technical risk findings into clear business language.

Risk finding details:
- Title: {{risk.title}}
- Severity: {{risk.severity}}
- Description: {{risk.description}}
- Trigger reason: {{risk.triggerReason}}
- Affected entities: {{risk.affectedObjects}}
- Recommended action: {{risk.recommendedAction}}

Write a plain-language explanation (2–3 paragraphs) for a plant manager who is not technical:
1. What the risk is and why it matters
2. What could happen if it is not addressed
3. What the recommended next step is

Avoid jargon. Be direct and factual.`,
    expectedOutputFormat: "Three paragraphs of plain prose. No bullet lists or markdown.",
    safetyNotes: [
      "Clearly mark as system-generated explanation, not human expert assessment.",
      "Do not overstate certainty — use hedged language where appropriate.",
      "Output is advisory only.",
    ],
  },
  {
    id: "missing-dependency-explanation",
    name: "Missing Dependency Explanation",
    category: "Data Quality",
    description: "Explains why a missing relationship between entities is operationally significant and what data needs to be added.",
    inputRequirements: ["object.name", "object.type", "expectedLinkType", "suggestedTargetType"],
    promptText: `You are a data quality advisor for an industrial ontology system.

Entity: "{{object.name}}" (type: {{object.type}})
Expected relationship: {{expectedLinkType}}
Expected target type: {{suggestedTargetType}}

This entity is missing a required relationship in the ontology graph.

Explain:
1. Why this relationship is expected for this entity type
2. What operational risks arise from the missing link (risk analysis may be incomplete)
3. What data should be collected and added to fill this gap
4. Who is the likely data owner for this information

Be concise — maximum 200 words.`,
    expectedOutputFormat: "Four numbered points, each 1–2 sentences.",
    safetyNotes: [
      "This is a data completeness advisory — do not add links automatically.",
      "Proposed additions must go through the Action Center workflow.",
    ],
  },
  {
    id: "executive-briefing-generation",
    name: "Executive Briefing Generation",
    category: "Reporting",
    description: "Generates a narrative executive briefing from structured operational metrics and risk findings.",
    inputRequirements: ["operationalState", "topFindings", "decisionQueue", "dataConfidence"],
    promptText: `You are an executive communications assistant for an industrial operations team.

Current operational state:
{{operationalState}}

Top risk findings (severity-ordered):
{{topFindings}}

Decision queue (pending human decisions):
{{decisionQueue}}

Data confidence metrics:
{{dataConfidence}}

Write a 1-page executive briefing (250–400 words) covering:
1. Headline operational status
2. Top 3 items requiring immediate attention
3. Key decisions pending human approval
4. Recommended focus areas for the next 48 hours

Write in professional, direct language suitable for a VP or plant director.`,
    expectedOutputFormat: "Structured prose with clear section headings. Under 400 words.",
    safetyNotes: [
      "Briefing is generated from live ontology data — accuracy depends on data completeness.",
      "Human review is mandatory before distribution.",
      "Do not include specific financial figures not present in the source data.",
    ],
  },
  {
    id: "supplier-risk-analysis",
    name: "Supplier Risk Analysis",
    category: "Supply Chain",
    description: "Analyses a supplier entity's risk exposure based on its linked materials, orders, and risk findings.",
    inputRequirements: ["supplier.name", "supplier.status", "supplier.riskScore", "suppliedMaterials", "linkedOrders", "riskFindings"],
    promptText: `You are a supply chain risk analyst for an industrial manufacturer.

Supplier: "{{supplier.name}}"
Status: {{supplier.status}}
Risk Score: {{supplier.riskScore}}/100

Materials/components supplied:
{{suppliedMaterials}}

Linked production orders:
{{linkedOrders}}

Risk findings for this supplier:
{{riskFindings}}

Provide a supplier risk analysis covering:
1. Single-source dependency assessment (how critical is this supplier?)
2. Current risk exposure (what orders or materials are at risk?)
3. Suggested mitigation steps (e.g., qualify alternative supplier, increase safety stock)
4. Overall risk rating: Low / Medium / High / Critical

Maximum 300 words.`,
    expectedOutputFormat: "Four numbered sections with a clear risk rating conclusion.",
    safetyNotes: [
      "Do not disclose supplier analysis externally without legal review.",
      "Risk rating is algorithmic guidance, not a contractual or legal assessment.",
    ],
  },
  {
    id: "machine-downtime-impact",
    name: "Machine Downtime Impact Analysis",
    category: "Impact Analysis",
    description: "Analyses the production and financial impact of a machine being offline, tracing downstream effects.",
    inputRequirements: ["machine.name", "machine.status", "machine.location", "affectedWorkCenters", "blockedOrders", "riskFindings"],
    promptText: `You are an operations intelligence assistant analysing machine downtime impact.

Machine: "{{machine.name}}"
Status: {{machine.status}}
Location: {{machine.location}}

Affected work centres:
{{affectedWorkCenters}}

Blocked or delayed production orders:
{{blockedOrders}}

Related risk findings:
{{riskFindings}}

Provide a downtime impact analysis:
1. Which work centres are directly affected and how?
2. Which production orders are blocked or at risk?
3. What is the estimated operational impact if downtime continues for 24h / 72h?
4. What are the recommended immediate actions?

Focus on operational facts from the ontology. Maximum 300 words.`,
    expectedOutputFormat: "Four numbered sections. Include explicit 24h and 72h impact estimates.",
    safetyNotes: [
      "Impact estimates are modelled from ontology relationships — actual impact may differ.",
      "Escalation decisions require human judgment, not automated execution.",
    ],
  },
  {
    id: "customer-order-impact",
    name: "Customer Order Impact Analysis",
    category: "Impact Analysis",
    description: "Traces the impact of a blocked or delayed production/work order on downstream customer commitments.",
    inputRequirements: ["order.name", "order.status", "order.priority", "linkedMachines", "linkedWorkCenters", "linkedRisks"],
    promptText: `You are an operations intelligence assistant tracing customer order impact.

Order: "{{order.name}}"
Status: {{order.status}}
Priority: {{order.priority}}

Linked machines (capacity dependencies):
{{linkedMachines}}

Linked work centres:
{{linkedWorkCenters}}

Linked risks:
{{linkedRisks}}

Provide a customer order impact analysis:
1. Current order status and root cause of any delay
2. Which operational entities are blocking or at-risk?
3. What is the estimated delay risk if the blocking issue is not resolved within 24h?
4. Recommended escalation path

Maximum 250 words. Write for a production manager.`,
    expectedOutputFormat: "Four numbered sections in clear operational language.",
    safetyNotes: [
      "Do not communicate estimated delays to customers — internal use only.",
      "Escalation recommendations require human approval.",
    ],
  },
  {
    id: "data-quality-review",
    name: "Data Quality Review",
    category: "Data Quality",
    description: "Reviews data completeness and confidence gaps in the ontology and recommends remediation steps.",
    inputRequirements: ["isolatedObjects", "weakLinks", "staleObjects", "unknownStatusObjects", "coverageScore"],
    promptText: `You are a data governance advisor reviewing ontology data quality.

Data quality summary:
- Coverage score: {{coverageScore}}/100
- Isolated objects (no relationships): {{isolatedObjectCount}}
- Weak confidence links (< 60%): {{weakLinkCount}}
- Stale objects (not updated in 90+ days): {{staleObjectCount}}
- Unknown status objects: {{unknownStatusCount}}

Sample isolated objects:
{{isolatedObjects}}

Provide a data quality review:
1. Overall data health assessment
2. Top 3 data gaps that most impair risk analysis accuracy
3. Recommended remediation priorities (ordered by impact)
4. Estimated effort category for each remediation: Low / Medium / High

Maximum 250 words.`,
    expectedOutputFormat: "Four numbered sections. Remediation list in priority order.",
    safetyNotes: [
      "Data quality assessment is based on structural completeness, not semantic correctness.",
      "Manual validation of all remediation suggestions is required.",
    ],
  },
  {
    id: "action-recommendation",
    name: "Action Recommendation",
    category: "Governance",
    description: "Drafts a structured action recommendation based on a risk finding or operational event.",
    inputRequirements: ["trigger.type", "trigger.description", "affectedObjects", "availableActionTypes", "auditContext"],
    promptText: `You are an operations governance assistant drafting an action recommendation.

Trigger: {{trigger.type}} — {{trigger.description}}
Affected entities: {{affectedObjects}}

Available action types in this system:
{{availableActionTypes}}

Recent audit context:
{{auditContext}}

Draft a structured action recommendation:
1. Proposed action type and target object
2. Justification (why this action is warranted)
3. Expected outcome if action is executed
4. Risk of NOT taking this action
5. Suggested reviewer role (who should approve this)

This is a draft proposal only. It must be submitted through the Action Center and approved by a human before execution.`,
    expectedOutputFormat: "Five numbered sections. End with a clear PROPOSED ACTION statement.",
    safetyNotes: [
      "This output is a proposal only — it does NOT execute any system change.",
      "All proposed actions must enter the Action Center workflow.",
      "Human approval is mandatory before execution.",
      "Every executed action will be recorded in the audit log.",
    ],
  },
  {
    id: "incident-postmortem",
    name: "Incident Postmortem",
    category: "Governance",
    description: "Generates a structured postmortem analysis for a resolved incident entity.",
    inputRequirements: ["incident.name", "incident.description", "incident.status", "linkedMachines", "linkedOrders", "auditEvents"],
    promptText: `You are an operational excellence advisor writing an incident postmortem.

Incident: "{{incident.name}}"
Description: {{incident.description}}
Final status: {{incident.status}}

Linked machines (involved in incident):
{{linkedMachines}}

Linked orders (affected during incident):
{{linkedOrders}}

Audit trail (key events during incident):
{{auditEvents}}

Write a structured postmortem:
1. Incident summary (what happened, when, how long)
2. Root cause analysis (based on ontology relationships)
3. Impact assessment (machines, orders, work centres affected)
4. What went well (detection, response, containment)
5. Corrective actions recommended to prevent recurrence

Maximum 400 words. Write for a quality and safety team audience.`,
    expectedOutputFormat: "Five numbered sections. End with a prioritised corrective action list.",
    safetyNotes: [
      "Postmortem is based on ontology data only — supplement with direct operator input.",
      "Do not assign individual blame — focus on systemic factors.",
      "Corrective actions must be reviewed and approved before implementation.",
    ],
  },
];

// ── GET /api/intelligence/templates ──────────────────────────────────────────

router.get("/templates", (_req, res) => {
  res.json(PROMPT_TEMPLATES);
});

// ── GET /api/intelligence/templates/:id ──────────────────────────────────────

router.get("/templates/:id", (req, res) => {
  const template = PROMPT_TEMPLATES.find((t) => t.id === req.params.id);
  if (!template) return res.status(404).json({ error: "Template not found" });
  res.json(template);
});

// ── GET /api/intelligence/context/:objectId ───────────────────────────────────

router.get("/context/:objectId", async (req, res) => {
  const objectId = parseInt(req.params.objectId, 10);
  if (isNaN(objectId)) return res.status(400).json({ error: "Invalid objectId" });

  const obj = await getObjectById(objectId);
  if (!obj) return res.status(404).json({ error: "Object not found" });

  const [allLinks, auditEvents, riskFindings, typeMap, linkTypeMap] = await Promise.all([
    db.select().from(schema.linksTable),
    db
      .select()
      .from(schema.auditEventsTable)
      .where(eq(schema.auditEventsTable.objectId, objectId))
      .orderBy(desc(schema.auditEventsTable.createdAt))
      .limit(10),
    getRiskFindings(),
    getObjectTypeMap(),
    getLinkTypeMap(),
  ]);

  const outboundLinkRows = allLinks.filter((l) => l.fromObjectId === objectId);
  const inboundLinkRows = allLinks.filter((l) => l.toObjectId === objectId);

  const allObjectIds = [
    ...new Set([...outboundLinkRows.map((l) => l.toObjectId), ...inboundLinkRows.map((l) => l.fromObjectId)]),
  ].filter((id) => id != null);

  const linkedObjects =
    allObjectIds.length > 0
      ? await db
          .select()
          .from(schema.objectsTable)
          .where(
            allObjectIds.length === 1
              ? eq(schema.objectsTable.id, allObjectIds[0])
              : inArray(schema.objectsTable.id, allObjectIds)
          )
      : [];

  const objMap = new Map(linkedObjects.map((o) => [o.id, o]));

  const enrichLink = (row: (typeof schema.linksTable.$inferSelect)) => {
    const lt = linkTypeMap.get(row.linkTypeId);
    const targetId = row.toObjectId;
    const sourceId = row.fromObjectId;
    return {
      id: row.id,
      linkTypeKey: lt?.slug ?? "unknown",
      linkTypeLabel: lt?.name ?? "Unknown",
      fromObjectId: sourceId,
      fromObjectName: objMap.get(sourceId)?.name ?? `Object #${sourceId}`,
      toObjectId: targetId,
      toObjectName: targetId ? (objMap.get(targetId)?.name ?? `Object #${targetId}`) : null,
      confidenceScore: row.confidenceScore ?? 100,
    };
  };

  const getTypeSlug = (typeId: number) => typeMap.get(typeId)?.slug ?? "unknown";
  const getTypeLabel = (typeId: number) => typeMap.get(typeId)?.name ?? "Unknown";

  const linkedRisks = riskFindings
    .filter((f) => f.objectId === objectId || f.affectedObjectIds.includes(objectId))
    .map((f) => ({
      id: f.id,
      title: f.title,
      severity: f.severity,
      category: f.category,
      description: f.description,
      recommendedAction: f.recommendedAction,
      confidence: f.confidence,
    }));

  const linkedOrders = linkedObjects
    .filter((o) => ["production_order", "work_order"].includes(getTypeSlug(o.objectTypeId)))
    .map((o) => ({ id: o.id, name: o.name, status: o.status, typeKey: getTypeSlug(o.objectTypeId) }));

  const linkedSuppliers = linkedObjects
    .filter((o) => getTypeSlug(o.objectTypeId) === "supplier")
    .map((o) => ({ id: o.id, name: o.name, status: o.status }));

  const impactPath = buildImpactPath(objectId, allLinks, objMap, typeMap);

  res.json({
    object: {
      id: obj.id,
      name: obj.name,
      description: obj.description,
      status: obj.status,
      lifecycleState: obj.lifecycleState,
      priority: obj.priority,
      owner: obj.owner,
      location: obj.location,
      riskScore: obj.riskScore,
      confidenceScore: obj.confidenceScore,
      typeKey: obj.typeKey,
      typeLabel: obj.typeLabel,
      tagsJson: obj.tagsJson,
      propertiesJson: obj.propertiesJson,
    },
    outboundLinks: outboundLinkRows.map(enrichLink),
    inboundLinks: inboundLinkRows.map(enrichLink),
    linkedRisks,
    linkedOrders,
    linkedSuppliers,
    recentAuditEvents: auditEvents.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      summary: e.summary,
      createdAt: e.createdAt,
      performedBy: e.performedBy,
    })),
    impactPath,
    assembledAt: new Date().toISOString(),
  });
});

function buildImpactPath(
  rootId: number,
  allLinks: (typeof schema.linksTable.$inferSelect)[],
  objMap: Map<number, (typeof schema.objectsTable.$inferSelect)>,
  typeMap: Awaited<ReturnType<typeof getObjectTypeMap>>
): Array<{ depth: number; objectId: number; objectName: string; typeKey: string }> {
  const visited = new Set<number>();
  const result: Array<{ depth: number; objectId: number; objectName: string; typeKey: string }> = [];

  function traverse(id: number, depth: number) {
    if (visited.has(id) || depth > 3) return;
    visited.add(id);
    const obj = objMap.get(id);
    if (obj) {
      result.push({
        depth,
        objectId: id,
        objectName: obj.name,
        typeKey: typeMap.get(obj.objectTypeId)?.slug ?? "unknown",
      });
    }
    const downstream = allLinks.filter((l) => l.fromObjectId === id).map((l) => l.toObjectId).filter((x): x is number => x != null);
    for (const next of downstream) traverse(next, depth + 1);
  }

  traverse(rootId, 0);
  return result;
}

// ── POST /api/intelligence/preview ───────────────────────────────────────────

router.post("/preview", async (req, res) => {
  const { objectId, templateId } = req.body ?? {};
  if (!objectId || !templateId) {
    return res.status(400).json({ error: "objectId and templateId are required" });
  }

  const template = PROMPT_TEMPLATES.find((t) => t.id === templateId);
  if (!template) return res.status(404).json({ error: "Template not found" });

  const contextRes = await fetch(`http://localhost:${process.env.PORT ?? 8080}/api/intelligence/context/${objectId}`);
  if (!contextRes.ok) return res.status(404).json({ error: "Could not build context for object" });
  const context = (await contextRes.json()) as any;

  const filledPrompt = fillTemplate(template.promptText, context);

  res.json({
    templateId,
    templateName: template.name,
    objectId,
    objectName: context.object.name,
    objectType: context.object.typeLabel,
    renderedPrompt: filledPrompt,
    estimatedTokens: Math.ceil(filledPrompt.length / 4),
    contextSummary: {
      inboundLinkCount: context.inboundLinks.length,
      outboundLinkCount: context.outboundLinks.length,
      linkedRiskCount: context.linkedRisks.length,
      linkedOrderCount: context.linkedOrders.length,
      linkedSupplierCount: context.linkedSuppliers.length,
      recentAuditEventCount: context.recentAuditEvents.length,
      impactPathDepth: context.impactPath.reduce((max: number, n: any) => Math.max(max, n.depth), 0),
    },
    generatedAt: new Date().toISOString(),
    warning: "DRY RUN ONLY — No external AI request was made. This preview shows exactly what would be sent to an LLM.",
  });
});

function fillTemplate(templateText: string, context: any): string {
  const { object, outboundLinks, inboundLinks, linkedRisks, linkedOrders, linkedSuppliers, recentAuditEvents } = context;

  const fmtLinks = (links: any[]) =>
    links.length === 0
      ? "  (none)"
      : links.map((l) => `  - ${l.linkTypeLabel}: ${l.fromObjectName} → ${l.toObjectName ?? "??"}`).join("\n");

  const fmtList = (items: any[], fn: (x: any) => string) =>
    items.length === 0 ? "  (none)" : items.map((x) => `  - ${fn(x)}`).join("\n");

  return templateText
    .replace("{{object.name}}", object.name)
    .replace("{{object.type}}", object.typeLabel ?? object.typeKey)
    .replace("{{object.status}}", object.status ?? "unknown")
    .replace("{{object.riskScore}}", String(object.riskScore ?? 0))
    .replace("{{outboundLinks}}", fmtLinks(outboundLinks))
    .replace("{{inboundLinks}}", fmtLinks(inboundLinks))
    .replace(
      "{{riskFindings}}",
      fmtList(linkedRisks, (r) => `[${r.severity.toUpperCase()}] ${r.title}: ${r.description}`)
    )
    .replace(
      "{{suppliedMaterials}}",
      fmtList(
        outboundLinks.filter((l: any) => ["material", "purchased_component"].includes(l.toObjectTypeKey ?? "")),
        (l) => l.toObjectName
      )
    )
    .replace("{{linkedOrders}}", fmtList(linkedOrders, (o) => `${o.name} (${o.status})`))
    .replace(
      "{{auditEvents}}",
      fmtList(recentAuditEvents, (e) => `${e.eventType}: ${e.summary} (${new Date(e.createdAt).toLocaleDateString()})`)
    )
    .replace("{{supplier.name}}", object.name)
    .replace("{{supplier.status}}", object.status ?? "unknown")
    .replace("{{supplier.riskScore}}", String(object.riskScore ?? 0))
    .replace("{{machine.name}}", object.name)
    .replace("{{machine.status}}", object.status ?? "unknown")
    .replace("{{machine.location}}", object.location ?? "not specified")
    .replace("{{affectedWorkCenters}}", fmtList(inboundLinks, (l) => l.fromObjectName))
    .replace("{{blockedOrders}}", fmtList(linkedOrders.filter((o: any) => o.status === "blocked"), (o) => o.name))
    .replace("{{order.name}}", object.name)
    .replace("{{order.status}}", object.status ?? "unknown")
    .replace("{{order.priority}}", object.priority ?? "not set")
    .replace("{{linkedMachines}}", fmtList(outboundLinks, (l) => l.toObjectName ?? l.fromObjectName))
    .replace("{{linkedWorkCenters}}", fmtList(inboundLinks, (l) => l.fromObjectName))
    .replace("{{linkedRisks}}", fmtList(linkedRisks, (r) => `[${r.severity}] ${r.title}`))
    .replace("{{incident.name}}", object.name)
    .replace("{{incident.description}}", object.description ?? "no description")
    .replace("{{incident.status}}", object.status ?? "unknown");
}

// ── GET /api/intelligence/simulate/:objectId/:templateId ─────────────────────

router.get("/simulate/:objectId/:templateId", async (req, res) => {
  const objectId = parseInt(req.params.objectId, 10);
  const { templateId } = req.params;

  if (isNaN(objectId)) return res.status(400).json({ error: "Invalid objectId" });

  const template = PROMPT_TEMPLATES.find((t) => t.id === templateId);
  if (!template) return res.status(404).json({ error: "Template not found" });

  const obj = await getObjectById(objectId);
  if (!obj) return res.status(404).json({ error: "Object not found" });

  const [allLinks, findings] = await Promise.all([
    db.select().from(schema.linksTable),
    getRiskFindings(),
  ]);

  const outboundCount = allLinks.filter((l) => l.fromObjectId === objectId).length;
  const inboundCount = allLinks.filter((l) => l.toObjectId === objectId).length;
  const objectRisks = findings.filter((f) => f.objectId === objectId || f.affectedObjectIds.includes(objectId));
  const criticalRisks = objectRisks.filter((f) => f.severity === "critical");
  const highRisks = objectRisks.filter((f) => f.severity === "high");

  const simulatedOutput = generateSimulatedOutput(template.id, obj, outboundCount, inboundCount, objectRisks, criticalRisks, highRisks);

  res.json({
    simulated: true,
    simulationMode: "deterministic-rules",
    disclaimer: "SIMULATED OUTPUT — Generated by deterministic rules, not by any AI model. For demonstration of output structure only.",
    templateId,
    templateName: template.name,
    objectId,
    objectName: obj.name,
    output: simulatedOutput,
    generatedAt: new Date().toISOString(),
  });
});

function generateSimulatedOutput(
  templateId: string,
  obj: any,
  outboundCount: number,
  inboundCount: number,
  risks: any[],
  criticalRisks: any[],
  highRisks: any[]
): string {
  const riskLevel = criticalRisks.length > 0 ? "CRITICAL" : highRisks.length > 0 ? "HIGH" : risks.length > 0 ? "MEDIUM" : "LOW";

  switch (templateId) {
    case "entity-impact-summary":
      return [
        `1. CURRENT OPERATIONAL STATE`,
        `   ${obj.name} is currently ${obj.status ?? "active"} with a risk score of ${obj.riskScore ?? 0}/100. ` +
        `It has ${outboundCount} outbound dependencies and ${inboundCount} inbound dependants.`,
        "",
        `2. DOWNSTREAM RISK (what depends on this entity)`,
        inboundCount === 0
          ? `   No other entities currently depend on ${obj.name}. Downstream impact risk is LOW.`
          : `   ${inboundCount} entity/entities depend on ${obj.name}. Any degradation in status propagates to these dependants. Risk is ${riskLevel}.`,
        "",
        `3. UPSTREAM VULNERABILITIES (what this entity depends on)`,
        outboundCount === 0
          ? `   ${obj.name} has no recorded upstream dependencies. Verify this is correct — isolated entities may indicate missing ontology links.`
          : `   ${obj.name} has ${outboundCount} upstream dependency/dependencies. A failure in any upstream entity could impact ${obj.name}.`,
        "",
        `4. RECOMMENDED IMMEDIATE ACTIONS`,
        criticalRisks.length > 0
          ? `   URGENT: ${criticalRisks.length} critical risk finding(s) are linked to this entity. Escalate to operations management immediately.`
          : highRisks.length > 0
          ? `   Review ${highRisks.length} high-severity finding(s) and assign owners. Target resolution within 24–48 hours.`
          : `   No immediate escalation required. Continue standard monitoring cadence.`,
      ].join("\n");

    case "risk-explanation":
      return risks.length === 0
        ? `No active risk findings are currently linked to ${obj.name}. The entity is within normal operational parameters based on available ontology data.`
        : [
            `${obj.name} has been flagged with ${risks.length} risk finding(s), the most severe being rated ${riskLevel}.`,
            "",
            `The primary concern is: ${risks[0]?.title ?? "unspecified risk"}. ${risks[0]?.description ?? ""} If left unaddressed, this could result in operational disruption to connected work centres and production orders.`,
            "",
            `The recommended next step is: ${risks[0]?.recommendedAction ?? "review and assign an owner to this risk finding"}. This should be actioned through the Action Center to ensure governance and audit trail are maintained.`,
          ].join("\n");

    case "supplier-risk-analysis":
      return [
        `1. SINGLE-SOURCE DEPENDENCY`,
        `   ${obj.name} supplies ${outboundCount} material(s)/component(s). ` +
        (outboundCount >= 3 ? `High concentration — consider qualifying alternative suppliers.` : `Dependency level is manageable.`),
        "",
        `2. CURRENT RISK EXPOSURE`,
        risks.length === 0
          ? `   No active risk findings. Exposure is LOW.`
          : `   ${risks.length} risk finding(s) active. Primary: ${risks[0]?.title ?? "see risk review"}.`,
        "",
        `3. SUGGESTED MITIGATION`,
        `   Review supplier qualification status. Confirm safety stock levels for all supplied components. ` +
        `If risk score exceeds 70, initiate alternative supplier evaluation.`,
        "",
        `4. OVERALL RISK RATING: ${riskLevel}`,
      ].join("\n");

    case "incident-postmortem":
      return [
        `1. INCIDENT SUMMARY`,
        `   ${obj.name} — Status: ${obj.status ?? "unknown"}. ${obj.description ?? "No description provided."} `,
        `   The incident is recorded in the ontology with ${inboundCount} linked operational entities.`,
        "",
        `2. ROOT CAUSE ANALYSIS`,
        `   Based on ontology relationships, ${outboundCount > 0 ? `the incident is connected to ${outboundCount} upstream entity/entities` : `no upstream dependencies were mapped`}. ` +
        `Full causal chain analysis requires manual review of the audit log.`,
        "",
        `3. IMPACT ASSESSMENT`,
        `   ${inboundCount} downstream entity/entities were linked during this incident. ` +
        (risks.length > 0 ? `${risks.length} risk finding(s) remain active.` : `No active risk findings post-resolution.`),
        "",
        `4. WHAT WENT WELL`,
        `   Incident was captured in the ontology and audit trail was maintained. All affected entities are visible in the graph.`,
        "",
        `5. CORRECTIVE ACTIONS RECOMMENDED`,
        `   - Verify all linked entities are updated to current status.`,
        `   - Review and close any open risk findings linked to this incident.`,
        `   - Document root cause in the incident description field.`,
        `   - Schedule follow-up review in 30 days.`,
      ].join("\n");

    default:
      return [
        `Simulated output for template "${templateId}" applied to entity "${obj.name}".`,
        "",
        `Entity status: ${obj.status ?? "unknown"} | Risk score: ${obj.riskScore ?? 0}/100`,
        `Linked entities: ${outboundCount + inboundCount} | Active risk findings: ${risks.length}`,
        `Overall assessment: ${riskLevel} risk level detected.`,
        "",
        `This is a deterministic simulation only. Actual LLM output would incorporate full context and provide nuanced analysis based on the complete ontology graph.`,
      ].join("\n");
  }
}

export default router;
