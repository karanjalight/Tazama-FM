"use client";

import * as React from "react";

import type { Person } from "@/lib/social/types";

const Me = React.createContext<Person | null>(null);

export function MeProvider({ me, children }: { me: Person; children: React.ReactNode }) {
  return <Me.Provider value={me}>{children}</Me.Provider>;
}

/** The person using the app, as others see them. */
export function useMe(): Person {
  const me = React.useContext(Me);
  if (!me) throw new Error("useMe must be used within <MeProvider>.");
  return me;
}
