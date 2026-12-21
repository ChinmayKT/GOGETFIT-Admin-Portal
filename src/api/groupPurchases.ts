import { apiRequest } from "./client";

/**
 * Multi-member (group) plans: assigning the other members to a purchase that
 * already paid for them. The group's size, the plan, the coach and who can join
 * are all decided by the server; the portal sends only the chosen user ids.
 */

export interface GroupPerson {
  id: string;
  name: string | null;
  phone: string | null;
  profilePicture: string | null;
}

export interface GroupMember extends GroupPerson {
  enrollmentId: string;
  /** The purchaser is Member 1. */
  memberNumber: number;
}

export interface GroupPurchase {
  id: string;
  owner: GroupPerson;
  coach: { id: string; name: string | null; level: string | null } | null;
  plan: { id: string; name: string | null; durationWeeks: number | null } | null;
  paymentReference: string | null;
  paymentStatus: string | null;
  enrollDate: string | null;
  startDate: string | null;
  endDate: string | null;
  /** Fixed at purchase; the purchaser is included in all three counts. */
  totalMembers: number;
  assignedMembers: number;
  remaining: number;
  assignmentStatus: "not_assigned" | "partially_assigned" | "fully_assigned";
  members: GroupMember[];
}

export interface GroupCandidate extends GroupPerson {
  eligible: boolean;
  /** Why they cannot join, ready to show; null when they can. */
  reasonMessage: string | null;
}

export interface CandidateSearch {
  candidates: GroupCandidate[];
  /** More people match than are listed. */
  hasMore: boolean;
  /** The number searched for, when it is complete and nobody is registered with it. */
  unregisteredPhone: string | null;
}

const BASE = "/admin/group-purchases";
const query = (search: string) => `?search=${encodeURIComponent(search)}`;

export const searchGroupPurchases = (search: string) =>
  apiRequest<{ groupPurchases: GroupPurchase[]; hasMore: boolean }>(`${BASE}${query(search)}`);

export const getGroupPurchase = async (id: string) =>
  (await apiRequest<{ groupPurchase: GroupPurchase }>(`${BASE}/${id}`)).groupPurchase;

export const searchGroupCandidates = (purchaseId: string, search: string) =>
  apiRequest<CandidateSearch>(`${BASE}/${purchaseId}/candidates${query(search)}`);

/** All of the members, or none. Repeating a `requestId` never adds anyone twice. */
export const assignGroupMembers = (purchaseId: string, userIds: string[], requestId: string) =>
  apiRequest<{ groupPurchase: GroupPurchase; assignedNow: number }>(`${BASE}/${purchaseId}/members`, {
    method: "POST",
    body: { userIds, requestId },
  });
