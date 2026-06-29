// SERVER-SIDE ONLY.
// This module reads PME_CLIENT_SECRET and must never be imported into the
// browser bundle. It runs inside the Express server (see server/index.ts).

const PME_CLIENT_ID = process.env.PME_CLIENT_ID || "";
const PME_CLIENT_SECRET = process.env.PME_CLIENT_SECRET || "";
const API_DOMAIN = "api.matterport.com";
// const API_DOMAIN = "gc1-api.matterport.com"; // uncomment if you're using Gov Cloud

/**
 * Generate a Matterport Private Model Embed Link.
 * @see https://matterport.github.io/showcase-sdk/oauth_private_model_embed.html#generating-a-private-link
 */
const createMatterportEmbedLink = async (
  accessToken: string,
  modelId: string,
  validFor: string = "1m"
): Promise<any> => {
  const graphqlEndpoint = `https://${API_DOMAIN}/api/models/graph`;

  const query = `
    mutation createLink($modelId: ID!, $clientId: ID!, $clientSecret: String!, $validFor: Duration) {
      createPrivateModelEmbedLink(
        modelId: $modelId
        clientId: $clientId
        clientSecret: $clientSecret
        validFor: $validFor
      ) {
        accessToken
        application
        link
        validUntil
      }
    }
  `;

  const variables = {
    modelId,
    clientId: PME_CLIENT_ID,
    clientSecret: PME_CLIENT_SECRET,
    validFor,
  };

  const response = await fetch(graphqlEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (response.status === 200) {
    const result = await response.json();
    return result.data.createPrivateModelEmbedLink;
  }

  const errorData = await response.json();
  throw new Error(
    `[createMatterportEmbedLink] GraphQL request failed: ${response.status} ${response.statusText} - ${JSON.stringify(errorData)}`
  );
};

/**
 * Get a Matterport OAuth access token via the client_credentials grant.
 * @see https://matterport.github.io/showcase-sdk/oauth_private_model_embed.html#authorizing-to-the-matterport-api
 */
const getOauthAccessToken = async (): Promise<any> => {
  const OAUTH_ENDPOINT = `https://${API_DOMAIN}/api/oauth/token`;

  const params = new URLSearchParams();
  params.append("grant_type", "client_credentials");
  params.append("client_id", PME_CLIENT_ID);
  params.append("client_secret", PME_CLIENT_SECRET);

  const response = await fetch(OAUTH_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });

  if (response.status === 200) {
    return await response.json();
  }

  throw new Error(
    `[getOauthAccessToken] request failed: ${response.status} ${response.statusText}`
  );
};

/**
 * Mint a short-lived PME access token for a model. The OAuth token and the
 * client secret never leave the server; only the values returned here
 * (access_token + expires_in) are safe to hand to the browser.
 */
export const getPMEAccessToken = async (
  modelSid: string
): Promise<{ access_token: string; expires_in: number | string }> => {
  if (!PME_CLIENT_ID || !PME_CLIENT_SECRET) {
    throw new Error("Missing PME_CLIENT_ID / PME_CLIENT_SECRET");
  }

  // Step 1 - OAuth access token (uses the client secret)
  const oauth = await getOauthAccessToken();
  const oauthToken = oauth.access_token;
  if (!oauthToken) {
    throw new Error("No OAuth access token returned");
  }

  // Step 2 - PME access token (also uses the client secret)
  const link = await createMatterportEmbedLink(oauthToken, modelSid, "1m");

  return {
    access_token: link.accessToken || "",
    expires_in: link.validUntil || 0,
  };
};
