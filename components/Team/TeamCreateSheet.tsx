"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal/Modal";
import { TEAM_NAME_MAX } from "@/lib/teams";

export function TeamCreateSheet({
  open,
  busy,
  error,
  onClose,
  onCreate,
}: {
  open: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");

  const submit = async () => {
    await onCreate(name);
    setName("");
  };

  return (
    <Modal open={open} onClose={onClose} title="チームを作る">
      <label className="block text-sm text-soft">
        チーム名
        <input
          value={name}
          onChange={(event) => setName(event.target.value.slice(0, TEAM_NAME_MAX))}
          maxLength={TEAM_NAME_MAX}
          placeholder="朝のチーム"
          className="mt-2 h-12 w-full rounded-control border border-line bg-surface-2 px-4 text-[15px] text-ink outline-none"
        />
      </label>
      {error ? <p className="mt-3 text-sm text-soft">{error}</p> : null}
      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy}
        className="btn-primary mt-4 w-full disabled:opacity-60"
      >
        {busy ? "作成中…" : "作成する"}
      </button>
    </Modal>
  );
}
