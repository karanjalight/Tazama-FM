import { Avatar } from "@/components/social/avatar";
import type { ConversationSummary } from "@/lib/chats/types";
import { cn } from "@/lib/utils";

/** One face, or two overlapping for a group. */
export function ChatAvatar({ chat, className }: { chat: Pick<ConversationSummary, "kind" | "people">; className?: string }) {
  const [a, b] = chat.people;
  if (!a) return <span className={cn("block shrink-0 rounded-full bg-muted", className)} />;
  if (chat.kind === "dm" || !b) return <Avatar person={a} className={className} />;
  return (
    <span className={cn("relative block shrink-0", className)}>
      <Avatar person={a} dot={false} className="absolute top-0 right-0 size-[68%]" />
      <Avatar person={b} dot={false} className="absolute bottom-0 left-0 size-[72%] rounded-full ring-2 ring-background" />
    </span>
  );
}
