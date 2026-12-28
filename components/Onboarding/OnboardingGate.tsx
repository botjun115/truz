"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LoginScreen } from "@/components/Auth/LoginScreen";
import { SignupScreen } from "@/components/Auth/SignupScreen";
import { NameClaimGate } from "@/components/Onboarding/NameClaimGate";
import { OnboardingScreen } from "@/components/Onboarding/OnboardingScreen";
import { APP_NAME } from "@/constants/config";
import { DURATION, EASE } from "@/constants/animation";
import { useAuth } from "@/context/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import { restoreProfileFromAccount } from "@/lib/restoreProfile";

export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { user, status, isAnonymous } = useAuth();
  const { hydrated, needsSetup, update } = useUserProfile();
  const reduceMotion = useReducedMotion();
  const [restoredUid, setRestoredUid] = useState<string | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const restoring = Boolean(user && hydrated && needsSetup && restoredUid !== user.id);
  const fade = reduceMotion
    ? { duration: 0 }
    : { duration: DURATION.slow, ease: EASE.out };

  useEffect(() => {
    if (!user || !hydrated || !needsSetup) return;

    let cancelled = false;
    void restoreProfileFromAccount(db, user.id)
      .then((restored) => {
        if (cancelled || !restored) return;
        update(restored);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setRestoredUid(user.id);
      });

    return () => {
      cancelled = true;
    };
  }, [user, hydrated, needsSetup, update]);

  const loading = status === "loading" || (status === "authenticated" && !hydrated) || restoring;
  const showSignup = !loading && creatingAccount && isAnonymous && needsSetup;
  const showLogin =
    !loading &&
    !showSignup &&
    (status !== "authenticated" || (isAnonymous && needsSetup && !creatingAccount));
  const showOnboarding =
    !loading && status === "authenticated" && needsSetup && !isAnonymous;

  return (
    <AnimatePresence mode="wait">
      {loading ? (
        <motion.div
          key="loading"
          className="page-shell"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fade}
        >
          <main className="flex flex-1 items-center justify-center">
            <p className="font-sans text-[28px] font-bold leading-none tracking-[2px] text-ink">
              {APP_NAME} <span className="text-accent">•</span>
            </p>
          </main>
        </motion.div>
      ) : null}

      {showLogin ? (
        <motion.div
          key="login"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fade}
        >
          <LoginScreen onCreateAccount={() => setCreatingAccount(true)} />
        </motion.div>
      ) : null}

      {showSignup ? (
        <motion.div
          key="signup"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fade}
        >
          <SignupScreen onBack={() => setCreatingAccount(false)} />
        </motion.div>
      ) : null}

      {showOnboarding ? (
        <motion.div
          key="onboarding"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fade}
        >
          <OnboardingScreen update={update} />
        </motion.div>
      ) : null}

      {!loading && !showLogin && !showSignup && !showOnboarding ? (
        <motion.div
          key="app"
          className="min-h-dvh"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={fade}
        >
          <NameClaimGate>{children}</NameClaimGate>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
