import { Paperclip } from "lucide-react";
import type { Attachment } from "../../api/types";
import { AudioPlayer } from "./AudioPlayer";

export function AttachmentView({ attachmentUrl, attachmentName, attachmentKind }: Attachment) {
  if (!attachmentUrl) return null;
  if (attachmentKind === "AUDIO") return <AudioPlayer src={attachmentUrl} />;

  return (
    <a
      href={attachmentUrl}
      target="_blank"
      rel="noreferrer"
      className="focus-ring inline-flex max-w-full items-center gap-1.5 rounded-sm text-sm font-medium text-accent-600 hover:text-accent-700"
    >
      {attachmentKind === "IMAGE" ? (
        <img src={attachmentUrl} alt={attachmentName ?? "Image jointe"} className="max-h-60 max-w-full rounded-sm" />
      ) : (
        <>
          <Paperclip className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span className="truncate">{attachmentName ?? "Fichier"}</span>
        </>
      )}
    </a>
  );
}
