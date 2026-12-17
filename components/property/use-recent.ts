"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { track } from "./track";

// Recently viewed properties, newest first, kept in this browser (per user).
// Each visit is also sent to the server for the advisor's activity feed (lib/activity.ts).

const MAX = 8;
const key = (userId: string) => `kf_recent_${userId}`;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function readRaw(userId: string) {
  try {
    return localStorage.getItem(key(userId)) ?? "[]";
  } catch {
    return "[]";
  }
}

export function useRecent(userId: string) {
  const raw = useSyncExternalStore(subscribe, () => readRaw(userId), () => "[]");
  return useMemo<string[]>(() => {
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  }, [raw]);
}

/** Put on the property page: records the visit. Renders nothing. */
export function RecordView({ userId, propertyId }: { userId: string; propertyId: string }) {
  useEffect(() => {
    track("view", propertyId);
    try {
      const ids: string[] = JSON.parse(readRaw(userId));
      const next = [propertyId, ...ids.filter((id) => id !== propertyId)].slice(0, MAX);
      localStorage.setItem(key(userId), JSON.stringify(next));
      listeners.forEach((l) => l());
    } catch {
      // storage blocked: recently viewed is a convenience, so fail silently
    }
  }, [userId, propertyId]);
  return null;
}
