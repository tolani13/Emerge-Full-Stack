/**
 * objectService — core data access for the objects table.
 * Handles enrichment: joins type info, builds the typeKey/typeLabel aliases
 * used throughout the API for backward compatibility.
 */
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { getObjectTypeMap } from "./objectTypeService";

export type EnrichedObject = typeof schema.objectsTable.$inferSelect & {
  typeKey: string;
  typeLabel: string;
  typeColor: string;
  typeIcon: string | null;
};

export async function enrichObjects(
  rows: (typeof schema.objectsTable.$inferSelect)[],
  typeMap?: Map<number, typeof schema.objectTypesTable.$inferSelect>
): Promise<EnrichedObject[]> {
  const tm = typeMap ?? (await getObjectTypeMap());
  return rows.map((obj) => {
    const ot = tm.get(obj.objectTypeId);
    return {
      ...obj,
      typeKey: ot?.slug ?? "unknown",
      typeLabel: ot?.name ?? "Unknown",
      typeColor: ot?.color ?? "#6B7280",
      typeIcon: ot?.icon ?? null,
    };
  });
}

interface ListObjectsOpts {
  type?: string;
  status?: string;
  lifecycleState?: string;
  priority?: string;
  owner?: string;
  tag?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export async function listObjects(opts: ListObjectsOpts = {}) {
  const limit = Math.min(opts.limit ?? 100, 500);
  const offset = opts.offset ?? 0;

  const typeMap = await getObjectTypeMap();

  let typeId: number | undefined;
  if (opts.type) {
    for (const [id, t] of typeMap) {
      if (t.slug === opts.type) { typeId = id; break; }
    }
    if (!typeId) return { objects: [], total: 0, limit, offset };
  }

  const conditions = [];
  if (typeId !== undefined) conditions.push(eq(schema.objectsTable.objectTypeId, typeId));
  if (opts.status) conditions.push(eq(schema.objectsTable.status, opts.status));
  if (opts.lifecycleState) conditions.push(eq(schema.objectsTable.lifecycleState, opts.lifecycleState));
  if (opts.priority) conditions.push(eq(schema.objectsTable.priority, opts.priority));
  if (opts.owner) conditions.push(eq(schema.objectsTable.owner, opts.owner));
  if (opts.search) {
    const term = `%${opts.search}%`;
    conditions.push(
      or(
        ilike(schema.objectsTable.name, term),
        ilike(schema.objectsTable.description, term)
      )
    );
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(schema.objectsTable)
      .where(where)
      .orderBy(desc(schema.objectsTable.riskScore), asc(schema.objectsTable.name))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`cast(count(*) as int)` })
      .from(schema.objectsTable)
      .where(where),
  ]);

  const objects = await enrichObjects(rows, typeMap);
  return { objects, total: countRows[0]?.count ?? 0, limit, offset };
}

export async function getObjectById(id: number): Promise<EnrichedObject | null> {
  const rows = await db
    .select()
    .from(schema.objectsTable)
    .where(eq(schema.objectsTable.id, id));
  if (!rows[0]) return null;
  const enriched = await enrichObjects(rows);
  return enriched[0] ?? null;
}

export async function updateLinkCount(objectId: number) {
  const result = await db
    .select({ count: sql<number>`cast(count(*) as int)` })
    .from(schema.linksTable)
    .where(
      or(
        eq(schema.linksTable.fromObjectId, objectId),
        eq(schema.linksTable.toObjectId, objectId)
      )
    );
  const count = result[0]?.count ?? 0;
  await db
    .update(schema.objectsTable)
    .set({ linkCount: count, updatedAt: new Date() })
    .where(eq(schema.objectsTable.id, objectId));
}
