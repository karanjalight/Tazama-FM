"use client";

import Link from "next/link";
import { Menu } from "@base-ui/react/menu";
import { ChevronDown, LogOut, Radio, Settings } from "lucide-react";

import { useSignOut } from "@/components/dashboard/use-sign-out";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const ITEM = "flex cursor-default items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm outline-none select-none data-disabled:opacity-60 data-highlighted:bg-muted";

export function AccountMenu({ name, role, initials, canEditSettings }: { name: string; role: string; initials: string; canEditSettings: boolean }) {
  const { signOut, signingOut } = useSignOut();
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`Account: ${name}`}
        className="flex items-center gap-2.5 rounded-full p-1 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted sm:pr-3"
      >
        <Avatar size="sm">
          <AvatarFallback className="bg-violet-600 font-semibold text-white">{initials}</AvatarFallback>
        </Avatar>
        <span className="hidden max-w-44 truncate text-sm font-medium text-foreground sm:block">{name}</span>
        <ChevronDown className="hidden size-4 text-muted-foreground sm:block" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-50 outline-none">
          <Menu.Popup className="min-w-60 origin-[var(--transform-origin)] rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lift transition-[opacity,transform] outline-none data-ending-style:scale-98 data-ending-style:opacity-0 data-starting-style:scale-98 data-starting-style:opacity-0">
            <div className="px-2.5 py-2">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="text-xs text-muted-foreground">{role}</p>
            </div>
            <Menu.Separator className="my-1.5 h-px bg-border" />
            {canEditSettings && (
              <Menu.Item render={<Link href="/business/settings/business" />} className={ITEM}>
                <Settings className="size-4 text-muted-foreground" />
                Settings
              </Menu.Item>
            )}
            <Menu.Item render={<Link href="/dashboard" />} className={ITEM}>
              <Radio className="size-4 text-muted-foreground" />
              Tazama for listeners
            </Menu.Item>
            <Menu.Item closeOnClick={false} onClick={signOut} disabled={signingOut} className={ITEM}>
              <LogOut className="size-4 text-muted-foreground" />
              {signingOut ? "Signing out…" : "Sign out"}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
