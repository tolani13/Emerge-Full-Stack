/**
 * linkService — data access for the links table.
 * Enriches links with type info and both endpoint objects.
 */
import { and, eq, inArray, or } from "drizzle-orm";
import { db, schema } from "./db";
import { enrichObjects, getObjectById } from "./objectService";
import { getLinkTypeMap } from "./linkTypeService";
import { getObjectTypeMap } from "./objectTypeService";

export type EnrichedLink = typeof schema.linksTable.$inferSelect & {
  linkTypeKey: string;
  linkTypeLabel: string;
  fromObject?: Awaited<ReturnType<typeof enrichObjects>>[number];
  toObject?: Awaited<ReturnType<typeof enrichObjects>>[number];
};

export async function enrichLinks(
  rows: (typeof schema.linksTable.$inferSelect)[],
  includeObjects = true
): Promise<EnrichedLink[]> {
  const [ltMap, typeMap] = await Promise.all([getLinkTypeMap(), getObjectTypeMap()]);

  if (!includeObjects) {
    return rows.map((lnk) => {
      const lt = ltMap.get(lnk.linkTypeId);
      return { ...lnk, linkTypeKey: lt?.slug ?? "unknown", linkTypeLabel: lt?.name ?? "Unknown" };
    });
  }

  const objectIds = [...new Set([...rows.map((l) => l.fromObjectId), ...rows.map((l) => l.toObjectId)])];
  const objectRows =
    objectIds.length > 0
      ? await db
          .select()
          .from(schema.objectsTable)
          .where(
            objectIds.length === 1
              ? eq(schema.objectsTable.id, objectIds[0])
              : inArray(schema.objectsTable.id, objectIds)
          )
      : [];
  const enrichedObjs = await enrichObjects(objectRows, typeMap);
  const objMap = new Map(enrichedObjs.map((o) => [o.id, o]));

  return rows.map((lnk) => {
    const lt = ltMap.get(lnk.linkTypeId);
    return {
      ...lnk,
      linkTypeKey: lt?.slug ?? "unknown",
      linkTypeLabel: lt?.name ?? "Unknown",
      fromObject: objMap.get(lnk.fromObjectId),
      toObject: objMap.get(lnk.toObjectId),
    };
  });
}

export async function listLinks(opts: {
  fromObjectId?: number;
  toObjectId?: number;
  linkTypeId?: number;
} = {}) {
  const conditions = [];
  if (opts.fromObjectId !== undefined) conditions.push(eq(schema.linksTable.fromObjectId, opts.fromObjectId));
  if (opts.toObjectId !== undefined) conditions.push(eq(schema.linksTable.toObjectId, opts.toObjectId));
  if (opts.linkTypeId !== undefined) conditions.push(eq(schema.linksTable.linkTypeId, opts.linkTypeId));

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = await db.select().from(schema.linksTable).where(where);
  return enrichLinks(rows);
}

export async function getLinksForObject(objectId: number) {
  const rows = await db
    .select()
    .from(schema.linksTable)
    .where(or(eq(schema.linksTable.fromObjectId, objectId), eq(schema.linksTable.toObjectId, objectId)));
  return enrichLinks(rows);
}

export async function getLinkById(id: number) {
  const rows = await db.select().from(schema.linksTable).where(eq(schema.linksTable.id, id));
  if (!rows[0]) return null;
  const enriched = await enrichLinks(rows);
  return enriched[0] ?? null;
}
