import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, Paperclip, Send, Square, X } from "lucide-react";
import type { OutgoingMessage } from "../../api/hub";
import { useVoiceRecorder } from "../../hooks/useVoiceRecorder";
import { MAX_VOICE_SECONDS, formatSeconds, isVoiceSupported } from "../../lib/voice";
import { Button } from "../Button";
import { AudioPlayer } from "./AudioPlayer";

const iconButton =
  "focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-ink-500 transition-colors hover:bg-canvas hover:text-ink-900 disabled:opacity-50";

function AttachedFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  const isAudio = file.type.startsWith("audio/");
  const url = useMemo(() => (isAudio ? URL.createObjectURL(file) : null), [file, isAudio]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  return (
    <div className="mb-2 flex items-center gap-2 rounded-sm bg-canvas px-3 py-2">
      {url ? <AudioPlayer src={url} /> : <span className="min-w-0 truncate text-sm text-ink-900">{file.name}</span>}
      <button type="button" onClick={onRemove} className={`${iconButton} ml-auto`} aria-label="Retirer la pièce jointe">
        <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Text, file and voice input shared by private messages and post comments. */
export function MessageComposer({
  label,
  onSend,
}: {
  /** Placeholder and accessible name of the text field. */
  label: string;
  /** Rejecting keeps the draft so nothing typed or recorded is lost. */
  onSend: (message: OutgoingMessage) => Promise<unknown>;
}) {
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorder = useVoiceRecorder(setFile);

  const canSend = !sending && !recorder.recording && (content.trim() !== "" || file !== null);

  async function send() {
    if (!canSend) return;
    setSending(true);
    try {
      await onSend({ content, file });
      setContent("");
      setFile(null);
    } catch {
      // The API client has already shown the error.
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {file && <AttachedFile file={file} onRemove={() => setFile(null)} />}

      {recorder.recording ? (
        <div className="flex items-center gap-2 rounded-sm border border-danger-600 px-3 py-1">
          <span className="h-2 w-2 shrink-0 rounded-full bg-danger-600" aria-hidden="true" />
          <span className="text-sm text-ink-900" role="status">
            Enregistrement en cours
          </span>
          <span className="text-sm tabular-nums text-ink-500">
            {formatSeconds(recorder.seconds)} / {formatSeconds(MAX_VOICE_SECONDS)}
          </span>
          <button type="button" onClick={recorder.cancel} className={`${iconButton} ml-auto`} aria-label="Annuler l'enregistrement">
            <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button type="button" onClick={recorder.stop} className={iconButton} aria-label="Terminer l'enregistrement">
            <Square className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex items-end gap-1">
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            onKeyDown={(event) => {
              // Enter sends; Shift+Enter adds a line. Ignored while an accent or IME input is being composed.
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void send();
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder={label}
            aria-label={label}
            className="focus-ring field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none rounded-sm border border-border-strong bg-surface px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            aria-label="Choisir un fichier"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending}
            className={iconButton}
            aria-label="Joindre un PDF ou une image"
          >
            <Paperclip className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </button>
          {isVoiceSupported() && (
            <button
              type="button"
              onClick={() => void recorder.start()}
              disabled={sending}
              className={iconButton}
              aria-label="Enregistrer un message vocal"
            >
              <Mic className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
          <Button type="submit" disabled={!canSend} aria-label="Envoyer" className="w-11 shrink-0 !px-0">
            <Send className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </Button>
        </div>
      )}
    </form>
  );
}
