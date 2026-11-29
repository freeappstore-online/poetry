/**
 * Narrates poems off the main thread for community contribution. The model's
 * WebAssembly runtime is served from this app, not a CDN.
 */
import { serveKokoroWorker } from '@freeappstore/sdk/generation-kokoro/worker';

serveKokoroWorker({
  wasmPaths: {
    wasm: new URL('../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm', import.meta.url).href,
    mjs: new URL('../../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.mjs', import.meta.url).href,
  },
});
