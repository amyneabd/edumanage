import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import { fetchConversation, markConversationRead, sendMessage, type HubRole } from "../../api/hub";
import type { Message } from "../../api/types";
import { formatDate } from "../../lib/period";
import { Button } from "../Button";
import { ErrorState, Spinner } from "../Feedback";
import { AttachmentView } from "./AttachmentView";
import { MessageComposer } from "./MessageComposer";

const PAGE_SIZE = 50;

function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

/** One private conversation. Give it a `key` per pupil so drafts and scroll never leak between pupils. */
export function ConversationThread({
  role,
  pupilId = null,
  onBack,
}: {
  role: HubRole;
  pupilId?: string | null;
  onBack?: () => void;
}) {
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastSeenId = useRef<string | null>(null);

  const { data, isError, refetch } = useQuery({
    queryKey: [role, "conversation", pupilId, limit],
    queryFn: () => fetchConversation(role, pupilId, limit),
    refetchInterval: 5_000,
    placeholderData: keepPreviousData,
  });

  const isMine = (message: Message) => message.fromTeacher === (role === "teacher");
  const messages = data?.messages ?? [];
  const last = messages.at(-1);
  const unreadId = messages.findLast((m) => !isMine(m) && !m.readAt)?.id;

  useEffect(() => {
    if (!unreadId) return;
    void markConversationRead(role, pupilId).then(() => {
      for (const key of ["unread", "conversations", "notifications"]) {
        void queryClient.invalidateQueries({ queryKey: [role, key] });
      }
    });
  }, [unreadId, role, pupilId, queryClient]);

  // Follow new messages, but stay put when older ones are loaded above.
  useLayoutEffect(() => {
    if (!last || last.id === lastSeenId.current) return;
    lastSeenId.current = last.id;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [last]);

  if (isError && !data) return <ErrorState message="Impossible de charger la conversation." onRetry={() => void refetch()} />;
  if (!data) return <Spinner />;

  const lastReadMine = messages.findLast((m) => isMine(m) && m.readAt);

  return (
    <div className="flex h-[calc(100svh-16rem)] min-h-96 flex-col">
      <div className="flex min-h-14 items-center gap-2 border-b border-border px-4 py-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="focus-ring -ml-2 flex h-11 w-11 items-center justify-center rounded-sm text-ink-500 hover:bg-canvas lg:hidden"
            aria-label="Retour aux conversations"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-ink-900">{data.with.name}</h2>
          <p className="truncate text-xs text-ink-500">
            {role === "pupil" ? "Votre enseignant" : (data.with.className ?? "Sans classe")}
          </p>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto px-4 py-4" tabIndex={0} aria-label="Messages">
        {data.hasMore && (
          <div className="text-center">
            <Button variant="ghost" size="sm" onClick={() => setLimit((current) => current + PAGE_SIZE)}>
              Voir les messages précédents
            </Button>
          </div>
        )}
        {messages.length === 0 && (
          <p className="py-10 text-center text-sm text-ink-500">
            Aucun message pour le moment. Écrivez ou enregistrez le premier.
          </p>
        )}
        {messages.map((message, index) => {
          const mine = isMine(message);
          const day = new Date(message.createdAt).toDateString();
          const newDay = index === 0 || new Date(messages[index - 1]!.createdAt).toDateString() !== day;
          return (
            <div key={message.id}>
              {newDay && (
                <p className="py-2 text-center text-xs text-ink-500">
                  {formatDate(message.createdAt, { weekday: "long", day: "numeric", month: "long" })}
                </p>
              )}
              <div className={clsx("flex flex-col", mine ? "items-end" : "items-start")}>
                <div
                  className={clsx(
                    "max-w-[85%] space-y-2 rounded-sm px-3 py-2 sm:max-w-[70%]",
                    mine ? "bg-accent-100" : "bg-canvas"
                  )}
                >
                  {message.content && (
                    <p className="whitespace-pre-wrap break-words text-sm text-ink-900">{message.content}</p>
                  )}
                  <AttachmentView {...message} />
                </div>
                <p className="mt-0.5 text-xs text-ink-500">
                  {timeOf(message.createdAt)}
                  {message.id === lastReadMine?.id && " · Vu"}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-border p-3">
        <MessageComposer
          label="Votre message…"
          onSend={async (message) => {
            await sendMessage(role, pupilId, message);
            void queryClient.invalidateQueries({ queryKey: [role, "conversations"] });
            await queryClient.invalidateQueries({ queryKey: [role, "conversation", pupilId] });
          }}
        />
      </div>
    </div>
  );
}
