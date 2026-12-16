"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// The investor's shortlist, kept in this browser's local storage (per user).
// Production: saved to the investor's profile so it follows them across devices
// and their advisor can see it.

const key = (userId: string) => `kf_shortlist_${userId}`;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readRaw(userId: string) {
  try {
    return localStorage.getItem(key(userId)) ?? "[]";
  } catch {
    return "[]"; // storage blocked (e.g. strict privacy mode)
  }
}

export function useShortlist(userId: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(userId),
    () => "[]",
  );
  const ids = useMemo<string[]>(() => {
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, [raw]);

  const toggle = useCallback(
    (id: string) => {
      const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
      try {
        localStorage.setItem(key(userId), JSON.stringify(next));
      } catch {
        return;
      }
      listeners.forEach((l) => l());
    },
    [ids, userId],
  );

  return { ids, has: (id: string) => ids.includes(id), toggle };
}
