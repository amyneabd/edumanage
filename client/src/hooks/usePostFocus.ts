import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";

/** Reads `?post=` from a notification link and scrolls to that post once the feed is ready. */
export function usePostFocus(ready: boolean): string | null {
  const [params] = useSearchParams();
  const postId = params.get("post");

  useEffect(() => {
    if (ready && postId) document.getElementById(`post-${postId}`)?.scrollIntoView({ block: "start" });
  }, [ready, postId]);

  return postId;
}
