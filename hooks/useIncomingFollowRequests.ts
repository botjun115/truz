"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/lib/firebase/firebase";
import { subscribeIncomingFollowRequests, type FollowRequest } from "@/lib/follows";

export function useIncomingFollowRequests(): FollowRequest[] {
  const { user, status } = useAuth();
  const [requests, setRequests] = useState<FollowRequest[]>([]);

  useEffect(() => {
    if (status !== "authenticated" || !user) {
      setRequests([]);
      return;
    }
    return subscribeIncomingFollowRequests(
      db,
      user.id,
      (next) => setRequests(next),
      () => setRequests([]),
    );
  }, [status, user]);

  return requests;
}
