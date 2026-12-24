"use client";
import { useEffect, useRef, useState } from "react";

const longest = 10 * 60;
// Telegram saves voice notes as .ogg or .oga, sometimes with no file type.
export const isRecording = (f: File) =>
  f.type.startsWith("audio/") ||
  /\.(?:ogg|oga|opus|mp3|m4a|aac|wav|flac|amr)$/i.test(f.name);

// The model listens to one channel at 16 kHz.
async function samples(file: File) {
  const audio = await new OfflineAudioContext(1, 1, 16000)
    .decodeAudioData(await file.arrayBuffer())
    .catch(() => {
      throw new Error("This browser can’t open the recording. Try Chrome.");
    });
  if (audio.duration > longest)
    throw new Error("Use a recording under 10 minutes.");
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++)
    audio
      .getChannelData(c)
      .forEach((v, i) => (mono[i] += v / audio.numberOfChannels));
  return mono;
}

// Write down a voice note on this device, for the owner to check.
export function Recording({
  file,
  onText,
}: {
  file: File;
  onText: (text: string) => void;
}) {
  const [url, link] = useState("");
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  const worker = useRef<Worker | null>(null);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    link(made);
    return () => {
      worker.current?.terminate();
      URL.revokeObjectURL(made);
    };
  }, [file]);
  function stop(result: string) {
    worker.current?.terminate();
    worker.current = null;
    lock(false);
    notify(result);
  }
  async function write() {
    const w = new Worker("/voice-v1/listen.mjs", { type: "module" });
    worker.current = w;
    lock(true);
    notify("Opening the recording…");
    w.onerror = () => stop("Couldn’t start. Refresh and try again.");
    w.onmessage = ({ data }) => {
      if (data.message) return notify(data.message);
      if (data.text) onText(data.text);
      stop(
        data.error ??
          (data.text
            ? "Written above. Play it and correct the words, above all the numbers: 30,000 can come out as 300."
            : "No words heard."),
      );
    };
    try {
      const pcm = await samples(file);
      if (worker.current === w) w.postMessage(pcm, [pcm.buffer]);
    } catch (error) {
      if (worker.current === w) stop((error as Error).message);
    }
  }
  return (
    <div className="voice">
      <b>{file.name}</b>
      {url && <audio controls src={url} aria-label={"Play " + file.name} />}
      <div className="line">
        <button type="button" onClick={busy ? () => stop("") : write}>
          {busy ? "Cancel" : "Write it down"}
        </button>
        <small role="status">
          {message ||
            "Khmer, on this device. The first time downloads about 27 MB."}
        </small>
      </div>
    </div>
  );
}
