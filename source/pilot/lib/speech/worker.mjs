// A short-lived module worker. The only external request is a fixed public
// model URL. No text, names, request IDs, or audio are sent to the host.
import * as ort from "./runtime.mjs";
import { Mp3Encoder } from "./mp3.mjs";
import { loadModel } from "./models.mjs";
import { speechChunks, voiceIds } from "./voice-text.mjs";
const voices = {
  km: {
    url: "https://huggingface.co/sengtha/khmer-tts-female-v2/resolve/main/khmer_tts_v3.onnx",
    hash: "4a7dbd45b74892c83d95bf742d380725c977db481f0163701b519c568d206a12",
  },
  en: {
    url: "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ljspeech/medium/en_US-ljspeech-medium.onnx",
    hash: "6f52a751e2349abe7a76735eb09dc1875298c77ea2342ffd2fef79ff81b87f22",
  },
};
const status = (message) => self.postMessage({ message });
const rate = 22050;
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = {
  wasm: new URL("./runtime.wasm", import.meta.url).href,
  mjs: new URL("./ort-wasm-simd-threaded.mjs", import.meta.url).href,
};

async function speak(text, lang, file) {
  const km = lang === "km",
    chunks = speechChunks(text, lang);
  if (!chunks.length) throw Error("Write a message first.");
  status("Checking voice…");
  let bytes;
  try {
    bytes = await loadModel(
      voices[lang],
      (mb) => status("Downloading voice" + (mb ? " · " + mb + " MB" : "…")),
      file,
    );
  } catch {
    self.postMessage({
      download: voices[lang].url,
      error: file
        ? "This file doesn’t match the selected voice."
        : "Couldn’t load the voice. Retry, or download the model and choose it here.",
    });
    return;
  }
  status("Starting voice engine…");
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
    enableCpuMemArena: false,
  });
  bytes = null;
  const phonemize = km ? null : (await import("./phonemizer.mjs")).phonemize;
  const encoder = new Mp3Encoder(1, rate, 64);
  const encoded = [];
  let samples = 0;
  const encode = (pcm) => {
    const part = encoder.encodeBuffer(pcm);
    if (part.length) encoded.push(part);
  };
  try {
    for (let i = 0; i < chunks.length; i++) {
      status("Creating MP3 · " + (i + 1) + " of " + chunks.length);
      // The LJSpeech voice config specifies the "en" phoneme set.
      const phrase = km
        ? chunks[i]
        : (await phonemize(chunks[i], "en")).join(", ").normalize("NFD") + ".";
      const ids = voiceIds(phrase, lang);
      if (ids.length < 3) throw Error("Unsupported text.");
      const tokens = new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [
        1,
        ids.length,
      ]);
      const lengths = new ort.Tensor(
        "int64",
        BigInt64Array.of(BigInt(ids.length)),
        [1],
      );
      const feeds = km
        ? { x: tokens, x_lengths: lengths }
        : {
            input: tokens,
            input_lengths: lengths,
            scales: new ort.Tensor(
              "float32",
              Float32Array.of(0.667, 1, 0.333),
              [3],
            ),
          };
      const result = await session.run(feeds);
      const output = result[session.outputNames[0]];
      const wave = output.data;
      let peak = 0;
      for (const v of wave) peak = Math.max(peak, Math.abs(v));
      if (!Number.isFinite(peak) || peak < 0.00001 || wave.length < 500)
        throw Error("No speech.");
      const gain = 29000 / Math.max(0.15, peak);
      const pcm = Int16Array.from(wave, (x) => Math.round(x * gain));
      samples += pcm.length;
      encode(pcm);
      encode(new Int16Array(5500));
      output.dispose();
      for (const value of Object.values(feeds)) value.dispose();
    }
  } finally {
    await session.release();
  }
  encoded.push(encoder.flush());
  const blob = new Blob(encoded, { type: "audio/mpeg" });
  if (!blob.size || !samples) throw Error("Empty MP3.");
  self.postMessage({ audio: blob });
}
self.onmessage = ({ data: { text, lang, file } }) => {
  if (!Object.hasOwn(voices, lang) || !text.trim() || text.length > 2500)
    return self.postMessage({ error: "Use 1 to 2,500 characters." });
  speak(text, lang, file).catch(() =>
    self.postMessage({
      error:
        "Voice processing failed. Try a shorter message or a current desktop browser.",
    }),
  );
};
