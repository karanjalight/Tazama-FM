/** Class names, in a file of their own so server components can use them too. */
const PILL = "inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition active:scale-95 disabled:opacity-60";
export const SOLID = `${PILL} bg-foreground text-background hover:bg-foreground/85`;
export const SOFT = `${PILL} bg-foreground/8 text-foreground hover:bg-foreground/15`;
