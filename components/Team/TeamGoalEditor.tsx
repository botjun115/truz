"use client";

import { useState } from "react";
import { TEAM_GOAL_MAX } from "@/lib/teamDays";

export function TeamGoalEditor({
  busy,
  error,
  initialGoal,
  onSave,
}: {
  busy: boolean;
  error: string | null;
  initialGoal: string;
  onSave: (goal: string) => Promise<void>;
}) {
  const [goal, setGoal] = useState(initialGoal);

  return (
    <div>
      <label className="block text-sm text-soft">
        今日の目標
        <input
          value={goal}
          onChange={(event) => setGoal(event.target.value.slice(0, TEAM_GOAL_MAX))}
          maxLength={TEAM_GOAL_MAX}
          placeholder="コールドシャワー"
          className="mt-2 h-12 w-full rounded-control border border-line bg-surface-2 px-4 text-[15px] text-ink outline-none"
        />
      </label>
      {error ? <p className="mt-3 text-sm text-soft">{error}</p> : null}
      <button
        type="button"
        onClick={() => void onSave(goal)}
        disabled={busy}
        className="btn-primary mt-4 w-full disabled:opacity-60"
      >
        {busy ? "保存中…" : "目標を決める"}
      </button>
    </div>
  );
}
