"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/Feedback/EmptyState";
import { Header } from "@/components/Header/Header";
import { NavigationBar } from "@/components/Navigation/NavigationBar";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/context/AuthContext";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";
import { useAuthorPrivacy } from "@/hooks/useAuthorPrivacy";
import { useFeedPosts } from "@/hooks/useFeedPosts";
import { useFollowingIds } from "@/hooks/useFollowingIds";
import { db } from "@/lib/firebase/firebase";
import { loadRegisteredUsers } from "@/lib/follows";
import { canViewAuthorPosts } from "@/lib/privacy";
import { isQuestFeedPost, type TextPost } from "@/lib/textPost";
import { normalizeProfileName } from "@/lib/uniqueName";

interface SearchPerson {
  id: string;
  name: string;
  postCount: number;
}

function matchesQuery(value: string, query: string): boolean {
  return normalizeProfileName(value).includes(query);
}

export function SearchScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { posts, loading, error } = useFeedPosts();
  const followingIds = useFollowingIds();
  const [query, setQuery] = useState("");
  const [registeredUsers, setRegisteredUsers] = useState<Array<{ id: string; name: string }>>([]);
  const normalizedQuery = normalizeProfileName(query);

  useEffect(() => {
    let cancelled = false;
    void loadRegisteredUsers(db)
      .then((people) => {
        if (!cancelled) setRegisteredUsers(people);
      })
      .catch(() => {
        if (!cancelled) setRegisteredUsers([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const authorIds = useMemo(
    () => [...posts.map((post) => post.authorId), ...registeredUsers.map((person) => person.id)],
    [posts, registeredUsers],
  );
  const authorPrivacy = useAuthorPrivacy(authorIds);
  const publicAvatars = useAuthorAvatars(authorIds);

  const visiblePosts = useMemo(
    () =>
      posts.filter((post) => {
        if (user?.id && post.authorId === user.id) return true;
        if (!(post.authorId in authorPrivacy)) return false;
        return canViewAuthorPosts(
          user?.id ?? null,
          post.authorId,
          authorPrivacy[post.authorId] === true,
          followingIds,
        );
      }),
    [posts, user, authorPrivacy, followingIds],
  );

  const people = useMemo<SearchPerson[]>(() => {
    const byId = new Map<string, SearchPerson>();
    for (const person of registeredUsers) {
      if (person.name === "あなた" && user?.id !== person.id) continue;
      if (user?.id !== person.id) {
        if (!(person.id in authorPrivacy)) continue;
        if (
          !canViewAuthorPosts(
            user?.id ?? null,
            person.id,
            authorPrivacy[person.id] === true,
            followingIds,
          )
        ) {
          continue;
        }
      }
      byId.set(person.id, {
        id: person.id,
        name: person.name,
        postCount: 0,
      });
    }
    for (const post of visiblePosts) {
      const current = byId.get(post.authorId);
      if (current) {
        current.postCount += 1;
        if ((!current.name || current.name === "ユーザー") && post.authorName.trim()) {
          current.name = post.authorName.trim();
        }
        continue;
      }
      byId.set(post.authorId, {
        id: post.authorId,
        name: post.authorName.trim() || "ユーザー",
        postCount: 1,
      });
    }
    return [...byId.values()].sort((left, right) => left.name.localeCompare(right.name, "ja"));
  }, [authorPrivacy, followingIds, registeredUsers, user, visiblePosts]);

  const matchedPeople = useMemo(() => {
    if (!normalizedQuery) return people;
    return people.filter((person) => matchesQuery(person.name, normalizedQuery));
  }, [people, normalizedQuery]);

  const matchedPosts = useMemo(() => {
    if (!normalizedQuery) return visiblePosts.slice(0, 24);
    return visiblePosts.filter(
      (post) =>
        matchesQuery(post.authorName, normalizedQuery) || matchesQuery(post.text, normalizedQuery),
    );
  }, [visiblePosts, normalizedQuery]);

  const openProfile = (authorId: string) => {
    router.push(user?.id === authorId ? ROUTES.profile : ROUTES.userProfile(authorId));
  };

  return (
    <div className="page-shell">
      <Header title="検索" />
      <main className="page-content flex flex-1 flex-col gap-5 pb-24 pt-4">
        <label className="flex items-center gap-3 rounded-full border border-line bg-surface-2 px-4 py-3">
          <Search size={18} className="shrink-0 text-faint" strokeWidth={2} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="名前や投稿を検索"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-faint"
          />
        </label>

        {error ? <p className="text-sm leading-6 text-soft">{error}</p> : null}
        {loading ? <p className="text-sm text-soft">読み込み中…</p> : null}

        {!loading && !error && matchedPeople.length === 0 && matchedPosts.length === 0 ? (
          <EmptyState
            icon={<Search size={32} strokeWidth={1.6} />}
            title="見つかりませんでした"
            description="別の名前や投稿の言葉で検索してください。"
          />
        ) : null}

        {!loading && matchedPeople.length > 0 ? (
          <section>
            <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
              ユーザー
            </h2>
            <ul className="flex flex-col">
              {matchedPeople.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => openProfile(person.id)}
                    className="flex w-full items-center gap-3 py-3 text-left"
                  >
                    <ProfileAvatar
                      name={person.name}
                      avatarDataUrl={publicAvatars[person.id] ?? null}
                      size={48}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-bold text-ink">{person.name}</span>
                      <span className="block text-[13px] text-soft">{person.postCount}件の投稿</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {!loading && matchedPosts.length > 0 ? (
          <section>
            <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
              投稿
            </h2>
            <ul className="grid grid-cols-3 gap-1">
              {matchedPosts.map((post) => (
                <li key={post.id}>
                  <SearchPostTile post={post} onOpen={() => router.push(ROUTES.post(post.id))} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
      <NavigationBar />
    </div>
  );
}

function SearchPostTile({ post, onOpen }: { post: TextPost; onOpen: () => void }) {
  const startUri = isQuestFeedPost(post) ? post.startPhotoUrl : post.photoUrl;
  const endUri = isQuestFeedPost(post) ? post.endPhotoUrl : null;

  return (
    <button
      type="button"
      aria-label={`${post.authorName} ${post.text}`}
      onClick={onOpen}
      className="relative aspect-[9/16] w-full overflow-hidden rounded-media bg-surface-2"
    >
      {startUri && endUri ? (
        <span className="absolute inset-0 grid grid-cols-2">
          <img src={startUri} alt="" className="h-full w-full object-cover" />
          <img src={endUri} alt="" className="h-full w-full object-cover" />
        </span>
      ) : startUri ? (
        <img src={startUri} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] leading-4 text-soft">
          {post.text}
        </span>
      )}
    </button>
  );
}
