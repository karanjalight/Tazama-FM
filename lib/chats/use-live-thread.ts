"use client";

import * as React from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/client";
import { mergeMessages } from "./merge";
import type { ChatPerson, ThreadPage } from "./types";

const POLL = 15_000;
const TYPING_FOR = 4_000;

/**
 * A chat that stays up to date. People in it nudge each other over a broadcast
 * channel and everyone then reads from the server, which checks who's asking:
 * the channel itself never carries a message. A slow poll covers missed nudges.
 */
export function useLiveThread(id: string, viewerId: string, first: ThreadPage) {
  const [messages, setMessages] = React.useState(first.messages);
  const [read, setRead] = React.useState<ChatPerson[]>(first.read);
  const [more, setMore] = React.useState(first.more);
  const [typing, setTyping] = React.useState<Record<string, number>>({});
  const channel = React.useRef<RealtimeChannel | null>(null);

  const refresh = React.useCallback(async () => {
    const res = await fetch(`/api/chats/${id}`).catch(() => null);
    if (!res?.ok) return;
    const page = (await res.json()) as ThreadPage;
    setMessages((m) => mergeMessages(m, page.messages));
    setRead(page.read);
  }, [id]);

  const older = React.useCallback(async () => {
    const from = messages.find((m) => !m.status);
    if (!from) return;
    const res = await fetch(`/api/chats/${id}?before=${encodeURIComponent(from.createdAt)}`).catch(() => null);
    if (!res?.ok) return;
    const page = (await res.json()) as ThreadPage;
    setMessages((m) => mergeMessages(m, page.messages));
    setMore(page.more);
  }, [id, messages]);

  React.useEffect(() => {
    const supabase = createClient();
    const live = supabase.channel(`conversation:${id}`, { config: { broadcast: { self: false } } });
    channel.current = live;
    live
      .on("broadcast", { event: "poke" }, ({ payload }) => {
        setTyping((t) => ({ ...t, [String(payload?.by)]: 0 }));
        void refresh();
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => setTyping((t) => ({ ...t, [String(payload?.by)]: Date.now() + TYPING_FOR })))
      .subscribe();
    const look = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = setInterval(look, POLL);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      channel.current = null;
      void supabase.removeChannel(live);
    };
  }, [id, refresh]);

  // Someone who stops typing without sending should stop showing as typing.
  React.useEffect(() => {
    const until = Math.max(0, ...Object.values(typing));
    if (!until) return;
    const t = setTimeout(() => setTyping((all) => Object.fromEntries(Object.entries(all).filter(([, at]) => at > Date.now()))), Math.max(0, until - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [typing]);

  const say = React.useCallback((event: "poke" | "typing") => void channel.current?.send({ type: "broadcast", event, payload: { by: viewerId } }), [viewerId]);
  const lastTyped = React.useRef(0);
  const typed = React.useCallback(() => {
    if (Date.now() - lastTyped.current < 2_500) return;
    lastTyped.current = Date.now();
    say("typing");
  }, [say]);

  return { messages, setMessages, read, more, older, refresh, typing: Object.keys(typing).filter((k) => typing[k] > 0), poke: React.useCallback(() => say("poke"), [say]), typed };
}
