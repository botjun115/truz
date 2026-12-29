"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { APP_NAME } from "@/constants/config";
import { DURATION, EASE } from "@/constants/animation";

const IDENTITY_MS = 2000;
const WELCOME_MS = 2000;
const FEED_BLUR_PX = 18;

type WelcomePhase = "identity" | "welcome" | "fade";

export function WelcomeBackScreen({
  name,
  avatarUrl,
  children,
  onFinished,
}: {
  name: string;
  avatarUrl: string | null;
  children: React.ReactNode;
  onFinished: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<WelcomePhase>("identity");
  const fade = reduceMotion
    ? { duration: 0 }
    : { duration: DURATION.slow, ease: EASE.out };
  const showFeed = phase !== "identity";
  const blurPx = phase === "fade" || reduceMotion ? 0 : FEED_BLUR_PX;

  useEffect(() => {
    if (phase !== "identity") return;
    const timer = window.setTimeout(() => setPhase("welcome"), reduceMotion ? 0 : IDENTITY_MS);
    return () => window.clearTimeout(timer);
  }, [phase, reduceMotion]);

  useEffect(() => {
    if (phase !== "welcome") return;
    const timer = window.setTimeout(() => setPhase("fade"), reduceMotion ? 0 : WELCOME_MS);
    return () => window.clearTimeout(timer);
  }, [phase, reduceMotion]);

  useEffect(() => {
    if (phase !== "fade") return;
    const timer = window.setTimeout(onFinished, reduceMotion ? 0 : DURATION.slow * 1000);
    return () => window.clearTimeout(timer);
  }, [phase, onFinished, reduceMotion]);

  return (
    <div className="relative min-h-dvh">
      {showFeed ? (
        <motion.div
          className="min-h-dvh"
          initial={false}
          animate={{ filter: `blur(${blurPx}px)` }}
          transition={fade}
          style={{ pointerEvents: phase === "fade" ? "auto" : "none" }}
        >
          {children}
        </motion.div>
      ) : null}

      {phase === "identity" ? (
        <div className="page-shell">
          <motion.main
            className="flex flex-1 flex-col items-center justify-center px-5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={fade}
          >
            <p className="font-sans text-[28px] font-bold leading-none tracking-[2px] text-ink">
              {APP_NAME} <span className="text-accent">•</span>
            </p>
            <motion.div
              className="mt-10"
              initial={{ opacity: 0, y: reduceMotion ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={fade}
            >
              <ProfileAvatar name={name} avatarDataUrl={avatarUrl} size={88} />
            </motion.div>
            <motion.p
              className="mt-5 font-display text-2xl font-semibold text-ink"
              initial={{ opacity: 0, y: reduceMotion ? 0 : 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...fade, delay: reduceMotion ? 0 : 0.08 }}
            >
              {name}
            </motion.p>
          </motion.main>
        </div>
      ) : (
        <motion.div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-bg/35 px-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: phase === "fade" ? 0 : 1 }}
          transition={fade}
        >
          <motion.p
            className="font-display text-3xl font-semibold text-ink"
            initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
            animate={{ opacity: phase === "fade" ? 0 : 1, y: 0 }}
            transition={fade}
          >
            おかえりなさい
          </motion.p>
        </motion.div>
      )}
    </div>
  );
}
