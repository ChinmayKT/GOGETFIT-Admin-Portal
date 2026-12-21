# Admin Portal Add Client & Enrollment: Investigation Report

**Date:** 2026-12-21
**Purpose:** Understand the existing Add Client / client enrollment flow before designing multi-person plans (Option B: admin enrolls other members into an already-purchased plan).

**Scope and method:**
- Admin Portal (`New Admin Portal/`) and backend (`GoGETFIT backend/`), as checked out locally.
- Source code was read only. No code or database was changed, and no APIs that write anything were called.
- The Flutter app (`GoGetFit 2.0/`) was **not** inspected. Statements about the app come from the backend endpoints it calls.

**Path conventions:** `portal:` means `New Admin Portal/src/`. `backend:` means `GoGETFIT backend/src/`. Line numbers are from the current working tree.

---

## A. Executive Summary

- Add Client is a 4-step wizard in the portal at `/users/clients/add`: **Client → Enrollment → Payment → Review**. It enrolls a user who **already has an account**. It cannot create one; the "Create New User" button only shows a message pointing the admin to the Users section.
- The admin picks the user, a plan, a coach and optionally a coupon and dates, then records how much money was received. The portal sends one request, `POST /api/admin/enrolled-clients`.
- The backend checks everything again inside **one database transaction**. It then:
  - creates one document in the `enrolledclients` collection, and
  - adds the `client` role to the user.
- There is **no separate "client" record**. A user is a client because an enrollment exists for them.
- There is **no separate payment record or subscription record**. The payment is a block stored inside the enrollment document, and the enrollment itself acts as the subscription.
- **There is no "Add Cash" feature** anywhere in the portal, the backend or the old system, and **no wallet**.
  - "Cash" is just one of four payment methods on the Payment step: `cash`, `upi`, `bank_transfer`, `other`.
  - The amount received may be **₹0**, so a free enrollment is possible today. It is stored as a successful ₹0 payment; there is no separate "complimentary" type.
- Plans already have a **`personsAllowed`** field. Admins can edit it in the plan form, but **no code anywhere uses it to decide who can enroll**.
  - The app's purchase creates **one** enrollment, for the buyer only.
  - Nothing records a "group" or links several enrollments to one purchase.

---

## B. Existing Add Client Flow Diagram (verified)

```mermaid
flowchart TD
  A["Clients list → 'Add Client' button<br/>ClientListPage.tsx:111"] --> B["/users/clients/add<br/>AddClientPage"]
  B --> R["Load reference data in parallel<br/>GET /admin/gogetfit-plans?status=active<br/>GET /admin/coaches?status=active<br/>GET /admin/coupons?status=active"]
  R --> S1["Step 1 Client: search users<br/>GET /admin/users?search=…&status=active&pageSize=8"]
  S1 -->|no match| X["'Create New User' modal:<br/>info only, points the admin to Users<br/>(no API call)"]
  S1 -->|select| S2["Step 2 Enrollment: plan, coach (same level as plan),<br/>enroll date (required), start/end date (optional)"]
  S2 --> S3["Step 3 Payment: optional coupon, method cash/upi/bank_transfer/other,<br/>amount received ≥ 0 (whole rupees), payment date,<br/>reference (required for upi/bank_transfer), notes"]
  S3 --> S4["Step 4 Review → Create Client"]
  S4 --> P["POST /api/admin/enrolled-clients"]
  P --> M["requireAuth + requireRole(admin)<br/>validateManualEnrollment"]
  M --> T["createManualEnrollment (one transaction)"]
  T --> T1["Check user exists and is active"]
  T1 --> T2["Check plan is active and not deleted"]
  T2 --> T3["Check coach and coach's account are active,<br/>and coach level = plan level"]
  T3 --> T4["Check coupon is active today (if given)"]
  T4 --> T5{"start and end<br/>dates given?"}
  T5 -->|yes| T6["Lock member, refuse overlap with another started plan"]
  T5 -->|no| T7
  T6 --> T7["Price = plan base price − coupon discount (rounded down)"]
  T7 --> T8["Use one of the coach's monthly slots"]
  T8 --> W1["Insert enrolledclients doc<br/>source=admin_manual, payment.status='Success'"]
  W1 --> W2["users.roles += 'client' (if missing)"]
  W2 --> OK["201: enrolledClient + pricing"]
  OK --> UI["Success card: View Client / Add Another / Back"]
```

### Step-by-step user journey

1. The admin opens **People → Clients** (`/users/clients`) and clicks **Add Client** (`portal:features/users/ClientListPage.tsx:111`). The short URL `/clients/add` redirects to the same page (`portal:app/router/routes.tsx:101`).
2. The page loads active plans, coaches and coupons, up to 100 of each (`useReferenceData.ts:26-30`). It shows a loading skeleton while they load and a retry screen if any request fails.
3. **Step 1, Client.** The admin types at least 2 characters. After a 250 ms pause the portal searches `GET /admin/users?search=…&status=active&pageSize=8`. The admin then selects a user.
   - If nothing matches, the "Create New User" modal only says to create the user in the Users section first. It makes no API call.
4. **Step 2, Enrollment.**
   - Plan and coach are required. Only coaches whose level matches the plan's level are offered.
   - Enroll date is required.
   - Start and end dates are optional. End date defaults to start + `durationWeeks`×7 days.
5. **Step 3, Payment.**
   - Coupon is optional.
   - Method is one of cash, UPI, bank transfer or other.
   - Amount received is required: a whole number of rupees, 0 or more. It defaults to the price after the coupon.
   - Payment date is required.
   - A reference is required for UPI and bank transfer.
   - Notes are optional.
6. **Step 4, Review.** Each section has an Edit link back to its step. **Create Client** sends the request.
7. **Success screen:** shows plan, coach and amount, with three buttons: View Client (`/users/clients/:userId`), Add Another Client, and Back to Clients.

---

## C. Frontend File Inventory

| File | Component / export | Responsibility | API calls | Key lines |
|---|---|---|---|---|
| `portal:app/router/routes.tsx` | route table | `users/clients`, `users/clients/add`, a `clients/add` redirect, `users/clients/:userId` | – | 98-102 |
| `portal:features/users/ClientListPage.tsx` | `ClientListPage` | Clients list, one row per member, with search and status filter. "Add Client" button | `listEnrolledClients({search, status, groupBy:"user", page, pageSize})` | 42-45, 111 |
| `portal:features/users/addClient/AddClientPage.tsx` | `AddClientPage`, `EnrollmentSummary` | Wizard shell: stepper, footer, submit, success screen, right-hand summary | `createEnrolledClient` | 39-220 (submit 57-69, success 91-135) |
| `portal:features/users/addClient/AddClientSteps.tsx` | `useUserSearch`, `UserStep`, `EnrollmentStep`, `CoachPicker`, `PaymentStep`, `PaymentSummary`, `ReviewStep` | The four step screens | `listAdminUsers({search, status:"active", pageSize:8})` | search 51-86, UserStep 88-168, EnrollmentStep 184, CoachPicker 242, PaymentStep 331, ReviewStep 451 |
| `portal:features/users/addClient/draft.ts` | `Draft`, `emptyDraft`, `update`, `pricing`, `validateStep`, `isStepValid`, `toPayload` | Form state, defaults, validation, price preview, request body | – | methods 15-23, end date 58-62, coach-level rule 82-83, pricing 90-96, validation 126-162, request body 170-185 |
| `portal:features/users/addClient/useReferenceData.ts` | `useReferenceData` | Loads active plans, coaches and coupons | `listGogetfitPlans`, `listCoaches`, `listCoupons` | 14-50 |
| `portal:api/enrolledClients.ts` | `listEnrolledClients`, `getEnrolledClient`, `createEnrolledClient`, types | HTTP client for enrollments | `GET/POST /admin/enrolled-clients`, `GET /admin/enrolled-clients/:id` | 149, 158, 166 |
| `portal:api/adminUsers.ts` | `listAdminUsers` | User list and search with `search`, `role` and `status` filters | `GET /admin/users` | 7, 19 |

- **State management:** plain React `useState` inside `AddClientPage`. There is no global store, and the form is not saved anywhere until submit.
- **Validation:** done on the client in `draft.ts`, then done again by the server, which is the source of truth for price, discount and status.
- **Flow type:** multi-step (4 steps). A later step can only be opened once every earlier step is valid (`AddClientPage.tsx:55`).

---

## D. Backend File Inventory

| File:line | Kind | Responsibility |
|---|---|---|
| `backend:routes/index.js` | routes | Mounts `/auth`, `/users`, `/admin`, … under `/api` |
| `backend:routes/admin.routes.js:122` | middleware | `router.use(requireAuth, requireRole(ROLE_ADMIN))` applies to every admin route |
| `backend:routes/admin.routes.js:139-157` | routes | Admin users: `GET /users`, `POST /users`, `GET /users/search`, `GET /users/:id`, `PATCH /users/:id`, … |
| `backend:routes/admin.routes.js:201-203` | routes | `GET /enrolled-clients`, `POST /enrolled-clients`, `GET /enrolled-clients/:id` |
| `backend:routes/user.routes.js:90-107` | routes | Member cart, quote, **purchase** (`POST /users/me/cart/:cartItemId/purchase`, line 95), `/me/enrollments`, `/me/coach`, `/me/plan-status` |
| `backend:routes/auth.routes.js` | routes | `POST /auth/request-otp`, `POST /auth/verify-otp`, `POST /auth/admin/login` |
| `backend:middleware/auth.middleware.js:55` | middleware | `requireRole(...roles)` |
| `backend:controllers/enrolled-client.controller.js:10, 33, 50-58` | controller | List, detail, and `postEnrolledClient`. `createdBy` comes from `req.user._id`, never from the request body |
| `backend:validators/enrolled-client.validator.js:113-153` | validator | `validateManualEnrollment`: rejects unknown fields, so prices, discounts and statuses can't be sent; checks ids, `YYYY-MM-DD` dates, end ≥ start, method, amount and reference |
| `backend:services/enrolled-client.service.js:382-385` | service | `priceAfterCoupon`: discount rounded down to whole rupees |
| `backend:services/enrolled-client.service.js:403-535` | service | `createManualEnrollmentImpl`: the Add Client transaction |
| `backend:services/enrolled-client.service.js:538` | service | `createManualEnrollment = traced(..., { event: 'ADMIN_ENROLLMENT_CREATE' })` |
| `backend:services/coach-capacity.service.js:157, 180` | service | `prepareBooking` and `consumeSlot` (coach monthly slots) |
| `backend:services/plan-lifecycle.service.js:36` | service | `planAccessOf`: decides whether a member's plan features are unlocked |
| `backend:services/plan-lifecycle.service.js:182, 191, 369` | service | `ensureMemberLock`, `lockMemberPlans`, `assertNoOverlappingPlan` |
| `backend:services/plan-lifecycle.service.js:237-389` | service | `startPlanForCoach`: coach Start, which sets the dates |
| `backend:services/cart.service.js:269-399` | service | `purchaseCartItemImpl`: app purchase, the second path that creates enrollments |
| `backend:services/admin.service.js:86-111` | service | `buildUserFilter`: user search |
| `backend:services/admin.service.js:160-259` | service | `createUserByAdmin`: admin creates a normal user; refuses an existing phone |
| `backend:services/auth.service.js:102-131` | service | `verifyOtpAndLogin`: creates the user on first OTP login |
| `backend:utils/phone.js:122-130` | util | `normalizePhone` |
| `backend:services/finance-revenue.service.js` | service | Revenue reports, which read `enrolledclients.payment` |
| `backend:services/dashboard-analytics.service.js` | service | Dashboard client, enrollment and revenue figures |
| `backend:models/enrolled-client.model.js` | model | `enrolledclients` schema (160-240), indexes (247-278), lifecycle and status rules (294-351) |
| `backend:models/gogetfit-plan.model.js:92` | model | `personsAllowed` |
| `backend:models/user.model.js` | model | `phone.normalized` is unique (196), `roles` (164), `status` (172) |
| `backend:logging/engine.js`, `backend:logging/instrument.js` | logging | `traced()` records start, completion and failure of operations to daily JSON log files |

---

## E. API Documentation

### E.1 `POST /api/admin/enrolled-clients`: Add Client

- **Auth:** `requireAuth` plus `requireRole('admin')` (admin.routes.js:122)
- **Validation:** `validateManualEnrollment` (validator line 113)
- **Controller:** `postEnrolledClient` (controller line 50)
- **Service:** `createManualEnrollment` (service line 403 / 538)
- **Collections:** reads `users`, `gogetfitplans`, `coaches`, `coupons`, `coachmonthlycapacities`, `enrolledclients`. Writes `enrolledclients` (insert), `users.roles` (update), `coachmonthlycapacities` (counter increment), and a member-lock document.

**Request** (any other field returns 400):
```jsonc
{
  "userId": "<ObjectId>",          // required
  "planId": "<ObjectId>",          // required
  "coachId": "<ObjectId>",         // required
  "couponId": "<ObjectId>|null",   // optional
  "enrollDate": "YYYY-MM-DD",      // required
  "startDate": "YYYY-MM-DD|null",  // optional
  "endDate": "YYYY-MM-DD|null",    // optional, must be ≥ startDate
  "payment": {                     // required
    "method": "cash|upi|bank_transfer|other",
    "amount": 0,                   // whole number of rupees, 0 or more
    "paymentDate": "YYYY-MM-DD",   // required
    "referenceId": "string|null",  // required for upi and bank_transfer
    "notes": "string|null"
  }
}
```

**Response 201:**
```jsonc
{
  "success": true,
  "data": {
    "enrolledClient": { /* EnrolledClientRow: id, status, isCurrent, client, coach, plan, coupon, amount, paymentStatus, dates, source, paymentMethod, paymentReference, ... */ },
    "pricing": { "originalAmount": 0, "discountPercent": 0, "discountAmount": 0, "finalAmount": 0, "amountReceived": 0, "difference": 0 }
  }
}
```

**Errors:**
- `USER_NOT_FOUND`, `USER_INACTIVE`
- `GOGETFIT_PLAN_NOT_FOUND`, `GOGETFIT_PLAN_INACTIVE`
- `COACH_NOT_FOUND`, `COACH_INACTIVE` (the coach or the coach's user account)
- `PLAN_NOT_OFFERED_BY_COACH`
- `COUPON_NOT_FOUND`, `COUPON_INACTIVE`
- Overlapping plan, when dates are given
- Coach has no monthly slots left
- `VALIDATION_ERROR`

**What else it changes:**
- Adds `client` to `users.roles` if missing.
- Uses one of the coach's monthly slots.
- Writes the `ADMIN_ENROLLMENT_CREATE_*` log entries.
- Sends **no notifications**.

### E.2 Other endpoints involved

| Method and path | Auth | Purpose / notes |
|---|---|---|
| `GET /api/admin/enrolled-clients` | admin | Query params: `search`, `status` (active / inactive / not_started / stopped / deleted), `userId`, `coachId`, `planId`, `couponId`, `groupBy=user`, `page`, `pageSize` (max 100), `sortKey`, `sortDir`. Search covers `payment.transactionId`, member name and member phone. Response: `{ enrolledClients[], pagination }` |
| `GET /api/admin/enrolled-clients/:id` | admin | `{ enrolledClient }` |
| `GET /api/admin/users` | admin | Query params: `search`, `role` (user / client / coach / admin), `status` (active / inactive / blocked), `page`, `pageSize`. Search covers name, email, `phone.normalized` / `raw` / `formatted`, phone digits only, and city |
| `GET /api/admin/users/search?phone=` | admin | Exact phone lookup, used when creating a coach |
| `GET /api/admin/users/:id` | admin | User detail |
| `POST /api/admin/users` | admin | Admin creates a **normal** user: roles `['user']`, no OTP. Refuses an existing phone with `PHONE_ALREADY_REGISTERED` |
| `GET /api/admin/gogetfit-plans?status=active` | admin | Plans, including `personsAllowed`, `durationWeeks`, `coachLevel`, `pricing.basePrice` |
| `GET /api/admin/coaches?status=active` | admin | Coaches, including `profile.level` and `profile.monthlySlots` |
| `GET /api/admin/coupons?status=active` | admin | Coupons, including `discount.value` (%), `validFrom`, `validTo` |
| `POST /api/users/me/cart/:cartItemId/purchase` | member | App purchase: one enrollment for the buyer |
| `POST /api/auth/request-otp`, `POST /api/auth/verify-otp` | public | Registration and login |
| `GET /api/users/me/plan-status`, `/me/enrollments`, `/me/coach` | member | What the app reads after enrollment |

---

## F. Database Architecture

```mermaid
erDiagram
  users ||--o{ enrolledclients : "userId"
  gogetfitplans ||--o{ enrolledclients : "planId"
  coaches ||--o{ enrolledclients : "coachId (nullable)"
  coupons |o--o{ enrolledclients : "couponId"
  users ||--o| coaches : "coaches.userId"
  coaches ||--o{ coachmonthlycapacities : "coachId + month"
  enrolledclients ||--o{ dietplans : "enrollmentId"
  enrolledclients ||--o{ workoutplans : "enrollmentId"
  enrolledclients ||--o{ questionnaires : "enrollmentId"
  enrolledclients ||--o{ bodymetrics : "enrollmentId"
  users ||--o| gogetfitcoins : "clientId"
  users ||--o{ cartitems : "userId"
  users {
    string phone_normalized "unique"
    string_array roles "user, client, coach, admin"
    string status "active, inactive, blocked"
  }
  gogetfitplans {
    string planType
    string coachLevel
    number durationWeeks
    number personsAllowed "not enforced anywhere"
    object pricing "basePrice"
    string status
  }
  enrolledclients {
    ObjectId userId
    ObjectId planId
    ObjectId coachId
    ObjectId couponId
    ObjectId ambassadorCouponId
    date enrollDate
    date startDate
    date endDate
    bool hasStarted
    date startedAt
    date stoppedAt
    bool isDeleted
    object payment "embedded"
    string source "admin_manual or absent"
    string capacityAccountingMonth
    ObjectId createdBy
  }
```

### `enrolledclients.payment` (embedded block, `backend:models/enrolled-client.model.js:38-99`)

| Field | Manual (Add Client) | App purchase |
|---|---|---|
| `transactionId` | none (not required when `source=admin_manual`) | the app's `paymentReference` |
| `amount` | what the admin entered as received | price after coupon or coins |
| `originalAmount`, `discountPercent` | plan base price, coupon % | same |
| `coinsRedeemed` | – | coins spent, if any |
| `status` | `'Success'` (always) | `'Success'` (always) |
| `paidAt` | payment date | purchase time |
| `referenceId` | receipt / UTR / bank reference | – |
| `method` | cash / upi / bank_transfer / other | optional |
| `notes` | admin note | – |
| `description` | "Manual enrollment created by admin" | "Member purchase from the app" |

Indexes: `{userId, enrollDate}`, `{coachId, enrollDate}`, `{coachId, capacityAccountingMonth, enrollDate}`, `{planId}`, `{endDate}`, `{payment.transactionId}`, plus a unique index on the legacy migration id. **There is no unique index that prevents duplicate enrollments for the same user and plan.**

---

## G. Existing Enrollment Logic

### G.1 How a user is registered

- **Collection:** `users`. A user is identified by `_id` and by `phone.normalized`, which is unique (index `uniq_phone_normalized`, user.model.js:196). Each phone number can have only one account.
- **Normalization:** `normalizePhone` (`backend:utils/phone.js:122`) uses `parsePhone`, with an optional country code. It falls back to an older rule (strip non-digits, …) for numbers `parsePhone` rejects. Numbers are stored like `918123260930`.
- **OTP login** (`backend:services/auth.service.js:102-131`):
  1. Resolve and normalize the phone.
  2. `verifyOtp`.
  3. Find the user by phone.
  4. If none exists: refuse when `env.allowNewRegistrations` is false; otherwise `createOrFindUser`, which creates the user.
  5. Open a session.
  6. Return the token and `isNewUser`.
  - New users get roles `['user']` (model default) and status `active`.
- **OTP delivery:** `OTP_DELIVERY` is `log` (default) or `whatsapp` through Twilio (`backend:config/env.js:60-64, 165`). The WhatsApp provider (`backend:services/otp-providers/`) is **uncommitted work in progress** in the backend repo.
- **Registration does not create a client or an enrollment.**

### G.2 How a registered user becomes a client

There are exactly **two code paths** that create an enrollment:

| | Add Client (admin) | App purchase (member) |
|---|---|---|
| Code | `enrolled-client.service.js:403-535` | `cart.service.js:269-399` |
| Who | admin, on behalf of any active user | the member, for themselves |
| Price | plan base price − coupon | plan base price − coupon, or minus coins |
| Payment | admin enters method and amount (≥ 0) | `paymentReference` from the app, **not verified** |
| Dates | optional; given dates set `hasStarted=true` | always none; the coach must press Start |
| Overlap check | only when dates are given | at coach Start |
| Coach slot | used | used |
| `source` | `'admin_manual'` | absent |
| Role | adds `client` | adds `client` |
| Other writes | – | deletes the cart item, spends coins, records the ambassador referral |

Both run in a single MongoDB transaction, so if any step fails nothing is written. Users must be `active`.

> Note: the comment at `enrolled-client.service.js:392-393` says user roles are "left alone". That is **out of date**: lines 510-516 add the `client` role.

### G.3 Dates, status and access

- **Status is calculated when read, never stored** (`enrollmentLifecycle`, model lines 294-301, using India calendar days with the end day included):
  - `deleted` if `isDeleted`
  - `stopped` if `stoppedAt`
  - `not_started` if there is no `hasStarted`, start date or end date
  - `scheduled` if today is before the start day
  - `active` if today is between the start and end days
  - `completed` after the end day
- **Admin list labels** (`enrollmentStatus`, lines 344-351): scheduled shows as `active` and completed shows as `inactive` ("Expired").
- **Coach Start** (`plan-lifecycle.service.js:237-282`):
  - requires an active diet plan and an active workout plan for the enrollment, and a plan duration;
  - sets first day = tomorrow and last day = first day + weeks×7 − 1;
  - refuses if another plan is still running.
- **Access** (`planAccessOf`, `plan-lifecycle.service.js:36-66`):
  - Looks at enrollments with `hasStarted=true` that aren't deleted.
  - The plan is unlocked when one is `active`, or `scheduled` with the coach's Start already pressed.
  - Unlocking controls the food log, daily update and diet plan view.
  - The app reads it through `GET /users/me/plan-status`.
- **Renewals:** there is no renewal mechanism. A renewal is just another purchase, which creates another enrollment. Revenue reports call a member's 2nd and later paid purchases "Renewals".
- **An admin enrollment with dates** gets `hasStarted=true` but `startedAt=null`. It unlocks access on its start day, not earlier.

---

## H. Add Cash / Payment Analysis

| Concept | Exists? | Evidence | Linked to |
|---|---|---|---|
| **"Add Cash" feature** | **No.** No code matches "add cash", `addCash` or "wallet top-up" in the portal, backend or old system | repo-wide search | – |
| **Wallet balance** | **No.** The closest thing is GoGetFit Coins (`gogetfitcoins`, 1 coin = ₹1), which only the app purchase can spend | `cart.service.js:132-140, 312-320` | app purchase only |
| **Cash payment** | One of 4 methods on a manual enrollment | model `PAYMENT_METHODS` line 14; validator line 136 | the enrollment's payment block |
| **Payment transaction** | No separate collection. Stored in `enrolledclients.payment` because the old system had one payment per enrollment | model lines 33-37 | the same document |
| **Payment status** | Always `'Success'`. No pending, failed or refunded states are ever written | service line 488; cart line 350 | revenue counting |
| **Plan assignment** | The same insert as the payment | service lines 469-505 | always together with the payment |
| **Plan activation** | **Separate** from payment: by admin-set dates or the coach's Start | section G.3 | coach Start / dates |
| **Free enrollment** | Possible only as a **₹0 manual payment** (amount ≥ 0, any method, method `other` allowed with no reference). No flag marks it as free | validator line 139 | stored as `Success` ₹0 |
| **Payment required for enrollment?** | Yes. The `payment` block is required (validator line 131), but the amount may be 0 | | |
| **Payment verification** | Manual: trusts the admin. App: the code says "NOT PROOF OF PAYMENT … nothing here verifies it" | `cart.service.js` doc comment above line 269 | |

**Summary:**
- Connected: payment record, plan assignment and enrollment are one insert.
- Separate: plan activation, which happens later through dates or the coach's Start.
- Doesn't exist: wallet and complimentary enrollment.

---

## I. Existing Flow vs Future Requirement

| Current behavior | Future requirement | Gap |
|---|---|---|
| Each enrollment is its own purchase with its own payment block | Extra members use a slot from the buyer's purchase, with no payment of their own | **Nothing links** a member's enrollment to another enrollment or purchase |
| `personsAllowed` is stored, validated (1…MAX_PERSONS) and editable, but never used | Limits how many people one purchase covers | No count of seats used versus allowed, and no check against it |
| App purchase enrolls the buyer only | Buyer is enrolled automatically | Already true for the buyer. Nothing is reserved for the other seats |
| Add Client requires a payment block (method, amount, date) | No separate payment | A ₹0 payment works technically, but is recorded as a successful ₹0 purchase |
| Add Client searches all active users | Find the specific people who registered for this purchase | Search exists. **Nothing ties a registered person to a purchase** (no invite, no reserved phone numbers) |
| Admin chooses plan, coach, coupon and price on every Add Client | Seat inherits the purchase's plan (and possibly coach) and price | The wizard lets the admin choose freely; it doesn't inherit from a parent purchase |
| Coach level must match plan level; each enrollment uses a coach monthly slot | Unknown whether a group shares one coach | Each seat would use one coach slot; fails when the coach has none left |
| Revenue counts every non-deleted `Success` payment as a purchase | Seat members should not count as new purchases | A ₹0 row adds no money but counts as a purchase: it becomes the member's first purchase, so their later real purchase is classified as a "Renewal" |
| Dashboard counts distinct `userId`s in enrollments as clients | Seat members are clients | Already true. Seat members would be counted as clients |
| `createdBy` is the admin; logged as `ADMIN_ENROLLMENT_CREATE` | Know which admin used which seat from which purchase | Who created it is recorded. Nothing records the seat or its parent purchase |
| Each enrollment has its own dates, set by the admin or by its own coach Start | The group's access is tied to the original purchase | Dates aren't shared; each member's plan runs on its own schedule |
| Overlap check only runs when dates are given (or at coach Start) | One plan at a time per member | An undated seat can be created while the member already has an active plan |
| `source` enum allows only `'admin_manual'` | A seat may need its own source | The enum blocks any new value |

---

## J. Reusability Analysis (evidence only)

### Can be reused as is
- **User search:** `GET /api/admin/users?search=&status=active` (name, email, phone in any format) and `GET /api/admin/users/search?phone=` (exact).
- **Portal user picker:** `UserStep` and `useUserSearch` (`AddClientSteps.tsx:51-168`).
- **Admin-only route guard** (`admin.routes.js:122`), `createdBy`/`updatedBy` from the token, and `traced` event logging.
- **Transaction checks:** user active, plan active, coach active and same level, member lock, overlap check, coach slot, insert, `client` role (`enrolled-client.service.js:403-535`).
- **Plan access and coach Start:** `planAccessOf`, `startPlanForCoach` and `enrollmentLifecycle` work on any enrollment document, whatever created it.
- **`personsAllowed`:** already in the plan model, validator and the portal's plan form and view (`GogetfitPlanFormPage.tsx`, `GogetfitPlanViewPage.tsx:108`).
- **Clients list** (`ClientListPage` with `groupBy=user`): new seat enrollments would appear there automatically.

### Would need changes for the requirement (as found)
- **Payment requirement:** Add Client's Payment step (`AddClientSteps.tsx:331`, `draft.ts:143-151`) and the validator's required `payment` block (validator line 130-151).
- **Revenue and dashboard counting:** both treat every successful enrollment as a purchase (`finance-revenue.service.js:93, 137, 195, 276`; `dashboard-analytics.service.js:16-22`).
- **`source` enum** (model line 233).
- **Linking:** there is no field for a parent enrollment or purchase.

---

## K. Risks and Dependencies

| Risk | Evidence | Notes |
|---|---|---|
| **Duplicate enrollments** | Repeat purchases are allowed on purpose (service comment line 396-397); no unique user+plan index | Nothing stops one person from being enrolled twice for the same purchase |
| **Duplicate client records** | No client collection; `client` is a role added only if missing | Low risk: roles don't duplicate, enrollments can |
| **Misleading payment records** | Payment always `'Success'`; ₹0 allowed | A ₹0 workaround produces rows that look like real purchases |
| **Revenue reporting** | Purchase classification (`finance-revenue.service.js:40-57`) | A ₹0 seat shifts the member's later purchases into "Renewals"; the payment count goes up |
| **Unverified app payments** | `cart.service.js` "NOT PROOF OF PAYMENT" | Whatever "parent purchase" a seat relies on is itself unverified today |
| **Expiry inconsistency** | Each enrollment gets its own dates (coach Start = tomorrow + weeks) | Group members started on different days end on different days |
| **Existing active plan conflicts** | Overlap check only with dates (service line 455-458) or at coach Start | An undated seat for someone with an active plan is accepted and fails later at Start |
| **User identity** | Unique `phone.normalized`; non-active users refused | Someone with two numbers has two accounts; blocked or inactive accounts can't be enrolled |
| **Permissions** | Backend has a single `admin` role (`requireRole(ROLE_ADMIN)`); the portal's roles and permissions screens use mock data (`portal:mock/system/roles`) | Every admin can enrol anyone; no separate permission for enrolling or payments |
| **Audit** | No audit-log collection. Daily rotating JSON log files `gogetfit-YYYY-MM-DD.log` (`logging/engine.js:17-65`) plus `createdBy`/`updatedBy`. The portal's Audit Logs page uses mock data | Seat use is only traceable through the log files and `createdBy` |
| **Concurrency** | Transaction plus member lock plus coach slot counter cover overlap and capacity | **No mechanism counts used seats**, so two admins could use the last seat at the same moment |
| **Coach capacity** | `consumeSlot` on every enrollment (`coach-capacity.service.js:180-191`) | Seat enrollments use coach slots and fail with "no monthly slots left" |

---

## L. Answers to the Specific Questions

1. **Can an already-registered GoGetFit user be enrolled as a client using the existing Admin Portal?**
   **Yes.** Add Client only works with existing users whose status is `active` (`enrolled-client.service.js:421-423`).

2. **Can an existing user be assigned a plan without creating a new user account?**
   **Yes.** Add Client never creates an account. The "Create New User" modal only gives information.

3. **Can a plan be assigned without collecting additional cash?**
   **Technically yes**: enter amount `0` (validator line 139). A payment block is still required, and it is recorded as `payment.status='Success'` with `amount=0`.

4. **Is there an existing complimentary enrollment mechanism?**
   **No.** There is no free type, flag, `source` value or permission for it. The only option is a ₹0 manual payment.

5. **Can the existing Add Client flow be reused for the multi-person plan requirement?**
   **Partly.** User search, the checks, coach slots, the transaction, plan access and coach Start all work on any enrollment. What's missing:
   - a link between a seat and the original purchase,
   - a count of seats against `personsAllowed`,
   - a payment step and revenue counting that don't assume every enrollment is a new purchase.

6. **What is the smallest existing flow that could be modified?**
   `POST /api/admin/enrolled-clients`:
   - backend: `validateManualEnrollment` (validator line 113) and `createManualEnrollmentImpl` (service line 403);
   - portal: the Add Client Payment step (`AddClientSteps.tsx:331`, `draft.ts:143-151, 170-185`).

7. **Which backend services must be investigated further before implementation?**
   - `cart.service.js` (`purchaseCartItemImpl`): how the buyer's enrollment would become the parent; payment verification
   - `finance-revenue.service.js` and `dashboard-analytics.service.js`: how seat enrollments should be counted
   - `coach-capacity.service.js`: whether seats use coach slots
   - `plan-lifecycle.service.js`: start dates, overlap, and whether group members share dates
   - `member-enrollment.service.js`: what the app shows for a seat enrollment
   - The Flutter app (`GoGetFit 2.0/lib`): **Not verified**, the app was not inspected

8. **What is the main technical blocker?**
   The data model has **no way to say "this enrollment belongs to that purchase"**. `personsAllowed` exists but nothing enforces it, so there's nothing to count seats against or link them to. A secondary issue is that every enrollment is treated as a successful paid purchase, which affects revenue and renewal reporting.

### Not verified (and why)

| Item | Why |
|---|---|
| Flutter app behavior after enrollment | App source not inspected; only the backend's member endpoints were read |
| Live data, e.g. how many plans have `personsAllowed > 1` | No database queries were run, per the investigation rules |
| WhatsApp OTP in production | The provider code is uncommitted in the backend repo; deployed configuration not checked |
| Notifications on enrollment | None found in either enrollment path (no notification or messaging calls in `enrolled-client.service.js` or `cart.service.js`). Push notifications from elsewhere were not traced |
