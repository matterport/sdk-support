const GOV_PME_CLIENT_ID = process.env.GOV_PME_CLIENT_ID || "";
const GOV_PME_CLIENT_SECRET = process.env.GOV_PME_CLIENT_SECRET || "";
const GOV_DOMAIN = "gc1-api.matterport.com";

/**
 * Generate a Matterport Private Model Embed Link
 * @param accessToken
 * @param modelId
 * @param validFor
 * @returns
 * @see https://matterport.github.io/showcase-sdk/oauth_private_model_embed.html#generating-a-private-link
 */
const createMatterportEmbedLink = async (
  accessToken: string,
  modelId: string,
  validFor: string = "1m"
): Promise<any> => {
  const graphqlEndpoint = `https://${GOV_DOMAIN}/api/models/graph`;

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
    modelId: modelId,
    clientId: GOV_PME_CLIENT_ID,
    clientSecret: GOV_PME_CLIENT_SECRET,
    validFor: validFor,
  };

  try {
    // REQUEST 
    const response = await fetch(graphqlEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`, // Pass the retrieved access token here
      },
      body: JSON.stringify({
        query: query,
        variables: variables,
      }),
    });

    // RESPONSE
    if (response.status === 200) {
      const result = await response.json();
      console.log(
        "=== [createMatterportEmbedLink] successfully created PME Access Token:",
        result
      );
      return result.data.createPrivateModelEmbedLink; // Return the access token from the response
    } else {
      const errorData = await response.json();
      throw new Error(
        `=== [createMatterportEmbedLink] GraphQL request failed: ${response.status} ${
          response.statusText
        } - ${JSON.stringify(errorData)}`
      );
    }
  } catch (error) {
    console.error("=== Error at createMatterportEmbedLink:", error);
    throw error;
  }
};

/**
 * getOauthAccessToken
 * Function to get Matterport Access Token using Client Credentials
 * @param {string} clientId - The client ID for the Matterport application.
 * @param {string} clientSecret - The client secret for the Matterport application.
 * @returns {Promise<string>} - A promise that resolves to the access token.
 * @see: https://matterport.github.io/showcase-sdk/oauth_private_model_embed.html#authorizing-to-the-matterport-api
*/
const getOauthAccessToken = async (): Promise<any> => {
  const OAUTH_ENDPOINT = `https://${GOV_DOMAIN}/api/oauth/token`;
  // Create URLSearchParams
  const params = new URLSearchParams();

  // Adding Required parameters
  params.append("grant_type", "client_credentials");
  params.append("client_id", GOV_PME_CLIENT_ID);
  params.append("client_secret", GOV_PME_CLIENT_SECRET);

  try {
    // Make a POST request using fetch
    // @reference: https://developer.mozilla.org/en-US/docs/Web/API/Window/fetch
    const response = await fetch(OAUTH_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(), // Convert URLSearchParams to string
    });

    if (response.status == 200) {
      const data = await response.json();
      console.log(
        "=== [getOauthAccessToken] Success:",
        data
      );
      return data;
    }
  } catch (error) {
    console.error("=== [getOauthAccessToken]:", error);
    throw error;
  }
};

// Generate a Matterport Embed Link
export const getPMEAccessToken: any = async (modelSid: string) => {
  // My default values
  let accessToken = "";
  let expires = 0;

  // Step 1 - OAuth Access Token
  await getOauthAccessToken()
    .then((token) => {
      accessToken = token.access_token;
    })
    .catch((error) => {
      // For debugging purposes
      console.error("=== [getOauthAccessToken]", error);
    });

  // Step 2 - PME Access Token
  if (accessToken !== "") {
    await createMatterportEmbedLink(accessToken, modelSid, "1m")
      .then((token) => {
        accessToken = token.accessToken || "";
        expires = token.validUntil || "";
      })
      .catch((error) => {
        // For debugging purposes
        console.error("=== [Error] creating Matterport Embed Link:", error);
        throw error;
      });
  }

  return { access_token: accessToken, expires_in: expires };
};
export {};
