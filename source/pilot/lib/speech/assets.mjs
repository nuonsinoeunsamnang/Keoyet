// Stage static, same-origin browser assets. No install-time model downloads.
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve(process.argv[2] || "public/voice-v1");
mkdirSync(dir, { recursive: true });
for (const [source, name] of Object.entries({
  "lib/speech/worker.mjs": "worker.js",
  "lib/speech/listen.mjs": "listen.mjs",
  "lib/speech/kiri.mjs": "kiri.mjs",
  "lib/speech/models.mjs": "models.mjs",
  "lib/speech/voice-text.mjs": "voice-text.mjs",
  "lib/speech/credits.txt": "credits.txt",
  "../../node_modules/onnxruntime-web/dist/ort.wasm.min.mjs": "runtime.mjs",
  "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs":
    "ort-wasm-simd-threaded.mjs",
  "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm":
    "runtime.wasm",
  "../../node_modules/phonemizer/dist/phonemizer.js": "phonemizer.mjs",
  "../../node_modules/phonemizer/LICENSE": "phonemizer-license.txt",
  "../../node_modules/@breezystack/lamejs/dist/lamejs.js": "mp3.mjs",
  "../../node_modules/@breezystack/lamejs/LICENSE": "lame-license.txt",
}))
  copyFileSync(source, resolve(dir, name));
