import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ClipboardList, Eye, FileText, MessageSquare, Paperclip, Pin } from "lucide-react";
import { setPostOptions } from "../../api/hub";
import { createPost, deletePost, fetchClasses, fetchPosts, gradeSubmission, updatePost } from "../../api/teacher";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyState, Spinner } from "../../components/Feedback";
import { PostComments } from "../../components/hub/PostComments";
import { usePostFocus } from "../../hooks/usePostFocus";
import type { ClassSummary, Post, PostType } from "../../api/types";
import { formatDate } from "../../lib/period";

const TYPE_LABELS: Record<PostType, string> = { TEXT: "Publication", FILE: "Fichier", EXAM: "Examen" };
const TYPE_FILTERS: { value: PostType | "ALL"; label: string }[] = [
  { value: "ALL", label: "Tout" },
  { value: "TEXT", label: "Publications" },
  { value: "FILE", label: "Fichiers" },
  { value: "EXAM", label: "Examens" },
];

function toDateInputValue(iso: string | null): string {
  return iso ? iso.slice(0, 10) : "";
}

export function FeedPage() {
  const queryClient = useQueryClient();
  const classesQuery = useQuery({ queryKey: ["teacher", "classes"], queryFn: fetchClasses });
  const [params, setParams] = useSearchParams();
  const linkedClassId = params.get("class");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [alsoPostTo, setAlsoPostTo] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const [isExam, setIsExam] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const [maxGrade, setMaxGrade] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<PostType | "ALL">("ALL");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);

  // A notification link names its class; otherwise show the last one picked, or the first.
  const classId =
    [linkedClassId, selectedClassId].find((id) => classesQuery.data?.some((c) => c.id === id)) ??
    classesQuery.data?.[0]?.id ??
    "";

  const postsQuery = useQuery({
    queryKey: ["teacher", "posts", classId],
    queryFn: () => fetchPosts(classId),
    enabled: !!classId,
    refetchInterval: 30_000,
  });
  const focusedPostId = usePostFocus(postsQuery.isSuccess);

  const invalidatePosts = () => queryClient.invalidateQueries({ queryKey: ["teacher", "posts"] });

  const createMutation = useMutation({
    mutationFn: () =>
      createPost({
        classIds: [classId, ...alsoPostTo],
        type: isExam ? "EXAM" : file ? "FILE" : "TEXT",
        content: content || undefined,
        dueDate: isExam && dueDate ? dueDate : undefined,
        maxGrade: isExam && maxGrade ? Number(maxGrade) : undefined,
        file,
      }),
    onSuccess: () => {
      const count = alsoPostTo.length + 1;
      toast.success(count > 1 ? `Publié dans ${count} classes.` : isExam ? "Examen publié." : "Publié dans la classe.");
      setAlsoPostTo([]);
      setContent("");
      setFile(null);
      setIsExam(false);
      setDueDate("");
      setMaxGrade("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      invalidatePosts();
    },
  });

  const updateMutation = useMutation({
    mutationFn: (input: {
      id: string;
      content?: string;
      dueDate?: string | null;
      maxGrade?: number | null;
      file?: File | null;
    }) =>
      updatePost(input.id, {
        content: input.content,
        dueDate: input.dueDate,
        maxGrade: input.maxGrade,
        file: input.file,
      }),
    onSuccess: () => {
      setEditingId(null);
      invalidatePosts();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deletePost(id),
    onSuccess: () => {
      toast.success("Publication supprimée.");
      setDeleteTarget(null);
      invalidatePosts();
    },
  });

  const pinMutation = useMutation({
    mutationFn: (post: Post) => setPostOptions(post.id, { pinned: !post.pinnedAt }),
    onSuccess: invalidatePosts,
  });

  if (classesQuery.isLoading) return <Spinner />;

  const classes = classesQuery.data ?? [];
  const activeClass = classes.find((c) => c.id === classId);

  if (classes.length === 0) {
    return (
      <EmptyState title="Créez d'abord une classe" description="Les publications et examens se trouvent dans le canal d'une classe." />
    );
  }

  const posts = postsQuery.data ?? [];
  const filteredPosts = posts.filter((post) => {
    if (typeFilter !== "ALL" && post.type !== typeFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const haystack = `${post.content ?? ""} ${post.fileName ?? ""}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  return (
    <div>
      <div className="flex items-center gap-2">
        <label htmlFor="feed-class" className="text-sm font-medium text-ink-700">
          Classe
        </label>
        <select
          id="feed-class"
          value={classId}
          onChange={(e) => {
            setSelectedClassId(e.target.value);
            setAlsoPostTo([]);
            setParams({});
            setEditingId(null);
            setExpandedId(null);
          }}
          className="focus-ring rounded-sm border border-border-strong bg-surface px-3 py-2 text-sm text-ink-900"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <Card className="mt-5 p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
        >
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={`Publiez quelque chose dans ${classes.find((c) => c.id === classId)?.name ?? "cette classe"}…`}
            rows={3}
            className="w-full resize-none rounded-sm border border-border px-3 py-2 text-sm focus-ring"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="rounded-sm text-xs text-ink-500 focus-ring"
            />
            <label className="flex items-center gap-1.5 text-xs font-medium text-ink-700">
              <input
                type="checkbox"
                checked={isExam}
                onChange={(e) => setIsExam(e.target.checked)}
                className="rounded-sm focus-ring"
              />
              Ceci est un examen
            </label>
            {isExam && (
              <>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="rounded-sm border border-border-strong px-2 py-1 text-xs focus-ring"
                />
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={maxGrade}
                  onChange={(e) => setMaxGrade(e.target.value)}
                  placeholder="Note maximale"
                  className="w-24 rounded-sm border border-border-strong px-2 py-1 text-xs focus-ring"
                />
              </>
            )}
            {classes.length > 1 && (
              <fieldset className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3">
                <legend className="sr-only">Publier aussi dans d'autres classes</legend>
                <span className="text-xs text-ink-500" aria-hidden="true">
                  Publier aussi dans :
                </span>
                {classes
                  .filter((c) => c.id !== classId)
                  .map((c) => (
                    <label key={c.id} className="flex items-center gap-1.5 text-xs font-medium text-ink-700">
                      <input
                        type="checkbox"
                        checked={alsoPostTo.includes(c.id)}
                        onChange={(e) =>
                          setAlsoPostTo(e.target.checked ? [...alsoPostTo, c.id] : alsoPostTo.filter((id) => id !== c.id))
                        }
                        className="rounded-sm focus-ring"
                      />
                      {c.name}
                    </label>
                  ))}
              </fieldset>
            )}
            <div className="ml-auto">
              <Button type="submit" size="sm" disabled={createMutation.isPending || (!content && !file)}>
                {createMutation.isPending ? "Publication…" : "Publier"}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher des publications…"
          className="min-w-[10rem] flex-1 rounded-sm border border-border-strong px-3 py-1.5 text-sm focus-ring"
        />
        <div className="flex items-center gap-1 rounded-sm border border-border p-0.5">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setTypeFilter(f.value)}
              className={clsx(
                "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors focus-ring",
                typeFilter === f.value ? "bg-accent-600 text-white" : "text-ink-500 hover:bg-canvas"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {postsQuery.isLoading ? (
          <Spinner />
        ) : !filteredPosts.length ? (
          <EmptyState title={posts.length ? "Aucune publication ne correspond à vos filtres" : "Aucune publication pour le moment"} />
        ) : (
          filteredPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              isEditing={editingId === post.id}
              onEdit={() => setEditingId(post.id)}
              onCancelEdit={() => setEditingId(null)}
              onSave={(input) => updateMutation.mutate({ id: post.id, ...input })}
              saving={updateMutation.isPending && updateMutation.variables?.id === post.id}
              onDelete={() => setDeleteTarget(post)}
              deleting={deleteMutation.isPending && deleteMutation.variables === post.id}
              expanded={expandedId === post.id}
              onToggleExpand={() => setExpandedId(expandedId === post.id ? null : post.id)}
              rosterPupils={activeClass?.pupils ?? []}
              onTogglePin={() => pinMutation.mutate(post)}
              pinning={pinMutation.isPending && pinMutation.variables?.id === post.id}
              focused={focusedPostId === post.id}
            />
          ))
        )}
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Supprimer cette publication ?"
        description={
          deleteTarget?.type === "EXAM"
            ? "Cet examen ainsi que toutes les soumissions et notes des élèves qui y sont associées seront définitivement supprimés."
            : "Cette action est irréversible."
        }
        confirmLabel="Supprimer"
        isPending={deleteMutation.isPending}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function PostCard({
  post,
  isEditing,
  onEdit,
  onCancelEdit,
  onSave,
  saving,
  onDelete,
  deleting,
  expanded,
  onToggleExpand,
  rosterPupils,
  onTogglePin,
  pinning,
  focused,
}: {
  post: Post;
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (input: { content?: string; dueDate?: string | null; maxGrade?: number | null; file?: File | null }) => void;
  saving: boolean;
  onDelete: () => void;
  deleting: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  rosterPupils: ClassSummary["pupils"];
  onTogglePin: () => void;
  pinning: boolean;
  /** Opened from a notification: scroll here and show the comments. */
  focused: boolean;
}) {
  return (
    <Card id={`post-${post.id}`} className="scroll-mt-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          {post.pinnedAt && (
            <span className="flex items-center gap-1 rounded-sm bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-600">
              <Pin className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
              Épinglé
            </span>
          )}
          <span className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-ink-400">
            {post.type === "FILE" && <FileText className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />}
            {post.type === "EXAM" && <ClipboardList className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />}
            {TYPE_LABELS[post.type]}
          </span>
          {post.editedAt && (
            <span className="text-xs italic text-ink-400" title={`Modifié le ${new Date(post.editedAt).toLocaleString("fr-FR")}`}>
              · modifié
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-ink-400">{new Date(post.createdAt).toLocaleString("fr-FR")}</span>
          {!isEditing && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onTogglePin}
                disabled={pinning}
                className="rounded-sm text-xs font-medium text-accent-600 hover:text-accent-700 focus-ring disabled:opacity-50"
              >
                {post.pinnedAt ? "Désépingler" : "Épingler"}
              </button>
              <button
                type="button"
                onClick={onEdit}
                className="rounded-sm text-xs font-medium text-accent-600 hover:text-accent-700 focus-ring"
              >
                Modifier
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={deleting}
                className="rounded-sm text-xs font-medium text-danger-600 hover:text-danger-700 focus-ring disabled:opacity-50"
              >
                {deleting ? "Suppression…" : "Supprimer"}
              </button>
            </div>
          )}
        </div>
      </div>

      {isEditing ? (
        <div className="mt-2">
          <PostEditForm post={post} saving={saving} onCancel={onCancelEdit} onSave={onSave} />
        </div>
      ) : (
        <>
          {post.content && <p className="mt-2 whitespace-pre-wrap text-sm text-ink-900">{post.content}</p>}
          {post.fileUrl && (
            <a
              href={post.fileUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-accent-600 hover:text-accent-700 focus-ring"
            >
              <Paperclip className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              {post.fileName}
            </a>
          )}
          {post.type === "EXAM" && (
            <ExamSubmissions post={post} expanded={expanded} onToggleExpand={onToggleExpand} rosterPupils={rosterPupils} />
          )}
          <PostActivity key={focused ? "focused" : "idle"} post={post} rosterPupils={rosterPupils} commentsOpen={focused} />
        </>
      )}
    </Card>
  );
}

/** Who has read the post, and its comment thread. One of the two is open at a time. */
function PostActivity({
  post,
  rosterPupils,
  commentsOpen,
}: {
  post: Post;
  rosterPupils: ClassSummary["pupils"];
  commentsOpen: boolean;
}) {
  const [open, setOpen] = useState<"comments" | "reads" | null>(commentsOpen ? "comments" : null);
  const readerIds = new Set(post.reads?.map((r) => r.pupilId));
  const roster = rosterPupils.filter((p) => p.user.status === "ACTIVE");
  const notRead = roster.filter((p) => !readerIds.has(p.userId));
  const toggle = (panel: "comments" | "reads") => setOpen(open === panel ? null : panel);
  const buttonClass =
    "focus-ring flex min-h-9 items-center gap-1.5 rounded-sm text-xs font-medium text-ink-500 hover:text-ink-900";

  return (
    <>
      <div className="mt-3 flex items-center gap-5">
        <button type="button" onClick={() => toggle("comments")} aria-expanded={open === "comments"} className={buttonClass}>
          <MessageSquare className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          Commentaires ({post.commentCount ?? 0})
        </button>
        {roster.length > 0 && (
          <button type="button" onClick={() => toggle("reads")} aria-expanded={open === "reads"} className={buttonClass}>
            <Eye className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Vu par {roster.length - notRead.length}/{roster.length}
          </button>
        )}
      </div>
      {open === "comments" && <PostComments role="teacher" postId={post.id} closed={post.commentsClosed} />}
      {open === "reads" && (
        <p className="mt-3 border-t border-border pt-3 text-sm text-ink-700">
          {notRead.length === 0
            ? "Toute la classe a vu cette publication."
            : `Pas encore vu par : ${notRead.map((p) => p.user.name).join(", ")}`}
        </p>
      )}
    </>
  );
}

function PostEditForm({
  post,
  saving,
  onCancel,
  onSave,
}: {
  post: Post;
  saving: boolean;
  onCancel: () => void;
  onSave: (input: { content?: string; dueDate?: string | null; maxGrade?: number | null; file?: File | null }) => void;
}) {
  const [content, setContent] = useState(post.content ?? "");
  const [dueDate, setDueDate] = useState(toDateInputValue(post.dueDate));
  const [maxGrade, setMaxGrade] = useState(post.maxGrade != null ? String(post.maxGrade) : "");
  const [file, setFile] = useState<File | null>(null);

  return (
    <div>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={3}
        className="w-full resize-none rounded-sm border border-border px-3 py-2 text-sm focus-ring"
        autoFocus
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {post.type === "EXAM" && (
          <>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-sm border border-border-strong px-2 py-1 text-xs focus-ring"
            />
            <input
              type="number"
              min={1}
              step="any"
              value={maxGrade}
              onChange={(e) => setMaxGrade(e.target.value)}
              placeholder="Note maximale"
              className="w-24 rounded-sm border border-border-strong px-2 py-1 text-xs focus-ring"
            />
          </>
        )}
        {post.type !== "TEXT" && (
          <label className="flex items-center gap-1 text-xs text-ink-500">
            Remplacer le fichier
            <input
              type="file"
              accept="application/pdf,image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="rounded-sm text-xs text-ink-500 focus-ring"
            />
          </label>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
            Annuler
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={() =>
              onSave({
                content,
                dueDate: post.type === "EXAM" ? dueDate || null : undefined,
                maxGrade: post.type === "EXAM" ? (maxGrade ? Number(maxGrade) : null) : undefined,
                file,
              })
            }
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ExamSubmissions({
  post,
  expanded,
  onToggleExpand,
  rosterPupils,
}: {
  post: Post;
  expanded: boolean;
  onToggleExpand: () => void;
  rosterPupils: ClassSummary["pupils"];
}) {
  const queryClient = useQueryClient();
  const submissions = post.submissions ?? [];
  const submittedIds = new Set(submissions.map((s) => s.pupilId));
  const activeRoster = rosterPupils.filter((p) => p.user.status === "ACTIVE");
  const missing = activeRoster.filter((p) => !submittedIds.has(p.userId));
  const gradedCount = submissions.filter((s) => s.grade !== null).length;

  const gradeMutation = useMutation({
    mutationFn: (input: { submissionId: string; grade: number | null; feedback?: string | null }) =>
      gradeSubmission(input.submissionId, { grade: input.grade, feedback: input.feedback }),
    onSuccess: () => {
      toast.success("Note enregistrée.");
      queryClient.invalidateQueries({ queryKey: ["teacher", "posts", post.classId] });
    },
  });

  return (
    <div className="mt-3 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-ink-500">
          {post.dueDate && <span>Échéance : {formatDate(post.dueDate)} · </span>}
          {submissions.length} sur {activeRoster.length} soumises
          {submissions.length > 0 && <span> · {gradedCount} sur {submissions.length} notées</span>}
          {post.maxGrade != null && <span> · sur {post.maxGrade}</span>}
        </div>
        <button
          type="button"
          onClick={onToggleExpand}
          className="rounded-sm text-xs font-medium text-accent-600 hover:text-accent-700 focus-ring"
        >
          {expanded ? "Masquer la liste" : "Voir et noter"}
        </button>
      </div>

      {expanded && (
        <div className="mt-3 space-y-4">
          <div>
            <p className="text-xs font-medium text-ink-500">Soumissions ({submissions.length})</p>
            {submissions.length === 0 ? (
              <p className="mt-1 text-xs text-ink-400">Aucune soumission pour le moment.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {submissions.map((s) => (
                  <SubmissionGradeRow
                    key={s.id}
                    submission={s}
                    maxGrade={post.maxGrade}
                    onSave={(grade, feedback) => gradeMutation.mutate({ submissionId: s.id, grade, feedback })}
                    saving={gradeMutation.isPending && gradeMutation.variables?.submissionId === s.id}
                  />
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-ink-500">Manquants ({missing.length})</p>
            {missing.length === 0 ? (
              <p className="mt-1 text-xs text-ink-400">Tout le monde a soumis son travail.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {missing.map((p) => (
                  <li key={p.userId} className="text-xs text-ink-700">
                    {p.user.name}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SubmissionGradeRow({
  submission,
  maxGrade,
  onSave,
  saving,
}: {
  submission: NonNullable<Post["submissions"]>[number];
  maxGrade: number | null;
  onSave: (grade: number | null, feedback?: string | null) => void;
  saving: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [grade, setGrade] = useState(submission.grade != null ? String(submission.grade) : "");
  const [feedback, setFeedback] = useState(submission.feedback ?? "");
  const isGraded = submission.grade !== null;

  if (!editing) {
    return (
      <li className="rounded-sm bg-canvas px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <a
              href={submission.fileUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-sm font-medium text-accent-600 hover:text-accent-700 focus-ring"
            >
              {submission.pupil?.user.name ?? "Élève"}
            </a>
            <span className="text-ink-400"> · {formatDate(submission.submittedAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            {isGraded ? (
              <span className="rounded-full bg-success-50 px-2 py-0.5 font-semibold text-success-600">
                {submission.grade}{maxGrade != null ? `/${maxGrade}` : ""}
              </span>
            ) : (
              <span className="rounded-full bg-accent-100 px-2 py-0.5 font-semibold text-accent-600">Non noté</span>
            )}
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-sm font-medium text-accent-600 hover:text-accent-700 focus-ring"
            >
              {isGraded ? "Modifier la note" : "Noter"}
            </button>
          </div>
        </div>
        {submission.feedback && <p className="mt-1 whitespace-pre-wrap text-ink-700">"{submission.feedback}"</p>}
      </li>
    );
  }

  return (
    <li className="rounded-sm bg-accent-50 px-3 py-2 text-xs" style={{ boxShadow: "inset 3px 0 0 #2563EB" }}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-ink-900">{submission.pupil?.user.name ?? "Élève"}</span>
        <a
          href={submission.fileUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-sm text-accent-600 hover:text-accent-700 focus-ring"
        >
          Voir le fichier
        </a>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input
          type="number"
          min={0}
          max={maxGrade ?? undefined}
          step="any"
          value={grade}
          onChange={(e) => setGrade(e.target.value)}
          placeholder="Note"
          className="w-20 rounded-sm border border-border-strong px-2 py-1 focus-ring"
          autoFocus
        />
        {maxGrade != null && <span className="text-ink-400">/ {maxGrade}</span>}
      </div>
      <textarea
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
        placeholder="Commentaire (facultatif)"
        rows={2}
        className="mt-2 w-full resize-none rounded-sm border border-border-strong px-2 py-1 text-xs focus-ring"
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={saving}>
          Annuler
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={saving || grade === ""}
          onClick={() => {
            onSave(grade === "" ? null : Number(grade), feedback || null);
            setEditing(false);
          }}
        >
          {saving ? "Enregistrement…" : "Enregistrer la note"}
        </Button>
      </div>
    </li>
  );
}
