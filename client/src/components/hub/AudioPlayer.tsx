import { useRef } from "react";

/**
 * Native audio controls, plus a fix for recorded WebM files: browsers write
 * them without a duration, so the player shows no length until it has seeked
 * to the end once.
 */
export function AudioPlayer({ src }: { src: string }) {
  const probing = useRef(false);

  return (
    <audio
      controls
      preload="metadata"
      src={src}
      aria-label="Message vocal"
      className="h-10 w-64 max-w-full"
      onLoadedMetadata={(event) => {
        const audio = event.currentTarget;
        if (audio.duration === Infinity) {
          probing.current = true;
          audio.currentTime = 1e101;
        }
      }}
      onDurationChange={(event) => {
        const audio = event.currentTarget;
        if (probing.current && Number.isFinite(audio.duration)) {
          probing.current = false;
          audio.currentTime = 0;
        }
      }}
    />
  );
}
