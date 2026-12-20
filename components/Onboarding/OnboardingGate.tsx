"use client";

import { OnboardingScreen } from "@/components/Onboarding/OnboardingScreen";
import { HomeIntro } from "@/components/Seo/HomeIntro";
import { useAuth } from "@/context/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";

export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { status, authError, signIn } = useAuth();
  const { hydrated, needsSetup, update } = useUserProfile();

  if (status === "loading" || !hydrated) {
    return (
      <div className="page-shell">
        <HomeIntro />
      </div>
    );
  }

  if (status !== "authenticated") {
    return (
      <div className="page-shell">
        <HomeIntro />
        <main className="flex flex-1 flex-col justify-center px-5">
          <p className="text-sm text-danger">{authError ?? "ログインできません。"}</p>
          <button
            type="button"
            onClick={() => void signIn().catch(() => undefined)}
            className="btn-primary mt-5 w-full"
          >
            もう一度ログイン
          </button>
        </main>
      </div>
    );
  }

  if (needsSetup) {
    return <OnboardingScreen update={update} />;
  }

  return children;
}
