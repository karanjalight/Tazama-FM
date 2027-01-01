import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";

export const metadata: Metadata = { title: "Chats" };

export default function ChatsIndexPage() {
  return (
    <div className="flex h-full flex-1 flex-col items-center justify-center p-8 text-center">
      <MessageCircle className="size-12 -scale-x-100 text-muted-foreground" strokeWidth={1.5} />
      <p className="mt-4 text-xl font-bold">Pick a chat</p>
      <p className="mt-1 max-w-72 text-sm text-muted-foreground">Trade songs, send voice notes, or open a room and listen together.</p>
    </div>
  );
}
