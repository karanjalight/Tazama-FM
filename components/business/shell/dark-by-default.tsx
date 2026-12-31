"use client";

import * as React from "react";
import { useTheme } from "next-themes";

/** The dashboards open dark. Anyone who has picked a theme keeps it. */
export function DarkByDefault() {
  const { setTheme } = useTheme();
  React.useLayoutEffect(() => {
    try {
      if (!localStorage.getItem("theme")) setTheme("dark");
    } catch {
      // Storage blocked: the system theme stays.
    }
  }, [setTheme]);
  return null;
}
