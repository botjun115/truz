"use client";

import { Modal } from "@/components/Modal/Modal";
import { ProfileAvatar } from "@/components/Profile/ProfileAvatar";
import { useAuthorAvatars } from "@/hooks/useAuthorAvatars";

export function TeamInviteSheet({
  open,
  people,
  loading,
  busyId,
  error,
  onClose,
  onInvite,
}: {
  open: boolean;
  people: Array<{ id: string; name: string }>;
  loading: boolean;
  busyId: string | null;
  error: string | null;
  onClose: () => void;
  onInvite: (userId: string) => Promise<void>;
}) {
  const avatars = useAuthorAvatars(people.map((person) => person.id));

  return (
    <Modal open={open} onClose={onClose} title="フォロー中の人を招待">
      {error ? <p className="mb-3 text-sm text-soft">{error}</p> : null}
      {loading ? (
        <p className="text-sm leading-6 text-soft">読み込み中…</p>
      ) : people.length === 0 ? (
        <p className="text-sm leading-6 text-soft">
          招待できるフォロー中のユーザーがいません。先に相手をフォローしてください。
        </p>
      ) : (
        <ul className="flex max-h-80 flex-col overflow-y-auto">
          {people.map((person) => (
            <li key={person.id} className="flex items-center gap-3 py-2">
              <ProfileAvatar
                name={person.name}
                avatarDataUrl={avatars[person.id] ?? null}
                size={40}
              />
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">
                {person.name}
              </span>
              <button
                type="button"
                onClick={() => void onInvite(person.id)}
                disabled={busyId !== null}
                className="btn-secondary h-10 px-4 disabled:opacity-60"
              >
                {busyId === person.id ? "送信中…" : "招待"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
