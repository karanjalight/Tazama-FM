"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

import { cn } from "@/lib/utils";

/** Asks for a new set of songs without leaving the page. */
export function RefreshButton({ label, className }: { label: string; className?: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => router.refresh())}
      className={cn("inline-flex h-9 items-center gap-2 rounded-full bg-foreground/8 px-4 text-sm font-semibold text-foreground transition-colors hover:bg-foreground/15", className)}
    >
      <RefreshCw className={cn("size-4", pending && "animate-spin")} />
      {label}
    </button>
  );
}
