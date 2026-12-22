import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MAX_VOICE_SECONDS, pickVoiceMimeType, toVoiceFile } from "../lib/voice";

/** Records from the microphone and hands back a File. Stops by itself at the maximum length. */
export function useVoiceRecorder(onRecorded: (file: File) => void) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const discardRef = useRef(false);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const onRecordedRef = useRef(onRecorded);

  useEffect(() => {
    onRecordedRef.current = onRecorded;
  }, [onRecorded]);

  const finish = useCallback((discard: boolean) => {
    discardRef.current = discard;
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }, []);

  // Leaving the page mid-recording must release the microphone.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      finish(true);
    };
  }, [finish]);

  useEffect(() => {
    if (!recording) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(Math.min(elapsed, MAX_VOICE_SECONDS));
      if (elapsed >= MAX_VOICE_SECONDS) finish(false);
    }, 250);
    return () => clearInterval(timer);
  }, [recording, finish]);

  const start = useCallback(async () => {
    if (startingRef.current || recorderRef.current) return;
    startingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((track) => track.stop());
      if (!mountedRef.current) {
        release();
        return;
      }
      const mimeType = pickVoiceMimeType((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        release();
        recorderRef.current = null;
        if (!mountedRef.current) return;
        setRecording(false);
        if (!discardRef.current && chunks.length > 0) onRecordedRef.current(toVoiceFile(chunks, recorder.mimeType));
      };
      discardRef.current = false;
      recorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setRecording(true);
    } catch {
      toast.error("Impossible d'accéder au microphone. Vérifiez les autorisations de votre navigateur.");
    } finally {
      startingRef.current = false;
    }
  }, []);

  return { recording, seconds, start, stop: () => finish(false), cancel: () => finish(true) };
}
