import "server-only";
import { rawDb } from "@/lib/db-raw";
import { scopeTo } from "@/lib/tenant";
import { activeBusinessId, activeCanWrite } from "@/lib/active-business";

/**
 * The client for all business data (items, parties, entries, payments ...). Every query is limited to the business the
 * logged-in person is working in; see src/lib/tenant.ts. For users, sessions and organisations use `rawDb`.
 */
export const db = scopeTo(rawDb, activeBusinessId, activeCanWrite);
