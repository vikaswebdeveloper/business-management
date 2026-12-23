/** id: the new or edited record, when the action creates one (used by quick-add to select it) */
export type ActionState = { ok: boolean; error?: string; at?: number; code?: "unverified"; id?: number };
