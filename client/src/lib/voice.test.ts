import { describe, expect, it } from "vitest";
import { formatSeconds, pickVoiceMimeType, toVoiceFile } from "./voice";

describe("voice helpers", () => {
  it("picks the first format the browser supports", () => {
    expect(pickVoiceMimeType((t) => t === "audio/mp4")).toBe("audio/mp4");
    expect(pickVoiceMimeType(() => false)).toBeUndefined();
  });

  it("strips the codec suffix and names the file to match", () => {
    const webm = toVoiceFile([new Blob(["x"])], "audio/webm;codecs=opus");
    expect([webm.type, webm.name]).toEqual(["audio/webm", "message-vocal.webm"]);
    expect(toVoiceFile([new Blob(["x"])], "audio/mp4").name).toBe("message-vocal.m4a");
  });

  it("formats durations", () => {
    expect(formatSeconds(65)).toBe("1:05");
  });
});
