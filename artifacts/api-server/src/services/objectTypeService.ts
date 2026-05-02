/**
 * objectTypeService — data access for object_types table.
 */
import { eq } from "drizzle-orm";
import { db, schema } from "./db";

export async function getAllObjectTypes() {
  return db.select().from(schema.objectTypesTable).orderBy(schema.objectTypesTable.name);
}

export async function getObjectTypeById(id: number) {
  const rows = await db
    .select()
    .from(schema.objectTypesTable)
    .where(eq(schema.objectTypesTable.id, id));
  return rows[0] ?? null;
}

export async function getObjectTypeBySlug(slug: string) {
  const rows = await db
    .select()
    .from(schema.objectTypesTable)
    .where(eq(schema.objectTypesTable.slug, slug));
  return rows[0] ?? null;
}

export async function getObjectTypeMap(): Promise<Map<number, typeof schema.objectTypesTable.$inferSelect>> {
  const all = await getAllObjectTypes();
  const map = new Map<number, typeof schema.objectTypesTable.$inferSelect>();
  for (const t of all) map.set(t.id, t);
  return map;
}

export async function getObjectTypeSlugMap(): Promise<Map<string, typeof schema.objectTypesTable.$inferSelect>> {
  const all = await getAllObjectTypes();
  const map = new Map<string, typeof schema.objectTypesTable.$inferSelect>();
  for (const t of all) map.set(t.slug, t);
  return map;
}
