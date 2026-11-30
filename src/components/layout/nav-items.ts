import {
  CalendarDays,
  CheckSquare,
  Inbox,
  Library,
  Sun,
  Target,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Shown in the compact mobile bottom bar. */
  mobile: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/today", label: "Today", description: "Your day at a glance", icon: Sun, mobile: true },
  { href: "/inbox", label: "Inbox", description: "Capture anything", icon: Inbox, mobile: true },
  { href: "/tasks", label: "Tasks & Projects", description: "Everything you need to do", icon: CheckSquare, mobile: true },
  { href: "/calendar", label: "Calendar", description: "Events and commitments", icon: CalendarDays, mobile: true },
  { href: "/goals", label: "Goals & Habits", description: "Long-term progress", icon: Target, mobile: false },
  { href: "/knowledge", label: "Knowledge", description: "Notes, ideas and references", icon: Library, mobile: false },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
