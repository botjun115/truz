"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState, createContext } from "react";
import { FirebaseError } from "firebase/app";
import {
  onAuthStateChanged,
  signInAnonymously,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { auth } from "@/lib/firebase/firebase";
import {
  emailAuthErrorMessage,
  resetEmailPassword,
  signInWithEmail as signInWithEmailAccount,
  signUpWithEmail as signUpWithEmailAccount,
} from "@/lib/auth/emailSignIn";
import { clearWelcomeBackPending, markWelcomeBackPending } from "@/lib/auth/welcomeBack";
import {
  completeGoogleRedirect,
  googleAuthErrorMessage,
  isGoogleLinked,
  signInOrLinkGoogle,
} from "@/lib/auth/googleSignIn";
import type { User } from "@/types/user";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  authError: string | null;
  isAnonymous: boolean;
  googleLinked: boolean;
  accountEmail: string | null;
  signIn: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toUser(uid: string): User {
  return {
    id: uid,
    displayName: "あなた",
    avatarUrl: null,
    createdAt: Date.now(),
  };
}

function authErrorMessage(error: unknown): string {
  const code = error instanceof FirebaseError ? error.code : "unknown";
  if (code === "auth/operation-not-allowed") {
    return "匿名ログインが無効です。FirebaseコンソールのAuthenticationで匿名ログインを有効にしてください。課金は不要です。";
  }
  return "ログインできませんでした。";
}

function readGoogleEmail(firebaseUser: FirebaseUser | null): string | null {
  const email =
    firebaseUser?.email?.trim() ||
    firebaseUser?.providerData.find((provider) => provider.email)?.email?.trim();
  return email || null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [googleLinked, setGoogleLinked] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const signInStarted = useRef(false);
  const [redirectChecked, setRedirectChecked] = useState(false);

  const applyFirebaseUser = useCallback((firebaseUser: FirebaseUser | null) => {
    if (!firebaseUser) {
      setUser(null);
      setIsAnonymous(true);
      setGoogleLinked(false);
      setAccountEmail(null);
      return;
    }

    setUser(toUser(firebaseUser.uid));
    setIsAnonymous(firebaseUser.isAnonymous);
    setGoogleLinked(isGoogleLinked(firebaseUser));
    setAccountEmail(readGoogleEmail(firebaseUser));
    setStatus("authenticated");
    setAuthError(null);
  }, []);

  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInAnonymously(auth);
    } catch (error) {
      setUser(null);
      setStatus("unauthenticated");
      setAuthError(authErrorMessage(error));
      throw error;
    }
  }, []);

  const runEmailAuth = useCallback(
    async (task: () => Promise<void>, fallback?: string) => {
      setAuthError(null);
      try {
        await task();
        applyFirebaseUser(auth.currentUser);
      } catch (error) {
        const message = emailAuthErrorMessage(error, fallback);
        setAuthError(message);
        throw new Error(message);
      }
    },
    [applyFirebaseUser],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      markWelcomeBackPending();
      try {
        await runEmailAuth(() => signInWithEmailAccount(auth, email, password));
      } catch (error) {
        clearWelcomeBackPending();
        throw error;
      }
    },
    [runEmailAuth],
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string) => {
      await runEmailAuth(
        () => signUpWithEmailAccount(auth, email, password),
        "アカウントを作成できませんでした。",
      );
    },
    [runEmailAuth],
  );

  const resetPassword = useCallback(
    async (email: string) => {
      await runEmailAuth(() => resetEmailPassword(auth, email));
    },
    [runEmailAuth],
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInOrLinkGoogle(auth);
      applyFirebaseUser(auth.currentUser);
    } catch (error) {
      const message = googleAuthErrorMessage(error);
      setAuthError(message);
      throw new Error(message);
    }
  }, [applyFirebaseUser]);

  useEffect(() => {
    let cancelled = false;

    void completeGoogleRedirect(auth)
      .catch((error: unknown) => {
        if (!cancelled) setAuthError(googleAuthErrorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setRedirectChecked(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!redirectChecked) return;

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        applyFirebaseUser(firebaseUser);
        return;
      }

      applyFirebaseUser(null);
      if (signInStarted.current) {
        setStatus("unauthenticated");
        return;
      }

      signInStarted.current = true;
      setStatus("loading");
      void signIn().catch(() => {
        // signIn stores the message for the feed and composer.
      });
    });

    return unsubscribe;
  }, [applyFirebaseUser, redirectChecked, signIn]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      authError,
      isAnonymous,
      googleLinked,
      accountEmail,
      signIn,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      signInWithGoogle,
      signOut,
    }),
    [
      user,
      status,
      authError,
      isAnonymous,
      googleLinked,
      accountEmail,
      signIn,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      signInWithGoogle,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
