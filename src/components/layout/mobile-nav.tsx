"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NAV_ITEMS, isActive } from "./nav-items";

const itemClass =
  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function MobileNav() {
  const pathname = usePathname();
  const primary = NAV_ITEMS.filter((i) => i.mobile);
  const overflow = NAV_ITEMS.filter((i) => !i.mobile);
  const overflowActive = overflow.some((i) => isActive(pathname, i.href));

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="flex">
        {primary.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="flex flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(itemClass, active ? "text-primary" : "text-muted-foreground")}
              >
                <item.icon className="size-5" aria-hidden />
                {item.label.split(" ")[0]}
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(itemClass, overflowActive ? "text-primary" : "text-muted-foreground")}
            >
              <MoreHorizontal className="size-5" aria-hidden />
              More
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-52">
              {overflow.map((item) => (
                <DropdownMenuItem key={item.href} asChild>
                  <Link href={item.href}>
                    <item.icon aria-hidden />
                    {item.label}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      </ul>
    </nav>
  );
}
