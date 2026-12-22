import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { addComment, deleteComment, fetchComments, setPostOptions, type HubRole } from "../../api/hub";
import type { PostComment } from "../../api/types";
import { useAuth } from "../../hooks/useAuth";
import { ConfirmDialog } from "../ConfirmDialog";
import { Spinner } from "../Feedback";
import { AttachmentView } from "./AttachmentView";
import { MessageComposer } from "./MessageComposer";

/** The open comment thread under a post. */
export function PostComments({ role, postId, closed }: { role: HubRole; postId: string; closed: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<PostComment | null>(null);

  const { data: comments, isLoading } = useQuery({
    queryKey: [role, "comments", postId],
    queryFn: () => fetchComments(role, postId),
    refetchInterval: 5_000,
  });

  const refresh = async () => {
    void queryClient.invalidateQueries({ queryKey: [role, "posts"] });
    await queryClient.invalidateQueries({ queryKey: [role, "comments", postId] });
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteComment(role, id),
    onSuccess: () => {
      setDeleteTarget(null);
      return refresh();
    },
  });
  const closeMutation = useMutation({
    mutationFn: () => setPostOptions(postId, { commentsClosed: !closed }),
    onSuccess: refresh,
  });

  return (
    <div className="mt-3 border-t border-border pt-3">
      {isLoading ? (
        <Spinner />
      ) : (
        <ul className="space-y-3">
          {comments?.map((comment) => {
            const canDelete = role === "teacher" || comment.author.id === user?.id;
            return (
              <li key={comment.id} className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-ink-500">
                    <span className="font-semibold text-ink-900">{comment.author.name}</span>
                    {comment.author.role === "TEACHER" && " · Enseignant"}
                    {" · "}
                    {new Date(comment.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                  {comment.content && (
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink-900">{comment.content}</p>
                  )}
                  <div className="mt-1">
                    <AttachmentView {...comment} />
                  </div>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(comment)}
                    className="focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-sm text-ink-400 hover:bg-canvas hover:text-danger-600"
                    aria-label={`Supprimer le commentaire de ${comment.author.name}`}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {comments?.length === 0 && !closed && (
        <p className="text-sm text-ink-500">Aucun commentaire. Posez une question ou répondez à voix haute.</p>
      )}

      {closed && <p className="mt-3 text-sm text-ink-500">Les commentaires sont fermés pour les élèves.</p>}
      {(!closed || role === "teacher") && (
        <div className="mt-3">
          <MessageComposer
            label="Commenter…"
            onSend={async (message) => {
              await addComment(role, postId, message);
              await refresh();
            }}
          />
        </div>
      )}
      {role === "teacher" && (
        <button
          type="button"
          onClick={() => closeMutation.mutate()}
          disabled={closeMutation.isPending}
          className="focus-ring mt-2 rounded-sm text-xs font-medium text-accent-600 hover:text-accent-700"
        >
          {closed ? "Rouvrir les commentaires" : "Fermer les commentaires"}
        </button>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer ce commentaire ?"
        description="Cette action est irréversible."
        confirmLabel="Supprimer"
        isPending={deleteMutation.isPending}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
