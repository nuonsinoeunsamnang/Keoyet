// Kiri ASR's recognition engine, unchanged. Do not edit: rebuild it instead.
// Source: https://github.com/mrrtmob/kiri-asr-js at 39b9cf762e0b9577d6bf9a08a9c3189d59d8dc0f
// Copyright KiriTTS. Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0
// Built with: echo 'export { Recognizer } from "./dist/model/engine.js"' |
//   esbuild --bundle --format=esm --target=es2022
// dist/model/fft.js
var RealFFT = class {
  size;
  cos;
  sin;
  rev;
  re;
  im;
  /** size: transform length, a power of two. */
  constructor(size) {
    if (size < 2 || (size & size - 1) !== 0)
      throw new Error(`FFT size must be a power of two, got ${size}`);
    this.size = size;
    this.cos = new Float64Array(size / 2);
    this.sin = new Float64Array(size / 2);
    for (let i = 0; i < size / 2; i++) {
      const a = -2 * Math.PI * i / size;
      this.cos[i] = Math.cos(a);
      this.sin[i] = Math.sin(a);
    }
    const bits = Math.log2(size);
    this.rev = new Uint32Array(size);
    for (let i = 0; i < size; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++)
        r |= (i >> b & 1) << bits - 1 - b;
      this.rev[i] = r;
    }
    this.re = new Float64Array(size);
    this.im = new Float64Array(size);
  }
  /**
   * Power spectrum |X[k]|^2 for k = 0 .. out.length-1 (at most size/2 + 1 bins).
   * `input` may be shorter than the transform; it is zero-padded.
   */
  power(input, out) {
    const n = this.size;
    const { re, im, rev, cos, sin } = this;
    const len = Math.min(input.length, n);
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < len; i++)
      re[rev[i]] = input[i];
    for (let half = 1; half < n; half <<= 1) {
      const step = n / (half << 1);
      for (let start = 0; start < n; start += half << 1) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = start + j;
          const b = a + half;
          const wr = cos[k];
          const wi = sin[k];
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] = re[a] + xr;
          im[a] = im[a] + xi;
        }
      }
    }
    for (let k = 0; k < out.length; k++)
      out[k] = re[k] * re[k] + im[k] * im[k];
  }
};

// dist/model/features.js
var SAMPLE_RATE = 16e3;
var WIN = 400;
var SHIFT = 160;
var NFFT = 512;
var NUM_MEL = 80;
var EPS = 11920928955078125e-23;
var PREEMPH = Math.fround(0.97);
var FIRST = Math.fround(1 - 0.97);
var f32 = Math.fround;
var mel = (f) => 1127 * Math.log(1 + f / 700);
function melBanks() {
  const low = mel(20);
  const high = mel(SAMPLE_RATE / 2 - 400);
  const delta = (high - low) / (NUM_MEL + 1);
  const bins = NFFT / 2;
  const banks = [];
  for (let m = 0; m < NUM_MEL; m++) {
    const left = low + m * delta;
    const centre = left + delta;
    const right = left + 2 * delta;
    const row = new Float32Array(bins);
    let first = bins;
    let last = -1;
    for (let k = 0; k < bins; k++) {
      const x = mel(k * (SAMPLE_RATE / NFFT));
      if (x <= left || x >= right)
        continue;
      row[k] = x <= centre ? (x - left) / (centre - left) : (right - x) / (right - centre);
      if (k < first)
        first = k;
      last = k;
    }
    banks.push(last < 0 ? { start: 0, weights: new Float32Array(0) } : { start: first, weights: row.slice(first, last + 1) });
  }
  return banks;
}
function poveyWindow() {
  const w = new Float32Array(WIN);
  for (let i = 0; i < WIN; i++)
    w[i] = Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1)), 0.85);
  return w;
}
var BANKS = melBanks();
var WINDOW = poveyWindow();
var OnlineFbank = class {
  // samples of the current utterance that a later frame can still read
  buf = new Float32Array(SAMPLE_RATE);
  bufStart = 0;
  // index of buf[0] in the whole signal
  length = 0;
  // samples received
  done = 0;
  // frames already returned
  fft = new RealFFT(NFFT);
  frame = new Float32Array(WIN);
  spectrum = new Float64Array(NFFT / 2);
  /** Number of samples received so far. */
  get numSamples() {
    return this.length;
  }
  compute(upto) {
    if (upto <= this.done)
      return new Float32Array(0);
    const n = this.length;
    const out = new Float32Array((upto - this.done) * NUM_MEL);
    const { frame, spectrum, buf, bufStart } = this;
    let o = 0;
    for (let f = this.done; f < upto; f++) {
      const start = f * SHIFT + SHIFT / 2 - WIN / 2;
      let sum = 0;
      for (let j = 0; j < WIN; j++) {
        let idx = start + j;
        if (idx < 0)
          idx = -idx - 1;
        if (idx >= n)
          idx = 2 * n - 1 - idx;
        if (idx < 0)
          idx = 0;
        else if (idx > n - 1)
          idx = n - 1;
        const v = buf[idx - bufStart];
        frame[j] = v;
        sum += v;
      }
      const mean = f32(sum / WIN);
      let prev = f32(frame[0] - mean);
      frame[0] = f32(f32(prev * FIRST) * WINDOW[0]);
      for (let j = 1; j < WIN; j++) {
        const cur = f32(frame[j] - mean);
        frame[j] = f32(f32(cur - f32(PREEMPH * prev)) * WINDOW[j]);
        prev = cur;
      }
      this.fft.power(frame, spectrum);
      for (let k = 0; k < spectrum.length; k++)
        spectrum[k] = f32(spectrum[k]);
      for (let m = 0; m < NUM_MEL; m++) {
        const { start: s, weights } = BANKS[m];
        let e = 0;
        for (let k = 0; k < weights.length; k++)
          e += spectrum[s + k] * weights[k];
        out[o++] = Math.log(Math.max(f32(e), EPS));
      }
    }
    this.done = upto;
    const keepFrom = Math.max(0, this.done * SHIFT + SHIFT / 2 - WIN / 2);
    if (keepFrom > this.bufStart) {
      this.buf.copyWithin(0, keepFrom - this.bufStart, n - this.bufStart);
      this.bufStart = keepFrom;
    }
    return out;
  }
  /** Add samples; returns the new final frames as a flat array of length frames * 80. */
  feed(samples) {
    const used = this.length - this.bufStart;
    if (used + samples.length > this.buf.length) {
      const bigger = new Float32Array(Math.max(2 * this.buf.length, used + samples.length));
      bigger.set(this.buf.subarray(0, used));
      this.buf = bigger;
    }
    this.buf.set(samples, used);
    this.length += samples.length;
    const ready = Math.floor((this.length - (SHIFT / 2 + WIN / 2)) / SHIFT) + 1;
    return this.compute(Math.max(ready, this.done));
  }
  /** The remaining frames, with the end of the signal mirrored. */
  flush() {
    if (this.length === 0)
      return new Float32Array(0);
    return this.compute(Math.floor((this.length + SHIFT / 2) / SHIFT));
  }
};

// dist/model/protobuf.js
function eachField(buf, start, end, visit) {
  let pos = start;
  const f = { num: 0, wire: 0, value: 0, start: 0, end: 0 };
  const varint = () => {
    let value = 0;
    let scale = 1;
    for (; ; ) {
      if (pos >= end)
        throw new Error("protobuf: truncated varint");
      const b = buf[pos++];
      value += (b & 127) * scale;
      if (!(b & 128))
        return value;
      scale *= 128;
    }
  };
  while (pos < end) {
    const key = varint();
    f.num = Math.floor(key / 8);
    f.wire = key % 8;
    f.value = 0;
    if (f.wire === 0) {
      f.value = varint();
      f.start = f.end = pos;
    } else if (f.wire === 1) {
      f.start = pos;
      f.end = pos += 8;
    } else if (f.wire === 2) {
      const n = varint();
      f.start = pos;
      f.end = pos += n;
    } else if (f.wire === 5) {
      f.start = pos;
      f.end = pos += 4;
    } else {
      throw new Error(`protobuf: unsupported wire type ${f.wire}`);
    }
    if (pos > end)
      throw new Error("protobuf: field runs past the end of the message");
    visit(f);
  }
}
var utf8 = new TextDecoder("utf-8");
function readString(buf, start, end) {
  return utf8.decode(buf.subarray(start, end));
}
function toSigned(value) {
  return value >= 2 ** 63 ? value - 2 ** 64 : value;
}

// dist/model/onnx-meta.js
var ELEM_TYPES = {
  1: "float32",
  2: "uint8",
  3: "int8",
  4: "uint16",
  5: "int16",
  6: "int32",
  7: "int64",
  8: "string",
  9: "bool",
  10: "float16",
  11: "float64",
  12: "uint32",
  13: "uint64"
};
function valueInfo(buf, start, end) {
  const info = { name: "", type: "", shape: [] };
  eachField(buf, start, end, (f) => {
    if (f.num === 1 && f.wire === 2)
      info.name = readString(buf, f.start, f.end);
    else if (f.num === 2 && f.wire === 2) {
      eachField(buf, f.start, f.end, (t) => {
        if (t.num !== 1 || t.wire !== 2)
          return;
        eachField(buf, t.start, t.end, (tt) => {
          if (tt.num === 1 && tt.wire === 0)
            info.type = ELEM_TYPES[tt.value] ?? `type${tt.value}`;
          else if (tt.num === 2 && tt.wire === 2) {
            eachField(buf, tt.start, tt.end, (d) => {
              if (d.num !== 1 || d.wire !== 2)
                return;
              let dim = "";
              eachField(buf, d.start, d.end, (dd) => {
                if (dd.num === 1 && dd.wire === 0)
                  dim = toSigned(dd.value);
                else if (dd.num === 2 && dd.wire === 2)
                  dim = readString(buf, dd.start, dd.end);
              });
              info.shape.push(dim);
            });
          }
        });
      });
    }
  });
  return info;
}
function readOnnxInfo(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const metadata = {};
  const inputs = [];
  const outputs = [];
  const weights = /* @__PURE__ */ new Set();
  let sawGraph = false;
  eachField(buf, 0, buf.length, (f) => {
    if (f.wire !== 2)
      return;
    if (f.num === 14) {
      let key = "";
      let value = "";
      eachField(buf, f.start, f.end, (m) => {
        if (m.num === 1 && m.wire === 2)
          key = readString(buf, m.start, m.end);
        else if (m.num === 2 && m.wire === 2)
          value = readString(buf, m.start, m.end);
      });
      metadata[key] = value;
    } else if (f.num === 7) {
      sawGraph = true;
      eachField(buf, f.start, f.end, (g) => {
        if (g.wire !== 2)
          return;
        if (g.num === 11)
          inputs.push(valueInfo(buf, g.start, g.end));
        else if (g.num === 12)
          outputs.push(valueInfo(buf, g.start, g.end));
        else if (g.num === 5) {
          eachField(buf, g.start, g.end, (t) => {
            if (t.num === 8 && t.wire === 2)
              weights.add(readString(buf, t.start, t.end));
          });
        }
      });
    }
  });
  if (!sawGraph)
    throw new Error("not an ONNX model file (no graph found)");
  return { metadata, inputs: inputs.filter((i) => !weights.has(i.name)), outputs };
}

// dist/model/resample.js
var ZEROS = 6;
function pairwiseSum(a, start, n) {
  if (n < 8) {
    let res = 0;
    for (let i = 0; i < n; i++)
      res += a[start + i];
    return res;
  }
  if (n <= 128) {
    let r0 = a[start], r1 = a[start + 1], r2 = a[start + 2], r3 = a[start + 3];
    let r4 = a[start + 4], r5 = a[start + 5], r6 = a[start + 6], r7 = a[start + 7];
    let i = 8;
    for (; i < n - n % 8; i += 8) {
      const p = start + i;
      r0 += a[p];
      r1 += a[p + 1];
      r2 += a[p + 2];
      r3 += a[p + 3];
      r4 += a[p + 4];
      r5 += a[p + 5];
      r6 += a[p + 6];
      r7 += a[p + 7];
    }
    let res = r0 + r1 + (r2 + r3) + (r4 + r5 + (r6 + r7));
    for (; i < n; i++)
      res += a[start + i];
    return res;
  }
  let n2 = Math.floor(n / 2);
  n2 -= n2 % 8;
  return pairwiseSum(a, start, n2) + pairwiseSum(a, start + n2, n - n2);
}
var Resampler = class {
  rateIn;
  rateOut;
  cutoff;
  /** Filter half-width in seconds. */
  width;
  /** Filter half-width in input samples. */
  half;
  buf = new Float32Array(0);
  // input samples not yet fully used
  bufLen = 0;
  bufStart = 0;
  // index of buf[0] in the whole input
  nIn = 0;
  // input samples received
  nOut = 0;
  // output samples produced
  terms;
  constructor(rateIn, rateOut) {
    this.rateIn = Math.trunc(rateIn);
    this.rateOut = Math.trunc(rateOut);
    if (!(this.rateIn > 0) || !(this.rateOut > 0))
      throw new Error(`invalid sample rates ${rateIn} -> ${rateOut}`);
    this.cutoff = 0.99 * 0.5 * Math.min(this.rateIn, this.rateOut);
    this.width = ZEROS / (2 * this.cutoff);
    this.half = Math.ceil(this.width * this.rateIn);
    this.terms = new Float64Array(2 * this.half + 2);
  }
  /** Output samples [nOut, lastOut). */
  produce(lastOut) {
    if (lastOut <= this.nOut)
      return new Float32Array(0);
    const { rateIn, rateOut, cutoff, width, half, terms, buf, bufLen, bufStart } = this;
    const out = new Float32Array(lastOut - this.nOut);
    const taps = terms.length;
    for (let k = this.nOut, o = 0; k < lastOut; k++, o++) {
      const t = k / rateOut;
      const centre = Math.floor(t * rateIn);
      for (let j = 0; j < taps; j++) {
        const idx = centre - half + j;
        const rel = idx - bufStart;
        if (rel < 0 || rel >= bufLen) {
          terms[j] = 0;
          continue;
        }
        const dt = t - idx / rateIn;
        if (Math.abs(dt) >= width) {
          terms[j] = 0;
          continue;
        }
        const a = 2 * cutoff * dt;
        const y = Math.PI * (a === 0 ? 1e-20 : a);
        let w = 2 * cutoff * (Math.sin(y) / y);
        w *= 0.5 * (1 + Math.cos(Math.PI * dt / width));
        terms[j] = buf[rel] * (w / rateIn);
      }
      out[o] = pairwiseSum(terms, 0, taps);
    }
    this.nOut = lastOut;
    const keepFrom = Math.floor(this.nOut / rateOut * rateIn) - half - 1;
    const drop = Math.max(0, Math.min(keepFrom - bufStart, bufLen));
    if (drop) {
      this.buf.copyWithin(0, drop, bufLen);
      this.bufLen -= drop;
      this.bufStart += drop;
    }
    return out;
  }
  /** Add input samples; returns the output samples that are final so far. */
  feed(samples) {
    if (this.bufLen + samples.length > this.buf.length) {
      const bigger = new Float32Array(Math.max(2 * this.buf.length, this.bufLen + samples.length));
      bigger.set(this.buf.subarray(0, this.bufLen));
      this.buf = bigger;
    }
    this.buf.set(samples, this.bufLen);
    this.bufLen += samples.length;
    this.nIn += samples.length;
    const ready = Math.floor((this.nIn - this.half - 2) * this.rateOut / this.rateIn);
    return this.produce(Math.max(ready, this.nOut));
  }
  /** The remaining output samples, once no more input will come. */
  flush() {
    return this.produce(Math.floor(this.nIn * this.rateOut / this.rateIn));
  }
};

// dist/text.js
var WS = "\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
var WS_RUN = new RegExp(`[${WS}]+`, "g");
var WS_EDGES = new RegExp(`^[${WS}]+|[${WS}]+$`, "g");
var WS_CHAR = new RegExp(`^[${WS}]$`);
function strip(text) {
  return text.replace(WS_EDGES, "");
}

// dist/model/engine.js
var BLANK = 0;
var FRAME_SECONDS = 0.04;
var MAX_TOKENS_PER_FRAME = 5;
var f322 = Math.fround;
function logAddExp(a, b) {
  if (a === b)
    return a + Math.LN2;
  const d = a - b;
  if (d > 0)
    return a + Math.log1p(Math.exp(-d));
  if (d <= 0)
    return b + Math.log1p(Math.exp(d));
  return NaN;
}
function logSoftmax(scores, at, n) {
  let max = -Infinity;
  for (let i = at; i < at + n; i++)
    if (scores[i] > max)
      max = scores[i];
  let sum = 0;
  for (let i = at; i < at + n; i++)
    sum += f322(Math.exp(f322(scores[i] - max)));
  const logSum = f322(Math.log(f322(sum)));
  for (let i = at; i < at + n; i++)
    scores[i] = f322(scores[i] - max) - logSum;
}
function largest(scores, at, size, n) {
  const top = [];
  for (let i = at; i < at + size; i++) {
    const v = scores[i];
    if (top.length === n && !(v > scores[top[n - 1]]))
      continue;
    let to = top.length;
    while (to > 0 && v > scores[top[to - 1]])
      to--;
    top.splice(to, 0, i);
    if (top.length > n)
      top.pop();
  }
  return top;
}
function loadTokens(text) {
  const table = /* @__PURE__ */ new Map();
  let max = -1;
  for (const line of text.split(/\r\n|\r|\n/)) {
    if (!line)
      continue;
    const at = line.lastIndexOf(" ");
    if (at < 0)
      throw new Error(`tokens.txt: cannot read the line ${JSON.stringify(line)}`);
    const idx = Number.parseInt(line.slice(at + 1), 10);
    if (!Number.isInteger(idx))
      throw new Error(`tokens.txt: cannot read the line ${JSON.stringify(line)}`);
    table.set(idx, line.slice(0, at));
    if (idx > max)
      max = idx;
  }
  if (max < 0)
    throw new Error("tokens.txt is empty");
  return Array.from({ length: max + 1 }, (_, i) => table.get(i) ?? "");
}
var EngineStream = class {
  rec;
  /** Hotwords of this stream; by default the ones the recogniser was created with. */
  contextGraph;
  resampler = null;
  fbank = new OnlineFbank();
  /** Feature frames not yet given to the encoder. */
  frames = [];
  encStates;
  inputDone = false;
  hyps = /* @__PURE__ */ new Map();
  framesDecoded = 0;
  /** Encoder frames decoded since the stream began (never reset). */
  framesTotal = 0;
  constructor(rec, contextGraph) {
    this.rec = rec;
    this.contextGraph = contextGraph === void 0 ? rec.contextGraph : contextGraph;
    this.encStates = rec.initialStates();
    this.resetDecoding();
  }
  /** Start a new segment. The encoder keeps its memory of the audio so far. */
  resetDecoding() {
    const ctx = new Array(this.rec.contextSize - 1).fill(-1);
    ctx.push(BLANK);
    const graph = this.contextGraph;
    this.hyps = /* @__PURE__ */ new Map([[ctx.join(","), {
      tokens: ctx,
      logProb: 0,
      trailing: 0,
      state: graph ? graph.root : null,
      frames: [],
      nextFrame: this.framesTotal,
      memory: null
    }]]);
    this.framesDecoded = 0;
  }
  acceptWaveform(sampleRate, samples) {
    let x = samples;
    if (sampleRate !== SAMPLE_RATE) {
      if (this.resampler === null)
        this.resampler = new Resampler(sampleRate, SAMPLE_RATE);
      x = this.resampler.feed(x);
    }
    this.push(this.fbank.feed(x));
  }
  inputFinished() {
    if (this.inputDone)
      return;
    if (this.resampler !== null)
      this.push(this.fbank.feed(this.resampler.flush()));
    this.push(this.fbank.flush());
    this.inputDone = true;
  }
  push(feats) {
    for (let i = 0; i < feats.length; i += NUM_MEL)
      this.frames.push(feats.subarray(i, i + NUM_MEL));
  }
  /** The most likely hypothesis. A bonus held for a hotword that was never finished does not count. */
  best() {
    let best;
    let bestValue = -Infinity;
    for (const h of this.hyps.values()) {
      const value = h.logProb - (h.state !== null ? h.state.total : 0);
      if (best === void 0 || value > bestValue) {
        best = h;
        bestValue = value;
      }
    }
    return best;
  }
};
var Recognizer = class _Recognizer {
  ort;
  encoder;
  decoder;
  joiner;
  /** Feature frames the encoder reads per call. */
  chunkFrames;
  /** ... of which this many are new. */
  chunkShift;
  contextSize;
  /** The model says with every token how many frames to move on. */
  hasDurations;
  tokens;
  decodingMethod;
  blankPenalty;
  maxActivePaths;
  endpointing;
  rule1;
  rule2;
  rule3;
  contextGraph;
  /** The encoder's custom metadata, as stored in the model file. */
  metadata;
  decCache = /* @__PURE__ */ new Map();
  stateInputs;
  encOutputs;
  decOutput;
  joinerOutput;
  durationOutput;
  /** Size of the decoder's own memory; 0 = it has none. */
  memorySize;
  startMemory = null;
  constructor(ort, encoder, decoder, joiner, encoderInputs, metadata, contextSize, memorySize, o) {
    this.ort = ort;
    this.encoder = encoder;
    this.decoder = decoder;
    this.joiner = joiner;
    this.metadata = metadata;
    const T = Number.parseInt(metadata["T"] ?? "", 10);
    const shift = Number.parseInt(metadata["decode_chunk_len"] ?? "", 10);
    if (!Number.isInteger(T) || !Number.isInteger(shift)) {
      const missing = Number.isInteger(T) ? "decode_chunk_len" : "T";
      throw new Error(`the encoder is not a streaming Kiri ASR encoder (missing '${missing}' in its metadata)`);
    }
    this.chunkFrames = T;
    this.chunkShift = shift;
    this.stateInputs = encoderInputs.filter((i) => i.name !== "x");
    this.encOutputs = encoder.outputNames;
    this.decOutput = decoder.outputNames[0];
    this.joinerOutput = joiner.outputNames[0];
    this.durationOutput = joiner.outputNames[1] ?? "";
    this.hasDurations = this.durationOutput !== "";
    this.memorySize = memorySize;
    this.contextSize = contextSize;
    this.tokens = typeof o.tokens === "string" ? loadTokens(o.tokens) : [...o.tokens];
    this.decodingMethod = o.decodingMethod ?? "greedy_search";
    this.blankPenalty = Number(o.blankPenalty ?? 0);
    this.maxActivePaths = Math.trunc(o.maxActivePaths ?? 4);
    this.endpointing = Boolean(o.enableEndpointDetection);
    this.rule1 = o.rule1MinTrailingSilence ?? 2.4;
    this.rule2 = o.rule2MinTrailingSilence ?? 1.2;
    this.rule3 = o.rule3MinUtteranceLength ?? 20;
    this.contextGraph = o.contextGraph ?? null;
  }
  static async create(o) {
    const method = o.decodingMethod ?? "greedy_search";
    if (method !== "greedy_search" && method !== "modified_beam_search") {
      throw new Error(`decodingMethod must be 'greedy_search' or 'modified_beam_search', got ${JSON.stringify(method)}`);
    }
    if (o.contextGraph && method !== "modified_beam_search") {
      throw new Error("hotwords need decodingMethod='modified_beam_search'");
    }
    const encInfo = readOnnxInfo(o.encoder);
    const decInfo = readOnnxInfo(o.decoder);
    const contextSize = Number(decInfo.inputs[0]?.shape[1]);
    if (!Number.isInteger(contextSize) || contextSize < 1) {
      throw new Error("cannot read the context size from the decoder's input shape");
    }
    const memory = decInfo.inputs.find((i) => i.name === "h");
    const memorySize = memory ? Number(memory.shape[1]) : 0;
    if (!Number.isInteger(memorySize))
      throw new Error("cannot read the size of the decoder's memory from its input shape");
    const options = {
      intraOpNumThreads: Math.max(1, Math.trunc(o.numThreads ?? 1)),
      interOpNumThreads: 1,
      logSeverityLevel: 3,
      ...o.sessionOptions
    };
    const { InferenceSession } = o.ort;
    const encoder = await InferenceSession.create(o.encoder, options);
    const decoder = await InferenceSession.create(o.decoder, options);
    const joiner = await InferenceSession.create(o.joiner, options);
    return new _Recognizer(o.ort, encoder, decoder, joiner, encInfo.inputs, encInfo.metadata, contextSize, memorySize, o);
  }
  /** Frees the three onnxruntime sessions. The recogniser cannot be used afterwards. */
  async release() {
    await Promise.all([this.encoder.release(), this.decoder.release(), this.joiner.release()]);
    this.decCache.clear();
  }
  // ---- model calls ------------------------------------------------------------
  /** The encoder's memory starts as zeros (shapes come from the model file). */
  initialStates() {
    const states = {};
    for (const input of this.stateInputs) {
      const dims = input.shape.map((d) => typeof d === "string" ? 1 : d);
      const size = dims.reduce((a, b) => a * b, 1);
      states[input.name] = input.type.includes("int64") ? new this.ort.Tensor("int64", new BigInt64Array(size), dims) : new this.ort.Tensor("float32", new Float32Array(size), dims);
    }
    return states;
  }
  /** The decoder's vector after the tokens of a hypothesis. */
  async decoderOut(hyp) {
    if (this.memorySize)
      return (await this.remember(hyp)).out;
    const context = hyp.tokens.slice(-this.contextSize);
    const key = context.join(",");
    let v = this.decCache.get(key);
    if (v === void 0) {
      const y = new this.ort.Tensor("int64", BigInt64Array.from(context, (t) => BigInt(t)), [1, this.contextSize]);
      const out = await this.decoder.run({ y });
      v = Float32Array.from(out[this.decOutput].data);
      if (this.decCache.size > 2e4)
        this.decCache.clear();
      this.decCache.set(key, v);
    }
    return v;
  }
  /** Brings the decoder memory of a hypothesis up to its last token. */
  async remember(hyp) {
    const { tokens } = hyp;
    if (hyp.memory === null) {
      if (this.startMemory === null) {
        const zeros = () => new this.ort.Tensor("float32", new Float32Array(this.memorySize), [1, this.memorySize]);
        this.startMemory = await this.decoderStep(tokens.slice(0, this.contextSize), zeros(), zeros(), this.contextSize);
      }
      hyp.memory = { ...this.startMemory, next: /* @__PURE__ */ new Map() };
    }
    while (hyp.memory.length < tokens.length) {
      const from = hyp.memory;
      const y = tokens[from.length];
      let to = from.next.get(y);
      if (to === void 0) {
        const length = from.length + 1;
        to = await this.decoderStep(tokens.slice(length - this.contextSize, length), from.h, from.c, length);
        from.next.set(y, to);
      }
      hyp.memory = to;
    }
    return hyp.memory;
  }
  async decoderStep(context, h, c, length) {
    const y = new this.ort.Tensor("int64", BigInt64Array.from(context, (t) => BigInt(t)), [1, this.contextSize]);
    const out = await this.decoder.run({ y, h, c });
    return { length, out: Float32Array.from(out["decoder_out"].data), h: out["new_h"], c: out["new_c"], next: /* @__PURE__ */ new Map() };
  }
  /** encFrame [D], dec: N vectors -> logits [N * vocab] and, if the model has them, durations [N * D] (fresh arrays). */
  async join(encFrame, dec) {
    const n = dec.length;
    const enc = new Float32Array(n * encFrame.length);
    const width = dec[0].length;
    const decoderOut = new Float32Array(n * width);
    for (let i = 0; i < n; i++) {
      enc.set(encFrame, i * encFrame.length);
      decoderOut.set(dec[i], i * width);
    }
    const out = await this.joiner.run({
      encoder_out: new this.ort.Tensor("float32", enc, [n, encFrame.length]),
      decoder_out: new this.ort.Tensor("float32", decoderOut, [n, width])
    });
    return {
      logits: out[this.joinerOutput].data,
      durations: this.hasDurations ? out[this.durationOutput].data : null
    };
  }
  // ---- the stream API -----------------------------------------------------------
  /** contextGraph: left out = the recogniser's hotwords; null = none for this stream. */
  createStream(contextGraph) {
    if (contextGraph && this.decodingMethod !== "modified_beam_search") {
      throw new Error("hotwords need decodingMethod='modified_beam_search'");
    }
    return new EngineStream(this, contextGraph);
  }
  isReady(s) {
    return s.frames.length >= this.chunkFrames;
  }
  /** Run the encoder on one chunk and decode the frames it returns. */
  async decodeStream(s) {
    const x = new Float32Array(this.chunkFrames * NUM_MEL);
    for (let i = 0; i < this.chunkFrames; i++)
      x.set(s.frames[i], i * NUM_MEL);
    s.frames = s.frames.slice(this.chunkShift);
    const out = await this.encoder.run({ ...s.encStates, x: new this.ort.Tensor("float32", x, [1, this.chunkFrames, NUM_MEL]) });
    const states = {};
    for (const name of this.encOutputs.slice(1))
      states[name.slice("new_".length)] = out[name];
    s.encStates = states;
    const encOut = out[this.encOutputs[0]];
    const data = encOut.data;
    const numFrames = encOut.dims[1];
    const dim = encOut.dims[2];
    const greedy = this.decodingMethod === "greedy_search";
    for (let t = 0; t < numFrames; t++) {
      const frame = data.subarray(t * dim, (t + 1) * dim);
      if (this.hasDurations)
        await this.durationStep(s, frame);
      else if (greedy)
        await this.greedyStep(s, frame);
      else
        await this.beamStep(s, frame);
      s.framesDecoded += 1;
      s.framesTotal += 1;
    }
  }
  async greedyStep(s, frame) {
    const [key, hyp] = s.hyps.entries().next().value;
    const { logits } = await this.join(frame, [await this.decoderOut(hyp)]);
    if (this.blankPenalty)
      logits[BLANK] = logits[BLANK] - this.blankPenalty;
    let y = 0;
    for (let i = 1; i < logits.length; i++)
      if (logits[i] > logits[y])
        y = i;
    if (y === BLANK) {
      s.hyps = /* @__PURE__ */ new Map([[key, { ...hyp, trailing: hyp.trailing + 1, state: null }]]);
    } else {
      const tokens = [...hyp.tokens, y];
      s.hyps = /* @__PURE__ */ new Map([[tokens.join(","), { ...hyp, tokens, trailing: 0, state: null, frames: [...hyp.frames, s.framesTotal] }]]);
    }
  }
  /** Keep the best few hypotheses; each may add at most one token per frame. */
  async beamStep(s, frame) {
    const hyps = [...s.hyps.values()];
    const dec = [];
    for (const h of hyps)
      dec.push(await this.decoderOut(h));
    const { logits: scores } = await this.join(frame, dec);
    const vocab = scores.length / hyps.length;
    for (let h = 0; h < hyps.length; h++) {
      const row = h * vocab;
      if (this.blankPenalty)
        scores[row + BLANK] = scores[row + BLANK] - this.blankPenalty;
      logSoftmax(scores, row, vocab);
      const lp = f322(hyps[h].logProb);
      for (let i = 0; i < vocab; i++)
        scores[row + i] = scores[row + i] + lp;
    }
    const top = largest(scores, 0, scores.length, Math.min(this.maxActivePaths, scores.length));
    const graph = s.contextGraph;
    const next = /* @__PURE__ */ new Map();
    for (const i of top) {
      const hyp = hyps[Math.floor(i / vocab)];
      const y = i % vocab;
      let lp = scores[i];
      let state = hyp.state;
      let tokens;
      let trailing;
      let frames = hyp.frames;
      if (y === BLANK) {
        tokens = hyp.tokens;
        trailing = hyp.trailing + 1;
      } else {
        tokens = [...hyp.tokens, y];
        trailing = 0;
        frames = [...hyp.frames, s.framesTotal];
        if (graph !== null) {
          const [bonus, to] = graph.step(state, y);
          lp += bonus;
          state = to;
        }
      }
      const key = tokens.join(",");
      const old = next.get(key);
      if (old === void 0)
        next.set(key, { ...hyp, tokens, logProb: lp, trailing, state, frames });
      else {
        next.set(key, {
          ...hyp,
          tokens,
          logProb: logAddExp(old.logProb, lp),
          trailing: Math.min(old.trailing, trailing),
          state,
          frames: lp > old.logProb ? frames : old.frames
        });
      }
    }
    s.hyps = next;
  }
  /**
   * One frame for a model with durations. A hypothesis that has jumped past this frame waits;
   * the others choose a token (or nothing) together with how many frames to move on.
   */
  async durationStep(s, frame) {
    const now = s.framesTotal;
    const beam = this.decodingMethod === "greedy_search" ? 1 : this.maxActivePaths;
    const graph = beam > 1 ? s.contextGraph : null;
    let waiting = /* @__PURE__ */ new Map();
    let active = /* @__PURE__ */ new Map();
    for (const [key, h] of s.hyps)
      (h.nextFrame > now ? waiting : active).set(key, h);
    for (let turn = 0; turn < MAX_TOKENS_PER_FRAME && active.size > 0; turn++) {
      const last = turn === MAX_TOKENS_PER_FRAME - 1;
      const hyps = [...active.values()];
      const dec = [];
      for (const h of hyps)
        dec.push(await this.decoderOut(h));
      const { logits, durations } = await this.join(frame, dec);
      const vocab = logits.length / hyps.length;
      const steps = durations.length / hyps.length;
      const choices = [];
      hyps.forEach((hyp, h) => {
        const row = h * vocab;
        const dur = h * steps;
        if (this.blankPenalty)
          logits[row + BLANK] = logits[row + BLANK] - this.blankPenalty;
        logSoftmax(logits, row, vocab);
        logSoftmax(durations, dur, steps);
        for (const at of largest(logits, row, vocab, Math.min(beam, vocab))) {
          const y = at - row;
          const first = y === BLANK ? 1 : 0;
          const d = largest(durations, dur + first, steps - first, 1)[0] - dur;
          choices.push({ score: hyp.logProb + logits[at] + durations[dur + d], hyp, y, d });
        }
      });
      choices.sort((a, b) => b.score - a.score);
      const again = /* @__PURE__ */ new Map();
      for (const { score, hyp, y, d } of choices.slice(0, beam)) {
        const h = { ...hyp, logProb: score, nextFrame: now + d };
        if (y === BLANK)
          h.trailing += d;
        else {
          h.tokens = [...hyp.tokens, y];
          h.trailing = Math.max(0, d - 1);
          h.frames = [...hyp.frames, now];
          if (graph !== null) {
            const [bonus, to] = graph.step(hyp.state, y);
            h.logProb += bonus;
            h.state = to;
          }
          if (d === 0 && last)
            h.nextFrame = now + 1;
        }
        const into = h.nextFrame > now ? waiting : again;
        const key = h.tokens.join(",");
        const old = into.get(key);
        into.set(key, old === void 0 ? h : { ...h.logProb > old.logProb ? h : old, logProb: logAddExp(old.logProb, h.logProb) });
      }
      const ranked = [...waiting.entries(), ...again.entries()].sort((a, b) => b[1].logProb - a[1].logProb).slice(0, beam);
      waiting = new Map(ranked.filter(([, h]) => h.nextFrame > now));
      active = new Map(ranked.filter(([, h]) => h.nextFrame <= now));
    }
    s.hyps = waiting;
  }
  getResult(s) {
    const toks = s.best().tokens.slice(this.contextSize);
    return strip(toks.map((t) => this.tokens[t] ?? "").join("").replace(/▁/g, " "));
  }
  /**
   * The tokens of the current segment with the time each was written, in seconds from the
   * start of the stream. Joined, the tokens give getResult() ("▁" is a space).
   */
  getTokens(s) {
    const best = s.best();
    return best.tokens.slice(this.contextSize).map((t, i) => [this.tokens[t] ?? "", best.frames[i] * FRAME_SECONDS]);
  }
  /** A pause long enough to end the segment, or a segment that has run too long. */
  isEndpoint(s) {
    if (!this.endpointing)
      return false;
    const best = s.best();
    const silence = best.trailing * FRAME_SECONDS;
    const hasText = best.tokens.length > this.contextSize;
    return silence >= this.rule1 || hasText && silence >= this.rule2 || s.framesDecoded * FRAME_SECONDS >= this.rule3;
  }
  reset(s) {
    s.resetDecoding();
  }
};
export {
  Recognizer
};
