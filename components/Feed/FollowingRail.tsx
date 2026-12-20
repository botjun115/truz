"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { EASE } from "@/constants/animation";
import { ROUTES } from "@/constants/routes";

function RailCurve({ edge }: { edge: "top" | "bottom" }) {
  const path =
    edge === "top"
      ? "M5 13 C5 4.5, 43 4.5, 43 13"
      : "M5 3 C5 11.5, 43 11.5, 43 3";

  return (
    <svg
      aria-hidden
      viewBox="0 0 48 16"
      className="mx-auto block h-3.5 w-12 text-ink/75 dark:text-white/75"
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
  const [top, setTop] = useState(108);

  useEffect(() => {
    const update = () => {
      const header = document.querySelector("header");
      setTop(header?.getBoundingClientRect().height ?? 108);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  if (userIds.length === 0) return null;

  return (
    <aside
      className="sticky z-10 w-[60px] shrink-0 self-start pt-2"
      style={{ top }}
      aria-label="フォロー中"
    >
      <div className="flex flex-col items-center px-1">
        <RailCurve edge="top" />
        <div className="following-rail-scroll w-full">
          <ul className="flex flex-col items-center gap-2 py-1">
            <AnimatePresence initial={false}>
              {userIds.map((id) => {
                const name = names[id] ?? "User";
                return (
                  <motion.li
                    key={id}
                    layout
                    initial={{ opacity: 0, scale: 0.86, y: -8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.86, y: -6 }}
                    transition={{ duration: 0.22, ease: EASE.out }}
                  >
                    <button
                      type="button"
                      onClick={() => router.push(ROUTES.userProfile(id))}
                      aria-label={`${name}のプロフィール`}
                      className="flex h-11 w-11 items-center justify-center rounded-full"
                    >
                      <ProfileAvatar name={name} avatarDataUrl={avatars[id] ?? null} size={36} />
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </div>
        <RailCurve edge="bottom" />
      </div>
    </aside>
  );
}
