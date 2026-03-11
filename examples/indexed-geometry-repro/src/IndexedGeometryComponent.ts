import * as THREE from 'three';
import { SceneComponent } from '../../../common/SceneComponents';

/**
 * Reproduction component for JSSDK-2977.
 *
 * Creates a simple BoxGeometry using an externally-imported THREE instance
 * (npm package `three`) rather than `this.context.three` provided by Showcase.
 *
 * Because the `Uint16Array` index buffer is created in the embedding page's
 * JavaScript realm, Showcase's WebGL proxy (webgl-memory) rejects it with:
 *   Error: unsupported bufferData src type 0,2,1,2,3,1,...
 *
 * The proxy's `isTypedArray` check uses `v.buffer instanceof ArrayBuffer`,
 * which fails cross-realm because the `ArrayBuffer` constructor in the
 * embedding page and the Showcase iframe are different objects.
 *
 * Fix: replace `v.buffer instanceof ArrayBuffer` with `ArrayBuffer.isView(v)`
 * in webgl-memory's isTypedArray — see JSSDK-2977.
 */
export class IndexedGeometryComponent extends SceneComponent {
  onInit() {
    // BoxGeometry produces an indexed mesh (Uint16Array index buffer).
    // Using external THREE here is the trigger — the resulting TypedArrays
    // are from the embedding page's realm, not Showcase's iframe realm.
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ color: 0xff4444, wireframe: false });
    const mesh = new THREE.Mesh(geometry, material);
    this.outputs.objectRoot = mesh;
  }
}

export const indexedGeometryComponentType = 'mp.indexedGeometryRepro';
export const makeIndexedGeometryComponent = () => new IndexedGeometryComponent();
