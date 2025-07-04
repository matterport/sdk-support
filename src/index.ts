import type { ShowcaseBundleWindow, MpSdk } from '../bundle/sdk.d.ts';
import { SDK_KEY } from '../privatekey.ts'

// Showcase
const showcaseIframe = document.getElementById('showcase') as HTMLIFrameElement;
const src = "/bundle/showcase.html?m=Smyyk5Bu75D&play=1&qs=1&log=0&sr=-.65,-.26&ss=661&applicationKey=" + SDK_KEY;
showcaseIframe.setAttribute('src', src);

const generatePMEAccessToken = function(){
  // Generate Access Token
  return 'Bearer ' + '';
}
// When the page fully loads
showcaseIframe.addEventListener('load', async function () {
  try {
    const sdkBundleWindow = showcaseIframe.contentWindow as ShowcaseBundleWindow;
    const access_token = generatePMEAccessToken();
    const SDK: MpSdk = await sdkBundleWindow.MP_SDK.connect(sdkBundleWindow,{
      auth: access_token
    });
    console.log('=== MPSDK', SDK);
  } catch (e) {
    console.error(e);
    return;
  }
});