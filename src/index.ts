// IMPORT MATTERPORT TYPES
import type {
  ShowcaseBundleWindow,
  MpSdk,
  ConnectOptions,
} from "../bundle/sdk";

import { getPMEAccessToken } from "./pme.ts";

/*==================
  Showcase Variables
*==================*/
const showcaseIframe = document.getElementById("showcase") as HTMLIFrameElement;
const DOMAIN = "gc1-app.matterport.com";
const MODEL_ID = ""; // Set your Model SID here
const GOV_KEY = process.env.GOV_KEY || "";

console.log("=== GOV_KEY:", GOV_KEY);

/*================
  Initialized PME
=================*/
const setupPME = async (accessToken: any) => {
  // Construct the src URL for the iframe
  const src = `/bundle/showcase.html?m=${MODEL_ID}&play=1&qs=1&apiHost=https://${DOMAIN}&applicationKey=${GOV_KEY}`;

  // Set iFrame src
  showcaseIframe.setAttribute("src", src);

  // When the iframe is loaded
  showcaseIframe.addEventListener("load", async function () {
    try {
      // Get Bundle Window
      const sdkBundleWindow =
        showcaseIframe.contentWindow as ShowcaseBundleWindow;
      console.log("=== [MPSDK] iframe loaded ", accessToken);

      // Matterport Connection Config
      const options: ConnectOptions = {
        auth: accessToken.access_token,
        provider: "matterport",
        sdkType: "bundle",
      };

      // Connect to Matterport
      const mpSdk: MpSdk = await sdkBundleWindow.MP_SDK.connect(
        sdkBundleWindow,
        options
      );

      console.log("=== [MPSDK]", mpSdk);
    } catch (e) {
      console.error("===[Error] Cannot connect to MP_SDK", e);
      return;
    }
  });
};

/*====================================
  Get Access Token & generate the 
  PME link to set it to the iframe src
======================================*/
getPMEAccessToken(MODEL_ID) // Get Access Token
  .then((accessToken: any) => {
    setupPME(accessToken);
  })
  .catch((error: any) => {
    console.error("===[Error] getPMEAccessToken:", error);
  });
