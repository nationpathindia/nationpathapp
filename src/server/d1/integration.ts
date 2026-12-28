// Local opt-in integration abstraction.
// Supabase remains the default. D1 is selected only when explicitly enabled
// via the USE_D1_LOCAL flag in a local test environment. Never falls back
// silently after a D1 error.

export const USE_D1_LOCAL = process.env.USE_D1_LOCAL === "1";

export type DbBackend = "supabase" | "d1";

export function resolveBackend(): DbBackend {
  return USE_D1_LOCAL ? "d1" : "supabase";
}
