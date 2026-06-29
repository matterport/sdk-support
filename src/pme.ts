// CLIENT-SIDE.
// No credentials live here. The browser asks the backend for a short-lived PME
// access token; the OAuth flow and the client secret stay on the server.
// See server/pme.ts and server/index.ts.

/**
 * Fetch a short-lived PME access token from our backend.
 * @param modelSid - The private model SID to mint a token for.
 */
export const getPMEAccessToken = async (
  modelSid: string
): Promise<{ access_token: string; expires_in: number | string }> => {
  const response = await fetch(`/api/pme-token?model=${encodeURIComponent(modelSid)}`);

  if (!response.ok) {
    throw new Error(`[getPMEAccessToken] request failed: ${response.status}`);
  }

  return await response.json();
};
