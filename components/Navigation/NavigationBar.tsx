"use client";

import { usePathname, useRouter } from "next/navigation";
import { Bell, Home, Search, User, type LucideIcon } from "lucide-react";
import { FloatingButton } from "@/components/Buttons/FloatingButton";
import { useCreateQuest } from "@/context/CreateQuestContext";
import { useRegisterGate } from "@/context/RegisterGateContext";
import { ROUTES } from "@/constants/routes";
import { useNotifications } from "@/hooks/useNotifications";

interface NavTab {
  href: string;
  label: string;
  icon: LucideIcon;
}

const LEFT_TABS: readonly NavTab[] = [
  { href: ROUTES.home, label: "ホーム", icon: Home },
  { href: ROUTES.search, label: "検索", icon: Search },
];

const RIGHT_TABS: readonly NavTab[] = [
  { href: ROUTES.notifications, label: "通知", icon: Bell },
  { href: ROUTES.profile, label: "プロフィール", icon: User },
];

function NavLink({
  tab,
  active,
  badgeCount = 0,
  onNavigate,
}: {
  tab: NavTab;
  active: boolean;
  badgeCount?: number;
  onNavigate: (href: string) => void;
}) {
  const Icon = tab.icon;
  return (
    <button
      type="button"
      onClick={() => onNavigate(tab.href)}
      aria-label={
        badgeCount > 0
          ? `${tab.label} ${badgeCount > 99 ? "99+" : badgeCount}`
          : tab.label
      }
      aria-current={active ? "page" : undefined}
      className={`relative flex min-h-11 min-w-11 items-center justify-center transition-colors ${
        active ? "text-ink" : "text-faint hover:text-soft"
      }`}
    >
      <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
      {badgeCount > 0 ? (
        <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-bg">
          {badgeCount > 99 ? "99+" : badgeCount}
        </span>
      ) : null}
    </button>
  );
}

export function NavigationBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { openSheet } = useCreateQuest();
  const { requireRegister } = useRegisterGate();
  const { unreadCount } = useNotifications();

  const navigate = (href: string) => router.push(href);

  return (
    <nav className="sticky bottom-0 z-20 border-t border-line bg-surface/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-md items-center justify-around px-3 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-2">
        {LEFT_TABS.map((tab) => (
          <NavLink key={tab.href} tab={tab} active={pathname === tab.href} onNavigate={navigate} />
        ))}
        <FloatingButton
          onClick={() => {
            if (!requireRegister()) return;
            openSheet();
          }}
          ariaLabel="作成"
        />
        {RIGHT_TABS.map((tab) => (
          <NavLink
            key={tab.href}
            tab={tab}
            active={pathname === tab.href}
            badgeCount={tab.href === ROUTES.notifications ? unreadCount : 0}
            onNavigate={navigate}
          />
        ))}
      </div>
    </nav>
  );
}