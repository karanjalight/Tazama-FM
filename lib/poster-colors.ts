/** Two-stop poster colours, dark enough at the first stop for white lettering. */
const FIELDS = [
  ["#c93c14", "#f5803e"],
  ["#1553b6", "#3d9be9"],
  ["#0e6b4f", "#35b07c"],
  ["#6b2bb0", "#b26be0"],
  ["#a81e4d", "#ee6b86"],
  ["#8a5200", "#e3a02c"],
] as const;

/** The same key always gets the same colours. */
export function posterColors(key: string): readonly [string, string] {
  let hash = 2166136261;
  for (const c of key) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  hash ^= hash >>> 15;
  return FIELDS[(hash >>> 0) % FIELDS.length];
}

export function posterGradient(key: string): string {
  const [from, to] = posterColors(key);
  return `linear-gradient(150deg, ${from} 35%, ${to})`;
}
