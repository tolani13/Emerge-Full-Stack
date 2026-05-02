/**
 * Re-exports the shared database client and schema from @workspace/db.
 * All route handlers and services import from here.
 */
import { db } from "@workspace/db";
import * as schema from "@workspace/db/schema";

export { db, schema };
export type DB = typeof db;
