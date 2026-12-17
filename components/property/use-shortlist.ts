"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { track } from "./track";

// The investor's shortlist, kept in this browser's local storage (per user).
// Each save / remove is also sent to the server, so the advisor sees it
// (lib/activity.ts). Production: the shortlist itself lives on the profile too.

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

/** The saved ids, read once (for the assistant, which sends them with a question). */
export function readShortlist(userId: string): string[] {
  try {
    const parsed: unknown = JSON.parse(readRaw(userId));
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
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
      const removing = ids.includes(id);
      const next = removing ? ids.filter((x) => x !== id) : [...ids, id];
      try {
        localStorage.setItem(key(userId), JSON.stringify(next));
      } catch {
        return;
      }
      track(removing ? "unsave" : "save", id);
      listeners.forEach((l) => l());
    },
    [ids, userId],
  );

  return { ids, has: (id: string) => ids.includes(id), toggle };
}
