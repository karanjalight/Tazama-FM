"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { startDmAction, startGroupAction } from "@/app/dashboard/chats/actions";
import { SOLID } from "@/components/social/pills";
import { Pane } from "@/components/social/pane";
import { PeoplePicker } from "@/components/social/people-picker";
import type { Person } from "@/lib/social/types";
import { cn } from "@/lib/utils";

export function NewChat({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [people, setPeople] = React.useState<Person[]>([]);
  const [name, setName] = React.useState("");
  const [busy, start] = React.useTransition();
  const group = people.length > 1;
  return (
    <Pane title="New chat" onClose={onClose}>
      <PeoplePicker picked={people} onChange={setPeople} />
      {group && <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Name this group" aria-label="Group name" className="mt-3 h-11 rounded-full bg-foreground/8 px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-foreground sm:text-sm" />}
      <button
        type="button"
        disabled={!people.length || busy}
        className={cn(SOLID, "mt-3 h-11")}
        onClick={() => start(async () => {
          const res = await (group ? startGroupAction(people.map((p) => p.id), name) : startDmAction(people[0].id)).catch(() => null);
          if (!res?.ok) return void toast.error("That chat couldn’t be started.");
          onClose();
          router.push(`/dashboard/chats/${res.conversationId}`);
        })}
      >
        {group ? `Start a group of ${people.length + 1}` : "Chat"}
      </button>
    </Pane>
  );
}
