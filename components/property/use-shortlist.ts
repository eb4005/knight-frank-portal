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

/**
 * Adds or removes deals (the heart buttons and the assistant both use this).
 * Returns true only if the browser really kept the change.
 */
export function setSaved(userId: string, ids: string[], saved: boolean): boolean {
  const before = readShortlist(userId);
  const changed = [...new Set(ids)].filter((id) => before.includes(id) !== saved);
  const next = saved ? [...before, ...changed] : before.filter((id) => !changed.includes(id));
  try {
    localStorage.setItem(key(userId), JSON.stringify(next));
  } catch {
    return false;
  }
  const kept = readShortlist(userId);
  if (ids.some((id) => kept.includes(id) !== saved)) return false;
  changed.forEach((id) => track(saved ? "save" : "unsave", id));
  listeners.forEach((l) => l());
  return true;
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

  const toggle = useCallback((id: string) => void setSaved(userId, [id], !ids.includes(id)), [ids, userId]);

  return { ids, has: (id: string) => ids.includes(id), toggle };
}
