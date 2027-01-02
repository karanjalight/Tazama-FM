"use client";

import * as React from "react";
import { toast } from "sonner";

import { quick } from "@/lib/quick";
import type { LikeInput, Mark } from "@/lib/likes/types";

/**
 * What the listener thinks of each song: liked, disliked or neither. One copy
 * for the whole app, so every heart and menu agrees and changes at once
 * (optimistic; rolls back on failure). Seeded from the server.
 */
interface LikesContextValue {
  /** Is this YouTube video id currently liked? */
  isLiked: (videoId: string) => boolean;
  isDisliked: (videoId: string) => boolean;
  /** Like a song, or take the like back. */
  toggle: (track: LikeInput) => void;
  /** Like or dislike a song (one replaces the other), or null for neither. */
  mark: (track: LikeInput, as: Mark | null) => void;
  /** Whether likes are available (a user is signed in). */
  enabled: boolean;
}

const LikesContext = React.createContext<LikesContextValue | null>(null);

export function useLikes(): LikesContextValue {
  const ctx = React.useContext(LikesContext);
  if (!ctx) throw new Error("useLikes must be used within <LikesProvider>.");
  return ctx;
}

type Marks = ReadonlyMap<string, Mark>;
const withMark = (marks: Marks, id: string, as: Mark | null): Marks => {
  const next = new Map(marks);
  if (as) next.set(id, as);
  else next.delete(id);
  return next;
};

export function LikesProvider({
  initialLikedIds,
  initialDislikedIds = [],
  enabled = true,
  children,
}: {
  initialLikedIds: string[];
  initialDislikedIds?: string[];
  enabled?: boolean;
  children: React.ReactNode;
}) {
  const [marks, setMarks] = React.useState<Marks>(
    () => new Map<string, Mark>([...initialDislikedIds.map((id) => [id, "dislike"] as const), ...initialLikedIds.map((id) => [id, "like"] as const)]),
  );
  /** The same, as of this moment: an undo runs long after the render that made it. */
  const now = React.useRef(marks);
  // One at a time, so a quick like-then-dislike can't arrive the wrong way round.
  const line = React.useRef<Promise<unknown>>(Promise.resolve());

  const set = React.useCallback((id: string, as: Mark | null) => setMarks((now.current = withMark(now.current, id, as))), []);

  const mark = React.useCallback(
    (track: LikeInput, as: Mark | null) => {
      const id = track.videoId;
      const before = now.current.get(id) ?? null;
      if (!id || before === as) return;
      set(id, as);
      line.current = line.current
        .then(() => quick("mark", track, as))
        .then((res) => {
          if (!res.ok) throw new Error("save failed");
        })
        .catch(() => {
          // Back to how it was, unless they've changed it again since.
          if ((now.current.get(id) ?? null) === as) set(id, before);
          toast.error("That didn’t save. Please try again.");
        });
    },
    [set],
  );

  const value = React.useMemo<LikesContextValue>(
    () => ({
      isLiked: (id) => marks.get(id) === "like",
      isDisliked: (id) => marks.get(id) === "dislike",
      toggle: (track) => mark(track, marks.get(track.videoId) === "like" ? null : "like"),
      mark,
      enabled,
    }),
    [marks, mark, enabled],
  );

  return <LikesContext.Provider value={value}>{children}</LikesContext.Provider>;
}
