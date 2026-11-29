/** CALLBACK REQUESTS - a member asked GOGETFIT to call them about their cart (/api/admin/call-requests). */

export type PreferredTime = "FIRST_HALF" | "SECOND_HALF" | "EVENING";
export type CallStatus = "NOT_DONE" | "DONE";

export interface CallRequestAdminRef {
  id: string;
  name: string | null;
}

/** A cart item as the backend snapshotted it when the request was made. */
export interface CallRequestProduct {
  productId: string;
  cartItemId: string;
  productName: string;
  coachName: string | null;
  image: string | null;
  duration: string | null;
  price: number | null;
  quantity: number;
}

export interface CallRequestHistoryEntry {
  comments: string;
  completedAt: string;
  completedBy: CallRequestAdminRef | null;
  reopenedAt: string;
  reopenedBy: CallRequestAdminRef | null;
}

export interface CallRequest {
  id: string;
  userId: string;
  customerName: string;
  /** The registered number with its country code, e.g. "+919876543210". */
  phoneNumber: string;
  products: CallRequestProduct[];
  preferredTime: PreferredTime;
  callStatus: CallStatus;
  /** Kept after a reopen, so the last comment stays visible. */
  comments: string | null;
  requestedAt: string;
  completedAt: string | null;
  completedBy: CallRequestAdminRef | null;
  history: CallRequestHistoryEntry[];
  updatedAt: string;
}

/** Counts over ALL requests, not the filtered page. */
export interface CallRequestSummary {
  total: number;
  notDone: number;
  done: number;
}

export const PREFERRED_TIMES: Record<PreferredTime, { label: string; range: string }> = {
  FIRST_HALF: { label: "First Half", range: "9:00 AM - 12:00 PM" },
  SECOND_HALF: { label: "Second Half", range: "12:00 PM - 5:00 PM" },
  EVENING: { label: "Evening", range: "5:00 PM - 8:00 PM" },
};

/** The server enforces the same limit (trimmed, 1..500). */
export const CALL_COMMENT_MAX = 500;
