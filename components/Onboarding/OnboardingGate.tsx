"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LoginScreen } from "@/components/Auth/LoginScreen";
import { SignupScreen } from "@/components/Auth/SignupScreen";
import { WelcomeBackScreen } from "@/components/Auth/WelcomeBackScreen";
import { NameClaimGate } from "@/components/Onboarding/NameClaimGate";
import { OnboardingScreen } from "@/components/Onboarding/OnboardingScreen";
import { APP_NAME } from "@/constants/config";
import { DURATION, EASE } from "@/constants/animation";
import { useAuth } from "@/context/AuthContext";
import { RegisterGateProvider } from "@/context/RegisterGateContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import {
  clearWelcomeBackPending,
  getWelcomeBackServerSnapshot,
  isWelcomeBackPending,
  subscribeWelcomeBack,
} from "@/lib/auth/welcomeBack";
import { db } from "@/lib/firebase/firebase";
import { resolveOwnAvatarUrl } from "@/lib/publicAvatar";
import { restoreProfileFromAccount } from "@/lib/restoreProfile";

export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { user, status, isAnonymous, accountEmail } = useAuth();
  const { profile, hydrated, needsSetup, update } = useUserProfile();
  const reduceMotion = useReducedMotion();
  const [restoredUid, setRestoredUid] = useState<string | null>(null);
  const [accountStep, setAccountStep] = useState<"app" | "signup" | "login">("app");
  const welcomeBack = useSyncExternalStore(
    subscribeWelcomeBack,
    isWelcomeBackPending,
    getWelcomeBackServerSnapshot,
  );
  const restoring = Boolean(
    user && hydrated && restoredUid !== user.id && (needsSetup || welcomeBack),
  );
  const fade = reduceMotion
    ? { duration: 0 }
    : { duration: DURATION.slow, ease: EASE.out };

  useEffect(() => {
    if (!user || !hydrated || restoredUid === user.id) return;
    if (!needsSetup && !welcomeBack) return;

    let cancelled = false;
    void restoreProfileFromAccount(db, user.id)
      .catch(() => restoreProfileFromAccount(db, user.id))
      .then((restored) => {
        if (cancelled) return;
        if (restored) {
          update(restored);
          return;
        }
        if (needsSetup) clearWelcomeBackPending();
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setRestoredUid(user.id);
      });

    return () => {
      cancelled = true;
    };
  }, [user, hydrated, needsSetup, welcomeBack, restoredUid, update]);


  const loading =
    status === "loading" ||
    (status === "authenticated" && !hydrated) ||
    restoring;
  const hasEmail = Boolean(accountEmail);
  const showSignup = !loading && accountStep === "signup" && !hasEmail;
  const showLogin =
    !loading &&
    !showSignup &&
    ((accountStep === "login" && !hasEmail) || status !== "authenticated");
  const showOnboarding =
    !loading && status === "authenticated" && needsSetup && hasEmail;
  const showWelcomeBack =
    !loading &&
    welcomeBack &&
    status === "authenticated" &&
    !isAnonymous &&
    !needsSetup &&
    !showLogin &&
    !showSignup &&
    !showOnboarding;
  const finishWelcomeBack = useCallback(() => {
    clearWelcomeBackPending();
  }, []);

  const openRegister = useCallback(() => {
    setAccountStep("signup");
  }, []);

  return (
    <RegisterGateProvider openRegister={openRegister}>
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
          <LoginScreen
            onCreateAccount={() => setAccountStep("signup")}
            onBrowse={status === "authenticated" ? () => setAccountStep("app") : undefined}
          />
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
          <SignupScreen onBack={() => setAccountStep("login")} />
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

      {showWelcomeBack ? (
        <motion.div
          key="welcome-back"
          className="min-h-dvh"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={fade}
        >
          <WelcomeBackScreen
            name={profile.name}
            avatarUrl={resolveOwnAvatarUrl(profile)}
            onFinished={finishWelcomeBack}
          >
            <NameClaimGate>{children}</NameClaimGate>
          </WelcomeBackScreen>
        </motion.div>
      ) : null}

      {!loading && !showLogin && !showSignup && !showOnboarding && !showWelcomeBack ? (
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
    </RegisterGateProvider>
  );
}
