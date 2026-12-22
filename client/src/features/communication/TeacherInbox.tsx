import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import clsx from "clsx";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { fetchConversations } from "../../api/hub";
import { Card } from "../../components/Card";
import { EmptyState, ErrorState, Spinner } from "../../components/Feedback";
import { ConversationThread } from "../../components/hub/ConversationThread";

/** Pupil list on the left, conversation on the right; one at a time on small screens. */
export function TeacherInbox() {
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("pupil");
  const [search, setSearch] = useState("");
  const { data, isError, refetch } = useQuery({
    queryKey: ["teacher", "conversations"],
    queryFn: fetchConversations,
    refetchInterval: 15_000,
  });

  if (isError && !data) return <ErrorState message="Impossible de charger les conversations." onRetry={() => void refetch()} />;
  if (!data) return <Spinner />;
  if (data.length === 0) {
    return (
      <EmptyState
        title="Aucun élève pour le moment"
        description="Dès qu'un élève est inscrit dans une de vos classes, vous pouvez lui écrire ici."
      />
    );
  }

  const query = search.trim().toLowerCase();
  const conversations = data.filter((c) => `${c.name} ${c.className ?? ""}`.toLowerCase().includes(query));
  const select = (pupilId: string | null) => setParams({ tab: "messages", ...(pupilId && { pupil: pupilId }) });

  return (
    <Card className="grid overflow-hidden lg:grid-cols-[18rem_1fr]">
      <div className={clsx("min-w-0 border-border lg:block lg:border-r", selectedId && "hidden")}>
        <div className="border-b border-border p-3">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher un élève"
            aria-label="Rechercher un élève ou une classe"
            className="focus-ring w-full rounded-sm border border-border-strong px-3 py-2 text-sm text-ink-900"
          />
        </div>
        <ul className="max-h-[calc(100svh-20rem)] min-h-80 overflow-y-auto">
          {conversations.length === 0 && <li className="p-4 text-sm text-ink-500">Aucun résultat.</li>}
          {conversations.map((c) => (
            <li key={c.pupilId}>
              <button
                type="button"
                onClick={() => select(c.pupilId)}
                aria-current={selectedId === c.pupilId ? "true" : undefined}
                className={clsx(
                  "focus-ring w-full border-b border-border px-4 py-3 text-left transition-colors",
                  selectedId === c.pupilId ? "bg-accent-50" : "hover:bg-canvas"
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-ink-900">{c.name}</span>
                  {c.unread > 0 ? (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-danger-600 px-1.5 text-xs font-semibold text-white">
                      {c.unread}
                      <span className="sr-only"> non lus</span>
                    </span>
                  ) : (
                    c.lastMessage && (
                      <span className="shrink-0 text-xs text-ink-500">
                        {formatDistanceToNow(new Date(c.lastMessage.createdAt), { locale: fr })}
                      </span>
                    )
                  )}
                </span>
                <span className={clsx("mt-0.5 block truncate text-xs", c.unread > 0 ? "font-medium text-ink-900" : "text-ink-500")}>
                  {c.lastMessage
                    ? `${c.lastMessage.fromTeacher ? "Vous : " : ""}${c.lastMessage.preview}`
                    : (c.className ?? "Sans classe")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className={clsx("min-w-0", !selectedId && "hidden lg:block")}>
        {selectedId ? (
          <ConversationThread key={selectedId} role="teacher" pupilId={selectedId} onBack={() => select(null)} />
        ) : (
          <p className="flex h-full items-center justify-center p-8 text-center text-sm text-ink-500">
            Choisissez un élève pour lire ou démarrer une conversation.
          </p>
        )}
      </div>
    </Card>
  );
}
