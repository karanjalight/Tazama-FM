import type { ChatMessage } from "./types";

/** Newer versions of messages win; anything still on its way stays at the end. */
export function mergeMessages(have: ChatMessage[], got: ChatMessage[]): ChatMessage[] {
  const byId = new Map(have.filter((m) => !m.status).map((m) => [m.id, m]));
  for (const m of got) byId.set(m.id, m);
  return [...[...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), ...have.filter((m) => m.status)];
}
