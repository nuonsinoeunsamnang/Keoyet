import { z } from "zod";
type Settings = { AZURE_SPEECH_KEY?: string; AZURE_SPEECH_REGION?: string };
export function speechReady(settings: Settings) {
  return (
    !!settings.AZURE_SPEECH_KEY &&
    /^[a-z0-9]{2,40}$/.test(settings.AZURE_SPEECH_REGION ?? "")
  );
}
const input = z
  .object({
    lang: z.enum(["km", "en"]),
    text: z
      .string()
      .trim()
      .min(1)
      .max(2500)
      .refine((s) => !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s)),
  })
  .strict();

export async function synthesize(
  value: unknown,
  settings: Settings,
  send: typeof fetch = fetch,
) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const fail = (status: number) => new Response(null, { status, headers });
  const data = input.safeParse(value);
  if (!data.success) return fail(400);
  if (!speechReady(settings)) return fail(503);
  const { lang, text } = data.data;
  const voice = lang === "km" ? "km-KH-SreymomNeural" : "en-US-JennyNeural";
  const safe = text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const body =
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="' +
    voice.slice(0, 5) +
    '"><voice name="' +
    voice +
    '">' +
    safe +
    "</voice></speak>";
  try {
    const response = await send(
      "https://" +
        settings.AZURE_SPEECH_REGION +
        ".tts.speech.microsoft.com/cognitiveservices/v1",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
        headers: {
          "Content-Type": "application/ssml+xml",
          "Ocp-Apim-Subscription-Key": settings.AZURE_SPEECH_KEY!,
          "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
          "User-Agent": "Keoyet",
        },
        body,
      },
    );
    if (
      !response.ok ||
      !response.body ||
      !response.headers.get("content-type")?.startsWith("audio/")
    )
      return fail(502);
    return new Response(response.body, {
      headers: { ...headers, "Content-Type": "audio/mpeg" },
    });
  } catch {
    return fail(502);
  }
}
