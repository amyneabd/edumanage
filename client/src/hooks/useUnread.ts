import { useQuery } from "@tanstack/react-query";
import { fetchUnread, type HubRole } from "../api/hub";

const NONE = { messages: 0, posts: 0 };

/** Unread private messages and class posts, for the sidebar and tab badges. */
export function useUnread(role: HubRole | null) {
  const { data } = useQuery({
    queryKey: [role, "unread"],
    queryFn: () => fetchUnread(role!),
    enabled: role !== null,
    refetchInterval: 15_000,
  });
  return data ?? NONE;
}
