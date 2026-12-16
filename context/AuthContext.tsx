"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState, createContext } from "react";
import { FirebaseError } from "firebase/app";
import { onAuthStateChanged, signInAnonymously, signOut as firebaseSignOut } from "firebase/auth";
import { auth } from "@/lib/firebase/firebase";
import type { User } from "@/types/user";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toUser(uid: string): User {
  return {
    id: uid,
    displayName: "You",
    avatarUrl: null,
    createdAt: Date.now(),
  };
}

function authErrorMessage(error: unknown): string {
  const code = error instanceof FirebaseError ? error.code : "unknown";
  if (code === "auth/operation-not-allowed") {
    return "匿名ログインが無効です。FirebaseコンソールのAuthenticationで匿名ログインを有効にしてください。課金は不要です。";
  }
  return `ログインできません (${code})`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [authError, setAuthError] = useState<string | null>(null);
  const signInStarted = useRef(false);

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

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setUser(toUser(firebaseUser.uid));
        setStatus("authenticated");
        setAuthError(null);
        return;
      }

      setUser(null);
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
  }, [signIn]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, authError, signIn, signOut }),
    [user, status, authError, signIn, signOut],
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
