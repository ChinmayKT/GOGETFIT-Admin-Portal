/**
 * Introductory Videos, as served by /api/admin/intro-videos - their own
 * collection, managed like workouts (archive instead of delete, media on its
 * own endpoints).
 */
import type { Actor, MediaRef } from "./workout";

/** archived = soft-deleted: out of the app, restorable. */
export type IntroVideoStatus = "active" | "archived";

export const INTRO_VIDEO_LIMITS = {
  title: 150,
  subtitle: 200,
  description: 5000,
  note: 2000,
  learnItem: 200,
  learnItems: 12,
  maxPosition: 999,
  maxDurationSeconds: 10800,
} as const;

export interface IntroVideo {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  whatYoullLearn: string[];
  notes: string | null;
  tips: string | null;
  /** Lesson order in the app (1 first). */
  position: number;
  durationSeconds: number | null;
  video: MediaRef | null;
  thumbnail: MediaRef | null;
  hasVideo: boolean;
  status: IntroVideoStatus;
  archivedAt: string | null;
  archivedBy: Actor | null;
  createdBy: Actor | null;
  updatedBy: Actor | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** What the Add/Edit form writes. Media is never in this body. */
export interface IntroVideoInput {
  title: string;
  subtitle: string | null;
  description: string;
  whatYoullLearn: string[];
  notes: string | null;
  tips: string | null;
  position?: number;
  durationSeconds: number | null;
}
