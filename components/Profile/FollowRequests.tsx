"use client";

import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useIncomingFollowRequests } from "@/hooks/useIncomingFollowRequests";
import { useUserProfile } from "@/hooks/useUserProfile";
import { db } from "@/lib/firebase/firebase";
import { approveFollowRequest, denyFollowRequest } from "@/lib/follows";

export function FollowRequests() {
  const { user } = useAuth();
  const { profile } = useUserProfile();
  const requests = useIncomingFollowRequests();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!user || requests.length === 0) return null;

  const run = async (fromId: string, action: "approve" | "deny") => {
    if (busyId) return;
    setBusyId(fromId);
    try {
      if (action === "approve") await approveFollowRequest(db, user.id, fromId, profile.name);
      else await denyFollowRequest(db, user.id, fromId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mt-6 px-5">
      <h2 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-soft">
        Follow requests
      </h2>
      <ul className="space-y-2">
        {requests.map((request) => (
          <li
            key={request.id}
            className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface px-3 py-2"
          >
            <p className="min-w-0 truncate text-sm font-semibold text-ink">{request.fromName}</p>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void run(request.fromId, "approve")}
                className="rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-bg"
              >
                Approve
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void run(request.fromId, "deny")}
                className="rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-ink"
              >
                Deny
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
