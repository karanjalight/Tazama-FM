import type { Metadata } from "next";
import Link from "next/link";

import { PHOTO_CREDITS } from "@/lib/genre-photos";

export const metadata: Metadata = { title: "Photo credits" };

export default function PhotoCreditsPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-16 text-foreground">
      <h1 className="text-3xl font-extrabold tracking-tight">Photo credits</h1>
      <p className="mt-3 text-muted-foreground">
        The genre photos on Tazama are by these photographers, used under{" "}
        <a href="https://creativecommons.org/licenses/by/2.0/" className="underline underline-offset-2">CC BY 2.0</a>. We cropped them. Artist stories and portraits come from Wikipedia and are credited beside each artist.
      </p>
      <ul className="mt-8 space-y-2.5 text-sm">
        {Object.entries(PHOTO_CREDITS).map(([id, c]) => (
          <li key={id}><a href={c.url} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2 hover:no-underline">{c.title}</a> by {c.author}</li>
        ))}
      </ul>
      <p className="mt-10"><Link href="/" className="text-sm font-semibold underline underline-offset-2">Back to Tazama</Link></p>
    </main>
  );
}
