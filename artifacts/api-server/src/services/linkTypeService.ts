/**
 * linkTypeService — data access for link_types table.
 */
import { eq } from "drizzle-orm";
import { db, schema } from "./db";

export async function getAllLinkTypes() {
  return db.select().from(schema.linkTypesTable).orderBy(schema.linkTypesTable.name);
}

export async function getLinkTypeById(id: number) {
  const rows = await db
    .select()
    .from(schema.linkTypesTable)
    .where(eq(schema.linkTypesTable.id, id));
  return rows[0] ?? null;
}

export async function getLinkTypeBySlug(slug: string) {
  const rows = await db
    .select()
    .from(schema.linkTypesTable)
    .where(eq(schema.linkTypesTable.slug, slug));
  return rows[0] ?? null;
}

export async function getLinkTypeMap(): Promise<Map<number, typeof schema.linkTypesTable.$inferSelect>> {
  const all = await getAllLinkTypes();
  const map = new Map<number, typeof schema.linkTypesTable.$inferSelect>();
  for (const lt of all) map.set(lt.id, lt);
  return map;
}

export async function getLinkTypeSlugMap(): Promise<Map<string, typeof schema.linkTypesTable.$inferSelect>> {
  const all = await getAllLinkTypes();
  const map = new Map<string, typeof schema.linkTypesTable.$inferSelect>();
  for (const lt of all) map.set(lt.slug, lt);
  return map;
}
