// SERVER-SIDE ONLY.
// Minimal backend that holds the Gov Cloud client secret and exposes a single
// endpoint the browser can call to obtain a short-lived PME access token.

import "dotenv/config";
import express from "express";
import { getPMEAccessToken } from "./pme.ts";
import { authorize, isModelAllowed } from "./auth.ts";

const app = express();
const PORT = process.env.PME_SERVER_PORT || 3001;

// GET /api/pme-token?model=<modelSid>
// Gated by authorize(); returns only { access_token, expires_in } — never the
// client secret.
app.get("/api/pme-token", authorize, async (req, res) => {
  const modelSid = String(req.query.model || "");
  if (!modelSid) {
    return res.status(400).json({ error: "Missing required 'model' query param" });
  }

  if (!isModelAllowed(modelSid)) {
    return res.status(403).json({ error: "Model not permitted" });
  }

  try {
    const token = await getPMEAccessToken(modelSid);
    return res.json(token);
  } catch (error) {
    console.error("[/api/pme-token] failed:", error);
    return res.status(500).json({ error: "Failed to create PME access token" });
  }
});

app.listen(PORT, () => {
  console.log(`PME token server listening on http://localhost:${PORT}`);
});
