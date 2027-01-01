"use client";

import * as React from "react";
import { ArrowUp, Mic, Music, X } from "lucide-react";

import { SongPicker } from "@/components/social/song-picker";
import { VoiceRecorder } from "@/components/voice/voice-recorder";
import type { Song } from "@/lib/social/types";

const ROUND = "grid size-11 shrink-0 place-items-center rounded-full";

export function Composer({ reply, onCancelReply, onText, onSong, onVoice, onTyping }: {
  reply: { name: string; text: string } | null; onCancelReply: () => void;
  onText: (body: string) => void; onSong: (song: Song) => void; onVoice: (blob: Blob, mimeType: string, durationMs: number) => Promise<void>; onTyping: () => void;
}) {
  const [text, setText] = React.useState("");
  const [picking, setPicking] = React.useState(false);
  const [recording, setRecording] = React.useState(false);
  const box = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => { if (reply) box.current?.focus(); }, [reply]);
  React.useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text]);

  function send() {
    if (!text.trim()) return;
    onText(text.trim());
    setText("");
  }

  if (recording) return <div className="border-t border-border"><VoiceRecorder onSend={onVoice} onClose={() => setRecording(false)} /></div>;
  return (
    <div className="border-t border-border p-2.5 sm:p-3">
      {reply && <div className="mb-2 flex items-center gap-2 rounded-2xl bg-foreground/6 py-2 pr-2 pl-4 text-sm"><p className="min-w-0 flex-1"><b className="block text-xs font-semibold">Replying to {reply.name}</b><span className="block truncate text-muted-foreground">{reply.text}</span></p><button type="button" aria-label="Cancel reply" onClick={onCancelReply} className="grid size-8 place-items-center rounded-full hover:bg-foreground/8"><X className="size-4" /></button></div>}
      <div className="flex items-end gap-2">
        <button type="button" onClick={() => setPicking(true)} aria-label="Send a song" className={`${ROUND} bg-foreground/8 hover:bg-foreground/15`}><Music className="size-5" /></button>
        <textarea
          ref={box}
          rows={1}
          value={text}
          maxLength={2000}
          onChange={(e) => { setText(e.target.value); if (e.target.value) onTyping(); }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
          placeholder="Message"
          aria-label="Message"
          className="min-h-11 min-w-0 flex-1 resize-none rounded-3xl bg-foreground/8 px-4 py-2.5 text-base leading-6 outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground sm:text-[15px]"
        />
        {text.trim() ? <button type="button" onClick={send} aria-label="Send" className={`${ROUND} bg-brand-strong text-white transition active:scale-90`}><ArrowUp className="size-5" strokeWidth={2.5} /></button> : <button type="button" onClick={() => setRecording(true)} aria-label="Record a voice note" className={`${ROUND} bg-foreground/8 hover:bg-foreground/15`}><Mic className="size-5" /></button>}
      </div>
      {picking && <SongPicker title="Send a song" onClose={() => setPicking(false)} onPick={(s) => { onSong(s); setPicking(false); }} />}
    </div>
  );
}
