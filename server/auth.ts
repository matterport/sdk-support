// SERVER-SIDE ONLY — authorization for the PME token endpoint.
//
// The /api/pme-token endpoint mints tokens that grant access to PRIVATE models.
// Without a gate, anyone who can reach the server can mint a token for any
// model SID. Two independent layers guard against that:
//
//   1. authorize()    — is the *caller* allowed to use this endpoint at all?
//   2. isModelAllowed() — is the *requested model* one this server may mint for?
//
// Both are intentionally simple and meant to be replaced/extended with your
// real app auth (session cookie, JWT, mTLS, etc.). See README "Security model".

import type { Request, Response, NextFunction } from "express";

// Shared secret the caller must present as `Authorization: Bearer <token>`.
// In production this endpoint should sit behind your own authenticated app
// (server-to-server, or a logged-in session) — a browser cannot safely hold
// this value. If unset, the server runs OPEN and logs a warning (dev only).
const PME_API_TOKEN = process.env.PME_API_TOKEN || "";

// Optional comma-separated allowlist of model SIDs this server may mint for.
// If empty, any SID is permitted (convenient for local dev, risky in prod).
const ALLOWED_MODELS = (process.env.PME_ALLOWED_MODELS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

if (!PME_API_TOKEN) {
  console.warn(
    "[auth] PME_API_TOKEN is not set — /api/pme-token is UNAUTHENTICATED. " +
      "Set PME_API_TOKEN (and front this with your own app auth) before deploying."
  );
}

/**
 * Constant-time-ish bearer-token check. Express middleware.
 * Rejects with 401 when a token is configured and the caller's doesn't match.
 */
export const authorize = (req: Request, res: Response, next: NextFunction) => {
  // No token configured → open (dev). The warning above already fired at boot.
  if (!PME_API_TOKEN) {
    return next();
  }

  const header = req.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  const provided = match?.[1] || "";

  if (provided && provided === PME_API_TOKEN) {
    return next();
  }

  return res.status(401).json({ error: "Unauthorized" });
};

/**
 * Whether this server is permitted to mint a token for the given model SID.
 * Returns true when no allowlist is configured.
 */
export const isModelAllowed = (modelSid: string): boolean => {
  if (ALLOWED_MODELS.length === 0) {
    return true;
  }
  return ALLOWED_MODELS.includes(modelSid);
};
