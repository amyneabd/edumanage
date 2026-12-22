import type { ReactNode } from "react";
import clsx from "clsx";
import { useSearchParams } from "react-router-dom";
import type { HubRole } from "../../api/hub";
import { Card } from "../../components/Card";
import { ConversationThread } from "../../components/hub/ConversationThread";
import { useUnread } from "../../hooks/useUnread";
import { PupilFeedPage } from "../pupil/FeedPage";
import { FeedPage } from "../teacher/FeedPage";
import { TeacherInbox } from "./TeacherInbox";

/** Tabs live in the URL so notifications can link straight to a conversation or post. */
function CommunicationShell({ role, feed, messages }: { role: HubRole; feed: ReactNode; messages: ReactNode }) {
  const [params, setParams] = useSearchParams();
  const unread = useUnread(role);
  const tab = params.get("tab") === "messages" ? "messages" : "feed";
  const tabs = [
    { id: "feed", label: "Classe", count: unread.posts },
    { id: "messages", label: "Messages privés", count: unread.messages },
  ] as const;

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold text-ink-900">Communication</h1>
      <nav className="mb-5 mt-4 flex gap-1 border-b border-border" aria-label="Sections de communication">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setParams(t.id === "messages" ? { tab: "messages" } : {})}
            className={clsx(
              "focus-ring -mb-px flex min-h-11 items-center gap-2 rounded-t-sm border-b-2 px-3 text-sm font-medium transition-colors",
              tab === t.id ? "border-accent-600 text-accent-600" : "border-transparent text-ink-500 hover:text-ink-900"
            )}
          >
            {t.label}
            {t.count > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-600 px-1.5 text-xs font-semibold text-white">
                {t.count > 99 ? "99+" : t.count}
                <span className="sr-only"> non lus</span>
              </span>
            )}
          </button>
        ))}
      </nav>
      {tab === "messages" ? messages : feed}
    </div>
  );
}

export function TeacherCommunicationPage() {
  return <CommunicationShell role="teacher" feed={<FeedPage />} messages={<TeacherInbox />} />;
}

export function PupilCommunicationPage() {
  return (
    <CommunicationShell
      role="pupil"
      feed={<PupilFeedPage />}
      messages={
        <Card className="overflow-hidden">
          <ConversationThread role="pupil" />
        </Card>
      }
    />
  );
}
