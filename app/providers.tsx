"use client";

import { CreateFlow } from "@/components/Create/CreateFlow";
import { NotificationSoundListener } from "@/components/Notifications/NotificationSoundListener";
import { OnboardingGate } from "@/components/Onboarding/OnboardingGate";
import { ServiceWorkerRegister } from "@/components/Push/ServiceWorkerRegister";
import { AuthProvider } from "@/context/AuthContext";
import { CreateQuestProvider } from "@/context/CreateQuestContext";
import { FeedProvider } from "@/context/FeedContext";
import { ProfileProvider } from "@/context/ProfileContext";
import { QuestProvider } from "@/context/QuestContext";
import { ThemeProvider } from "@/context/ThemeContext";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider defaultTheme="dark">
      <AuthProvider>
        <ProfileProvider>
          <QuestProvider>
            <FeedProvider>
              <CreateQuestProvider>
                <OnboardingGate>
                  {children}
                  <CreateFlow />
                  <NotificationSoundListener />
                  <ServiceWorkerRegister />
                </OnboardingGate>
              </CreateQuestProvider>
            </FeedProvider>
          </QuestProvider>
        </ProfileProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}