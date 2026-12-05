import { Suspense } from "react";
import { connection } from "next/server";
import { requireUser } from "@/services/profile";
import { countUnprocessedInbox } from "@/services/inbox";
import { listAIMessages } from "@/services/ai";
import { listReminders } from "@/services/reminders";
import { isAIConfigured } from "@/lib/ai";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { CommandMenu } from "@/components/layout/command-menu";
import { AssistantDrawer } from "@/features/assistant/components/assistant-drawer";
import { RemindersPopover } from "@/features/reminders/components/reminders-popover";

/**
 * The app chrome (nav, header) is static and prerenders instantly.
 * Anything that reads the session streams in behind a <Suspense> boundary
 * (Cache Components requirement). Pages are wrapped by ./loading.tsx.
 * Access control itself is enforced by the proxy and by RLS.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>
      <AppSidebar
        inboxBadge={
          <Suspense fallback={null}>
            <InboxCountBadge />
          </Suspense>
        }
        footer={
          <Suspense fallback={<UserMenuSkeleton />}>
            <CurrentUserMenu />
          </Suspense>
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
          <div className="flex-1 md:flex-none">
            <CommandMenu />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Suspense fallback={null}>
              <HeaderReminders />
            </Suspense>
            <Suspense fallback={null}>
              <GlobalAssistant />
            </Suspense>
            <div className="md:hidden">
              <Suspense fallback={<UserMenuSkeleton compact />}>
                <CurrentUserMenu compact />
              </Suspense>
            </div>
          </div>
        </header>
        <main id="main" className="flex-1 px-4 pb-24 pt-6 md:px-8 md:pb-10">
          <div className="mx-auto w-full max-w-4xl">{children}</div>
        </main>
      </div>
      <MobileNav />
    </div>
  );
}

async function HeaderReminders() {
  await connection();
  const [user, reminders] = await Promise.all([requireUser(), listReminders()]);
  return <RemindersPopover reminders={reminders} timezone={user.timezone} />;
}

async function GlobalAssistant() {
  await connection();
  const messages = await listAIMessages(30);
  return <AssistantDrawer initialMessages={messages} configured={isAIConfigured()} />;
}

async function InboxCountBadge() {
  await connection();
  const count = await countUnprocessedInbox();
  if (count === 0) return null;
  return (
    <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[11px] font-medium text-primary">
      {count}
    </span>
  );
}

async function CurrentUserMenu({ compact }: { compact?: boolean }) {
  await connection();
  const user = await requireUser();
  return <UserMenu displayName={user.displayName} email={user.email} compact={compact} />;
}

function UserMenuSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2 p-1.5" aria-hidden>
      <div className="size-8 animate-pulse rounded-full bg-muted" />
      {compact ? null : <div className="h-4 flex-1 animate-pulse rounded bg-muted" />}
    </div>
  );
}
