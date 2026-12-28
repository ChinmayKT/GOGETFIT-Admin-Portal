import { apiRequest } from "./client";
import { PAGE_SIZE } from "../constants/pagination";
import type { AdminUser, Pagination } from "../types/admin";
import type {
  CoachImageSlot,
  CoachProfile,
  CoachProfileLevel,
  CoachProfileStatus,
  CoachRecord,
} from "../types/coach";

/**
 * Coach profiles, from the new Node backend. Every call is gated server-side by
 * requireAuth + requireRole("admin").
 */

export interface CoachListParams extends Record<string, unknown> {
  search?: string;
  status?: CoachProfileStatus | "";
  level?: CoachProfileLevel | "";
  page?: number;
  pageSize?: number;
  sortKey?: string;
  sortDir?: "asc" | "desc";
}

const toQuery = (params: Record<string, unknown>): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
};

/** In the { rows, total } shape usePagedQuery expects. */
export async function listCoaches(params: CoachListParams = {}) {
  const data = await apiRequest<{ coaches: CoachRecord[]; pagination: Pagination }>(
    `/admin/coaches${toQuery({ ...params, pageSize: params.pageSize ?? PAGE_SIZE })}`,
  );
  return { rows: data.coaches, total: data.pagination.total, pagination: data.pagination };
}

export async function getCoach(id: string): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>(`/admin/coaches/${id}`);
  return data.coach;
}

export interface UserPhoneSearchResult {
  user: AdminUser;
  /** Set when this user already has a coach profile. */
  coach: { id: string; status: CoachProfileStatus } | null;
}

/**
 * Add Coach step 1. The phone is sent as typed: the backend normalizes it with
 * the same rule the OTP login uses, so there is no second implementation here.
 * A 404 USER_NOT_FOUND means no account holds that number.
 */
export async function searchUserByPhone(phone: string): Promise<UserPhoneSearchResult> {
  return apiRequest<UserPhoneSearchResult>(`/admin/users/search${toQuery({ phone })}`);
}

/**
 * Only coach-owned text fields - never name/phone/email, which belong to the
 * user. Pictures have their own upload endpoints and are not part of this.
 */
export type CoachProfileInput = Omit<
  CoachProfile,
  "transformations" | "monthlySlots" | "profilePicture" | "coverPicture"
> & {
  transformations: number;
  /** Left out to keep a coach with no allocation unlimited. */
  monthlySlots?: number;
};

export async function createCoach(userId: string, profile: CoachProfileInput): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>("/admin/coaches", {
    method: "POST",
    body: { userId, profile },
  });
  return data.coach;
}

/** userId is deliberately not part of an edit: the link is fixed at creation. */
export async function updateCoach(
  id: string,
  patch: { profile?: Partial<CoachProfileInput>; status?: CoachProfileStatus },
): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>(`/admin/coaches/${id}`, {
    method: "PATCH",
    body: patch,
  });
  return data.coach;
}

/** This month's capacity and today's release. Every figure is the backend's own. */
export interface CoachCapacity {
  month: string;
  date: string;
  timezone: string;
  /** Null until an admin sets the coach's Monthly Slots. */
  monthlyCapacity: number | null;
  confirmedBookings: number;
  bookedToday: number;
  firstBatchSize: number;
  nextBatchSize: number;
  status: "available" | "fully_booked" | "not_configured";
  remainingCapacity: number | null;
  currentBatch: number | null;
  releasedToday: number;
  availableSlots: number;
  history: {
    month: string;
    capacity: number;
    confirmedBookings: number;
    changes: { from: number | null; to: number; by: string | null; at: string }[];
  }[];
}

export async function getCoachCapacity(id: string): Promise<CoachCapacity> {
  const data = await apiRequest<{ capacity: CoachCapacity }>(`/admin/coaches/${id}/capacity`);
  return data.capacity;
}

const IMAGE_PATHS: Record<CoachImageSlot, string> = {
  profilePicture: "profile-picture",
  coverPicture: "cover-picture",
};

/** Formats the backend accepts; it re-checks the actual bytes. */
export const COACH_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** Mirrors the backend's MAX_UPLOAD_BYTES default. */
export const COACH_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Uploads one coach picture as the raw request body; returns the updated coach. */
export async function uploadCoachImage(id: string, slot: CoachImageSlot, file: File): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>(`/admin/coaches/${id}/${IMAGE_PATHS[slot]}`, {
    method: "PUT",
    file,
  });
  return data.coach;
}

export async function removeCoachImage(id: string, slot: CoachImageSlot): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>(`/admin/coaches/${id}/${IMAGE_PATHS[slot]}`, {
    method: "DELETE",
  });
  return data.coach;
}

/** Certificate files the backend accepts; it re-checks the actual bytes. */
export const COACH_CERTIFICATE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
/** Mirrors the backend's MAX_UPLOAD_BYTES default. */
export const COACH_CERTIFICATE_MAX_BYTES = 5 * 1024 * 1024;

/** A certification's details. Empty issuer/dates are sent as null (cleared). */
/** What the admin enters for a certification: its name (the file travels separately). */
export interface CoachCertificationDetails {
  name: string;
}

/** Adds a certification: the file is the raw body, its details the query string. */
export async function addCoachCertification(
  id: string,
  details: CoachCertificationDetails,
  file: File,
): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>(
    `/admin/coaches/${id}/certifications${toQuery({ ...details })}`,
    { method: "POST", file },
  );
  return data.coach;
}

/** Edits a certification's details only; its file stays. */
export async function updateCoachCertification(
  id: string,
  certificationId: string,
  details: Partial<CoachCertificationDetails>,
): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>(`/admin/coaches/${id}/certifications/${certificationId}`, {
    method: "PATCH",
    body: details,
  });
  return data.coach;
}

/** Replaces a certification's file; its details stay. */
export async function replaceCoachCertificationFile(id: string, certificationId: string, file: File): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>(`/admin/coaches/${id}/certifications/${certificationId}/file`, {
    method: "PUT",
    file,
  });
  return data.coach;
}

/** Deletes one certification; the others are untouched. */
export async function removeCoachCertification(id: string, certificationId: string): Promise<CoachRecord> {
  const data = await apiRequest<{ coach: CoachRecord }>(`/admin/coaches/${id}/certifications/${certificationId}`, {
    method: "DELETE",
  });
  return data.coach;
}

/** Where one enrollment stands - the backend's own status rule. */
export type CoachEnrollmentStatus = "active" | "inactive" | "not_started" | "stopped" | "deleted";

/** One enrollment with the coach: the member, the plan, the dates and legacy ids. */
export interface CoachEnrollmentRow {
  enrollmentId: string;
  legacyEnrollmentId: number | null;
  coachId: string | null;
  status: CoachEnrollmentStatus;
  hasStarted: boolean;
  enrollDate: string | null;
  startDate: string | null;
  endDate: string | null;
  /**
   * yyyy-mm-dd plan days, once the backend sends them beside the instants
   * (docs/timezone.md). Preferred over the instants when present.
   */
  enrollDay?: string | null;
  startDay?: string | null;
  endDay?: string | null;
  user: { id: string; name: string | null; phone: string | null; email: string | null; legacyUserId: number | null };
  plan: { id: string; name: string | null; legacyPackageId: number | null };
}

export interface CoachClientsSummary {
  /** Every non-deleted enrollment - each coaching cycle counts. */
  totalEnrollments: number;
  /** Distinct people among those enrollments. */
  uniqueClients: number;
  activeClients: number;
  pendingClients: number;
  endedClients?: number;
  attention: number;
}

/**
 * GET /api/admin/coaches/:id/clients - the coach's statistics (the whole
 * coach) and one page of their enrollments, newest first, 25 a page.
 */
export async function getCoachClients(id: string, page = 1) {
  // summary: page 1 only; null on later pages.
  return apiRequest<{ coachId: string; summary: CoachClientsSummary | null; enrollments: CoachEnrollmentRow[]; pagination?: Pagination }>(
    `/admin/coaches/${id}/clients${toQuery({ page, pageSize: PAGE_SIZE })}`,
  );
}
