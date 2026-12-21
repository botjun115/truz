"use client";

import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { EASE } from "@/constants/animation";
import { ROUTES } from "@/constants/routes";

export function FollowingRail({
  userIds,
  names,
  avatars,
}: {
  userIds: string[];
  names: Record<string, string>;
  avatars: Record<string, string>;
}) {
  const router = useRouter();

  if (userIds.length === 0) return null;

  return (
    <nav
      className="following-rail-scroll min-w-0 flex-1"
      aria-label="フォロー中"
    >
      <ul className="flex items-center gap-2 py-0.5">
        <AnimatePresence initial={false}>
          {userIds.map((id) => {
            const name = names[id] ?? "User";
            return (
              <motion.li
                key={id}
                layout
                initial={{ opacity: 0, scale: 0.86, x: -8 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.86, x: -6 }}
                transition={{ duration: 0.22, ease: EASE.out }}
                className="shrink-0"
              >
                <button
                  type="button"
                  onClick={() => router.push(ROUTES.userProfile(id))}
                  aria-label={`${name}のプロフィール`}
                  className="flex h-10 w-10 items-center justify-center rounded-full"
                >
                  <ProfileAvatar name={name} avatarDataUrl={avatars[id] ?? null} size={36} />
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </nav>
  );
}
