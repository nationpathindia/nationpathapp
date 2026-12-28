// Shared SESSION_SECRET validation used by every authentication path:
// the Worker edge handlers in src/worker.ts and the store-backed API in
// src/server/workerApi.ts (via store.setSessionSecret).
//
// Production (NODE_ENV=production) requires a non-empty secret of at least
// MIN_PRODUCTION_SECRET_LENGTH characters. Missing/weak production secrets
// must fail closed (503 at the HTTP layer); callers must never fall back to
// a locally minted random secret in production, because each isolate would
// then sign with a different key.
//
// Development/test (NODE_ENV absent or non-production) keeps the previous
// lenient behaviour: any non-empty secret is accepted, so local harnesses
// and short dev secrets keep working. Secret values are never logged here.

export const MIN_PRODUCTION_SECRET_LENGTH = 32;

export type SessionSecretValidation = {
  ok: boolean;
  production: boolean;
  reason?: "missing" | "too_short";
};

export function isProductionNodeEnv(nodeEnv: string | null | undefined): boolean {
  return nodeEnv === "production";
}

export function validateSessionSecret(
  secret: string | null | undefined,
  nodeEnv: string | null | undefined
): SessionSecretValidation {
  const production = isProductionNodeEnv(nodeEnv);
  if (production) {
    if (!secret) return { ok: false, production, reason: "missing" };
    if (secret.length < MIN_PRODUCTION_SECRET_LENGTH) return { ok: false, production, reason: "too_short" };
    return { ok: true, production };
  }
  if (!secret) return { ok: false, production, reason: "missing" };
  return { ok: true, production };
}
