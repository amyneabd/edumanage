export const MAX_VOICE_SECONDS = 120;

// Chrome/Firefox record WebM, Safari records MP4.
const CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

const EXTENSIONS: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg" };

export function isVoiceSupported(): boolean {
  return typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

export function pickVoiceMimeType(isSupported: (type: string) => boolean): string | undefined {
  return CANDIDATES.find(isSupported);
}

/** Wraps recorded chunks in a File whose type has no codec suffix, which the server's type check expects. */
export function toVoiceFile(chunks: Blob[], recordedType: string): File {
  const type = recordedType.split(";")[0] || "audio/webm";
  return new File(chunks, `message-vocal.${EXTENSIONS[type] ?? "webm"}`, { type });
}

export function formatSeconds(total: number): string {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
