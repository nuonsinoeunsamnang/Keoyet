// A short-lived module worker that writes down a Khmer recording. The audio
// stays in this browser: the only external requests are fixed public model files.
import * as ort from "./runtime.mjs";
import { Recognizer } from "./kiri.mjs";
import { loadModel } from "./models.mjs";

// Kiri ASR Small, Apache 2.0. Medium is non-commercial: see credits.txt.
const base =
  "https://huggingface.co/kiritts/kiri-asr-small/resolve/a6fb7a177e07461ddd9541bfd9bd367b5e0d4d52/";
const files = {
  tokens: [
    "tokens.txt",
    "c262f1267620b7ce26783c230f51287aaaeb0607a477f9008bd0702b008aad39",
  ],
  decoder: [
    "decoder.int8.onnx",
    "4e6739a2d7694ae74d312dc344d5891ced4eb8e9aa89222a876292a0a1379ab4",
  ],
  joiner: [
    "joiner.int8.onnx",
    "096e60c7071f1695502598300453cc08a1f83bbea772bf5695ef19de769362f9",
  ],
  encoder: [
    "encoder.int8.onnx",
    "c7bd4948d99a2ea1a0266fd0436ccb41d110e9218655d86018a60cadde1716c4",
  ],
};
const rate = 16000;
const status = (message) => self.postMessage({ message });
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = {
  wasm: new URL("./runtime.wasm", import.meta.url).href,
  mjs: new URL("./ort-wasm-simd-threaded.mjs", import.meta.url).href,
};

async function listen(samples) {
  const model = {};
  try {
    for (const [part, [name, hash]] of Object.entries(files))
      model[part] = new Uint8Array(
        await loadModel({ url: base + name, hash }, (mb) =>
          status("Downloading the listener" + (mb ? " · " + mb + " MB" : "…")),
        ),
      );
  } catch {
    self.postMessage({
      error: "Couldn’t load the listener. Check your connection and retry.",
    });
    return;
  }
  status("Starting…");
  // These two settings dropped the fewest digits when we tested the model.
  const recognizer = await Recognizer.create({
    ...model,
    ort,
    tokens: new TextDecoder().decode(model.tokens),
    decodingMethod: "modified_beam_search",
    blankPenalty: 1.5,
  });
  const stream = recognizer.createStream();
  const seconds = Math.ceil(samples.length / rate);
  for (let at = 0; at < samples.length; at += rate) {
    status(`Listening · ${at / rate} of ${seconds} seconds`);
    stream.acceptWaveform(rate, samples.subarray(at, at + rate));
    while (recognizer.isReady(stream)) await recognizer.decodeStream(stream);
  }
  // Silence at the end lets the last words through.
  stream.acceptWaveform(
    rate,
    new Float32Array(
      Math.ceil(rate * Math.max(0.66, recognizer.chunkFrames * 0.01 + 0.21)),
    ),
  );
  stream.inputFinished();
  while (recognizer.isReady(stream)) await recognizer.decodeStream(stream);
  self.postMessage({ text: recognizer.getResult(stream).trim() });
}
self.onmessage = ({ data }) =>
  listen(data).catch(() =>
    self.postMessage({
      error: "Listening failed. Try again in a current desktop browser.",
    }),
  );
