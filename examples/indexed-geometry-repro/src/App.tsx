import config from '../../../.sdk_examples.config.json';
import { useState, useEffect } from 'react';
import { WebComponent } from '@common/components';
import type { MpSdk } from '@common/public/assets/sdk';
import { indexedGeometryComponentType, makeIndexedGeometryComponent } from './IndexedGeometryComponent';
import './App.css';

/**
 * Reproduction for JSSDK-2977: cross-realm TypedArray rejection in
 * Showcase's WebGL proxy.
 *
 * Expected (buggy) behaviour:
 *   Console error: "unsupported bufferData src type 0,2,1,2,3,1,..."
 *
 * Root cause:
 *   webgl-memory's isTypedArray uses `v.buffer instanceof ArrayBuffer`.
 *   TypedArrays created in the embedding page's realm fail this check
 *   when evaluated inside the Showcase iframe's realm.
 *
 * Fix (JSSDK-2977):
 *   Replace with `ArrayBuffer.isView(v)` in webgl-memory.
 */
function App() {
  const [mpSdk, setMpSdk] = useState<MpSdk>();

  useEffect(() => {
    if (!mpSdk) return;

    mpSdk.App.state
      .waitUntil((state) => state.phase === mpSdk.App.Phase.PLAYING)
      .then(async () => {
        await mpSdk.Scene.register(indexedGeometryComponentType, makeIndexedGeometryComponent);

        const [obj] = await mpSdk.Scene.createObjects(1);
        const node = obj.addNode();
        node.addComponent(indexedGeometryComponentType);
        node.start();
        obj.start();
      });
  }, [mpSdk]);

  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <div style={{
        position: 'fixed', top: 16, left: 16, zIndex: 100,
        background: 'rgba(0,0,0,0.75)', color: 'white',
        padding: '12px 16px', borderRadius: 8, fontFamily: 'monospace', fontSize: 13,
        maxWidth: 480,
      }}>
        <strong>JSSDK-2977 Reproduction</strong><br /><br />
        A <code>BoxGeometry</code> is created using an externally-imported
        <code> three</code> package.<br /><br />
        Open DevTools → Console and look for:<br />
        <code style={{ color: '#ff6b6b' }}>Error: unsupported bufferData src type 0,2,1,...</code>
      </div>
      <WebComponent
        model={config.defaultSpace}
        getSdk={(sdk: MpSdk) => setMpSdk(sdk)}
      />
    </div>
  );
}

export default App;
