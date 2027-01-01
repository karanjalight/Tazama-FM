import { cn } from "@/lib/utils";

/** A row of choices, one at a time. Scrolls sideways when it's long. */
export function Chips({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors", o.value === value ? "bg-foreground text-background" : "bg-foreground/8 text-foreground hover:bg-foreground/15")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
