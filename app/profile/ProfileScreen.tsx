"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { PrivateArchive } from "@/components/Profile/PrivateArchive";
import { ProfileHeader } from "@/components/Profile/ProfileHeader";
import { ProfilePostGrid } from "@/components/Profile/ProfilePostGrid";
import { SponsoredSlot } from "@/components/Profile/SponsoredSlot";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { useAuth } from "@/context/AuthContext";
import { useQuestContext } from "@/context/QuestContext";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { useUserProfile } from "@/hooks/useUserProfile";
import { formatPostedAt } from "@/lib/textPost";

/**
 * 自分のプロフィール画面。
 * 投稿グリッドのデータ元は既存のローカル投稿(useQuestContextのquests、読み取りのみ)。
 * 録画/投稿/シェア/カメラ処理には一切触れない。
 */
export function ProfileScreen() {
  const { profile, hydrated } = useUserProfile();
  const { user } = useAuth();
  const { posts } = useFeedPosts();
  const { quests } = useQuestContext();
  const router = useRouter();
  const myTextPosts = useMemo(
    () => posts.filter((post) => user !== null && post.authorId === user.id),
    [posts, user],
  );

  const myPosts = useMemo(
    () => quests.filter((quest) => quest.startPhoto !== null),
    [quests],
  );

  return (
    <div className="page-shell">
      <main className="flex-1 pb-24">
        <ProfileHeader profile={profile} isOwnProfile />

     

        <div className="mt-5 px-5">
          <SponsoredSlot />
        </div>

        <div className="mt-6 px-5">
          <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
            Posts
          </h2>
          {myTextPosts.length > 0 ? (
            <div className="mb-4 flex flex-col gap-3">
              {myTextPosts.map((post) => (
                <article key={post.id} className="rounded-media bg-surface-2 px-4 py-3">
                  <p className="text-xs text-faint">{formatPostedAt(post.createdAt)}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-ink">{post.text}</p>
                  <p className="mt-2 text-xs font-semibold text-soft">{post.authorName}</p>
                </article>
              ))}
            </div>
          ) : null}
          {hydrated ? (
            <ProfilePostGrid quests={myPosts} onSelect={() => router.push("/")} />
          ) : null}
        </div>

        <div className="mt-6 px-5">
          <PrivateArchive />
        </div>
      </main>
      <NavigationBar />
    </div>
  );
}