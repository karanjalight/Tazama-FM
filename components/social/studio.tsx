"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dices, Loader2, Lock, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import { saveProfileAction } from "@/app/dashboard/people/actions";
import { LOOK_PARTS, UNLOCKS, unlocked, type Character, type Look, type LookPart } from "@/lib/social/character";
import type { Person, Song } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { SOFT, SOLID } from "./pills";
import { CharacterArt, TONES } from "./character-art";
import { SongLine, SongPicker } from "./song-picker";

const PARTS: [LookPart, string][] = [["shape", "Shape"], ["color", "Colour"], ["eyes", "Eyes"], ["mouth", "Mouth"], ["hat", "Headwear"], ["extra", "Extras"]];
const FIELD = "w-full rounded-xl bg-foreground/8 px-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-foreground sm:text-sm";

/** Dress your character and set up how people see you. */
export function Studio({ me, natural, custom }: { me: Person; natural: Character; custom: boolean }) {
  const router = useRouter();
  const [look, setLook] = React.useState<Look>(me.character.look);
  const [own, setOwn] = React.useState(custom);
  const [part, setPart] = React.useState<LookPart>("shape");
  const [name, setName] = React.useState(me.name);
  const [handle, setHandle] = React.useState(me.handle);
  const [bio, setBio] = React.useState(me.bio);
  const [anthem, setAnthem] = React.useState<Song | null>(me.anthem);
  const [picking, setPicking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, start] = React.useTransition();
  const tone = TONES[look.color];
  const can = (p: LookPart, v: string) => me.character.look[p] === v || natural.look[p] === v || unlocked(p, v, me.level);

  const wear = (next: Partial<Look>) => { setLook({ ...look, ...next }); setOwn(true); };
  function shuffle() {
    wear(Object.fromEntries(PARTS.map(([p]) => { const open = (LOOK_PARTS[p] as readonly string[]).filter((v) => can(p, v)); return [p, open[Math.floor(Math.random() * open.length)]]; })) as Partial<Look>);
  }
  const save = () => start(async () => {
    setError(null);
    const res = await saveProfileAction({ name, handle, bio, look: own ? look : null, anthem }).catch(() => null);
    if (!res?.ok) return setError(res?.error ?? "That didn’t save. Please try again.");
    toast.success("Looking good. Saved.");
    router.push(`/dashboard/people/${handle.trim().toLowerCase().replace(/^@/, "")}`);
  });

  return (
    <div className="@container mx-auto max-w-5xl pb-8">
      <h1 className="text-3xl font-extrabold tracking-tight">Your character</h1>
      <p className="mt-1 text-muted-foreground">Your music picked the look. You get the last word.</p>
      <div className="mt-6 grid gap-6 @3xl:grid-cols-[22rem_1fr]">
        <div className="@3xl:sticky @3xl:top-20 @3xl:self-start">
          <div className="overflow-hidden rounded-3xl text-center" style={{ background: tone.back, color: tone.deep }}>
            <CharacterArt look={look} dancing label="Your character" className="mx-auto w-56 @3xl:w-full" />
            <p className="px-4 pb-5 text-xl leading-tight font-extrabold">{me.character.title}<span className="mt-0.5 block text-sm font-semibold">Level {me.level}</span></p>
          </div>
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" onClick={shuffle} className={SOFT}><Dices className="size-4" />Surprise me</button>
            <button type="button" disabled={!own} onClick={() => { setLook(natural.look); setOwn(false); }} className={SOFT}><Undo2 className="size-4" />My music’s look</button>
          </div>
        </div>

        <div className="min-w-0 space-y-8">
          <section aria-label="Look">
            <div role="tablist" aria-label="Part" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">{PARTS.map(([p, label]) => <button key={p} type="button" role="tab" aria-selected={part === p} onClick={() => setPart(p)} className={cn(part === p ? SOLID : SOFT)}>{label}</button>)}</div>
            <div className="mt-4 grid grid-cols-4 gap-2 @lg:grid-cols-5">
              {(LOOK_PARTS[part] as readonly string[]).map((v) => {
                const open = can(part, v);
                const on = look[part] === v;
                return (
                  <button key={v} type="button" disabled={!open} aria-pressed={on} aria-label={`${v}${open ? "" : `, opens at level ${UNLOCKS[`${part}:${v}`]}`}`} onClick={() => wear({ [part]: v })} className={cn("relative overflow-hidden rounded-2xl ring-offset-2 ring-offset-background transition active:scale-95", on ? "ring-3 ring-foreground" : open && "hover:ring-2 hover:ring-foreground/30")}>
                    <CharacterArt look={{ ...look, [part]: v }} className={cn("w-full", !open && "opacity-40 grayscale")} />
                    {!open && <span className="absolute inset-x-0 bottom-1.5 mx-auto flex w-fit items-center gap-1 rounded-full bg-black/80 px-2 py-0.5 text-[11px] font-semibold text-white"><Lock className="size-3" />Level {UNLOCKS[`${part}:${v}`]}</span>}
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-label="About you" className="space-y-4">
            <div className="grid gap-4 @lg:grid-cols-2">
              <label className="block text-sm font-semibold">Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" className={cn(FIELD, "mt-1.5 h-11 font-normal")} /></label>
              <label className="block text-sm font-semibold">Handle<input value={handle} onChange={(e) => setHandle(e.target.value.toLowerCase())} maxLength={30} autoCapitalize="none" spellCheck={false} className={cn(FIELD, "mt-1.5 h-11 font-normal")} /></label>
            </div>
            <label className="block text-sm font-semibold">Bio<textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} rows={3} placeholder="Nairobi. Rhumba on Sundays." className={cn(FIELD, "mt-1.5 resize-none py-3 font-normal")} /></label>
            <div><p className="text-sm font-semibold">Anthem</p><p className="text-xs text-muted-foreground">The one song people should hear when they meet you.</p>
              <div className="mt-1.5 rounded-xl bg-foreground/8">{anthem ? <SongLine song={anthem}><button type="button" onClick={() => setPicking(true)} className={cn(SOFT, "h-8 px-3")}>Change</button><button type="button" aria-label="Remove anthem" onClick={() => setAnthem(null)} className="grid size-8 place-items-center rounded-full hover:bg-foreground/10"><X className="size-4" /></button></SongLine> : <button type="button" onClick={() => setPicking(true)} className="h-14 w-full rounded-xl text-sm font-semibold hover:bg-foreground/5">Pick a song</button>}</div>
            </div>
          </section>
          {error && <p role="alert" className="text-sm font-medium text-brand">{error}</p>}
          <button type="button" onClick={save} disabled={busy} className={cn(SOLID, "h-12 w-full @lg:w-48")}>{busy && <Loader2 className="size-4 animate-spin" />}Save</button>
        </div>
      </div>
      {picking && <SongPicker title="Pick your anthem" onClose={() => setPicking(false)} onPick={(s) => { setAnthem(s); setPicking(false); }} />}
    </div>
  );
}
