# Reviews — end-to-end flows

Human-readable reference for how the reviews feature works today: product rules, customer identity, APIs, UI surfaces, and data shapes. Use this for onboarding and AI context.

**Related docs**

| Doc                                                    | Use when                                  |
| ------------------------------------------------------ | ----------------------------------------- |
| [DATABASE.md](./DATABASE.md)                           | Schema, RLS, tokens, SQL examples         |
| [SERVER.md](./SERVER.md)                               | Server modules and loading strategy       |
| [GOOGLE_REVIEWS.md](./GOOGLE_REVIEWS.md)               | Google connect, pull, import, display     |
| [REVIEW_INVITES_TABLE.md](./REVIEW_INVITES_TABLE.md)   | `review_invites` columns                  |
| [REVIEWS_TABLE.md](./REVIEWS_TABLE.md)                 | `reviews` columns                         |
| [Appointment hub](../../appointment-hub/docs/FLOWS.md) | Hub review card and submit on `/a/{code}` |

---

## Overview

Reviews are **invite-only**. There is no owner-shareable review URL. After a **completed** V2 availability booking, persist mints a review invite when eligible. Completion email and SMS send the **appointment hub** `/a/{code}`, where the customer can leave a ServiceLink review. The standalone page `/review/[token]` still works. The owner sees reviews in the dashboard inbox and can reply. Visible reviews appear on the public business profile.

Hub review submit: `POST /api/public/appointment-hub/review`. Docs: [`src/features/appointment-hub/docs/FLOWS.md`](../../appointment-hub/docs/FLOWS.md).

```mermaid
sequenceDiagram
  participant Owner
  participant App
  participant DB
  participant Email
  participant Customer

  Owner->>App: Mark booking complete
  App->>DB: PATCH booking status = completed
  App->>DB: createReviewInviteIfEligible
  alt eligible
    App->>DB: INSERT review_invites (pending, expires +90d)
    App->>Email: Review invite (Resend)
    Email->>Customer: Link /review/{token}
    Customer->>App: Open link + submit form
    App->>DB: INSERT reviews, UPDATE invite submitted
    Customer->>App: Public profile Reviews tab
    App->>DB: SELECT reviews WHERE is_hidden = false
  end
  Owner->>App: Dashboard /dashboard/reviews
  App->>DB: SELECT reviews (all, incl. hidden)
```

---

## Product rules (v1)

| Rule                                     | Behavior                                                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **One review per customer per business** | At most one public review row per `(business_id, customer_id)`. Repeat completes do not send another invite if they already reviewed. |
| **One invite per booking**               | `review_invites.booking_id` is unique.                                                                                                |
| **No duplicate pending invites**         | At most one `pending` invite per `(business_id, customer_id)`.                                                                        |
| **Email required to invite**             | No customer email → invite skipped (booking can still complete).                                                                      |
| **`customer_id` required to invite**     | Booking must link to a `customers` row (set at booking create).                                                                       |
| **No owner copy/share link**             | Only hashed token in DB; raw token in email URL only.                                                                                 |
| **Owner cannot edit customer text**      | Dashboard can reply and (future) hide; not edit body.                                                                                 |
| **Public profile**                       | Only `reviews` where `is_hidden = false`.                                                                                             |

**Invite eligibility** (server: `createReviewInviteIfEligible`, preview: `reviewInviteEligibility.ts`):

1. A reachable channel: customer **phone** or valid normalized **email** on booking
2. `customer_id` on booking
3. No existing `reviews` row for `(business_id, customer_id)`
4. No existing `pending` invite for `(business_id, customer_id)`
5. No existing invite row for this `booking_id`

Invite creation is **best-effort** on complete — failure does not roll back booking completion. On the `job_completed` path, persist mints the invite record and completion messages send the appointment hub. The standalone `/review/{token}` page still accepts that invite. The legacy PATCH `status: completed` path still delivers the review invite SMS-first with an email fallback.

---

## Customer identity (not email/phone at review time)

“Already reviewed?” is keyed by **`customer_id`**, not by re-checking email or phone on the review page.

When a V2 booking is created, `upsertCustomerForBooking` (`customer-management/server/upsertCustomerForBooking.ts`):

1. Find customer by **normalized phone** (digits) for this business, if phone present
2. Else find by **normalized email** (`lower(trim(email))`)
3. Else insert new `customers` row

That ID is stored on `bookings.customer_id`. Review invites and reviews reference the same ID.

**Dashboard complete modal** uses two flags from `GET /api/availability/bookings`:

| Field                            | Meaning                                                               |
| -------------------------------- | --------------------------------------------------------------------- |
| `customerAlreadyReviewed`        | `reviews` exists for this booking’s `customer_id`                     |
| `willSendReviewInviteOnComplete` | Full server eligibility (phone or email, id, no pending invite, etc.) |

Modal copy: show review-request message when `!customerAlreadyReviewed && (hasPhone || hasEmail)`; simple confirm when customer already reviewed.

---

## Review link lifecycle

| Setting              | Value                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------ |
| Expiry               | **90 days** from invite create (`INVITE_EXPIRY_DAYS` in `createReviewInviteIfEligible.ts`) |
| Auth                 | Possession of email link (raw token in URL); no OTP                                        |
| Uses                 | **One** — after submit, invite `status = submitted`                                        |
| Expired UX           | Public error card: “Link expired”                                                          |
| Already submitted UX | “Already submitted”                                                                        |

Validation: `loadPublicReviewInviteByToken` — hash token, require `status = pending`, `expires_at > now()`.

---

## API routes

| Method  | Path                                            | Auth                   | Purpose                                                                         |
| ------- | ----------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------- |
| `PATCH` | `/api/availability/bookings/[id]`               | Owner                  | `status: completed` → `applyReviewInviteOnBookingCompleted`                     |
| `POST`  | `/api/availability/bookings/[id]/review-invite` | Owner                  | Create invite + send email for a **completed** booking (mobile)                 |
| `GET`   | `/api/availability/bookings`                    | Owner                  | Bookings list incl. `customerAlreadyReviewed`, `willSendReviewInviteOnComplete` |
| `GET`   | `/api/reviews`                                  | Owner                  | Dashboard inbox list (ServiceLink + imported Google)                            |
| `PATCH` | `/api/reviews/[id]`                             | Owner                  | `{ ownerReplyBody }` or `null` to clear reply (ServiceLink rows only)           |
| `POST`  | `/api/reviews/google/connect`                   | Owner                  | Start Google Business OAuth                                                     |
| `GET`   | `/api/reviews/google/callback`                  | Owner                  | OAuth return; store tokens; redirect to Reviews                                 |
| `GET`   | `/api/reviews/google/status`                    | Owner                  | Whether this business has a Google connection (no tokens)                       |
| `POST`  | `/api/reviews/google/sync`                      | Owner                  | Find listing (used by pull; not shown in UI)                                    |
| `POST`  | `/api/reviews/google/pull`                      | Owner                  | Find listing + import Google reviews                                            |
| `POST`  | `/api/public/reviews/submit`                    | Public (token in body) | Customer submit `{ token, rating, body }`                                       |
| `GET`   | `/api/public/profile/[slug]/reviews`            | Public                 | Full visible reviews (lazy tab) + `googleReviews` / `googleSummary`             |

**Pages**

| Route                           | Role                                        |
| ------------------------------- | ------------------------------------------- |
| `/dashboard/reviews`            | Owner inbox                                 |
| `/dashboard/reviews/[reviewId]` | Owner detail (if routed)                    |
| `/review/[token]`               | Customer invite form + success/error        |
| `/[business-slug]`              | Public profile; Reviews tab lazy-loads list |

---

## UI surfaces

### Owner dashboard (`src/features/reviews/dashboard/`)

- **`ReviewsDashboardPage`** — Google connect/pull card, summary card, filter pills (All / Needs reply / Replied), list + inline reply
- **`GET /api/reviews`** via `useDashboardReviews` (merges ServiceLink + `google_reviews`)
- Loads **all** ServiceLink reviews including `is_hidden = true`
- Google rows: `source: 'google'`, no reply UI, excluded from Needs reply
- Reply: `PATCH /api/reviews/[id]` (ServiceLink only)
- Google connect: [GOOGLE_REVIEWS.md](./GOOGLE_REVIEWS.md)

### Public profile (`src/features/business-profile/reviews/`)

- **SSR:** `loadPublicReviewSummary` — ServiceLink ratings only for header + tab visibility
- Tab also opens when imported Google count > 0 (`publicGoogleReviewCount`)
- **Tab click:** `LazyPublicReviewsSection` → `GET /api/public/profile/[slug]/reviews`
- ServiceLink list: **`is_hidden = false`** only. Google list is separate; averages are not mixed.
- Summary: average, count, star breakdown via `deriveReviewsSummary`

### Customer review page (`src/features/reviews/public/`)

- **`PublicReviewPageShell`** — form → success card
- **`POST /api/public/reviews/submit`**
- Copy: `public/copy/publicReviewCopy.ts`

### Email (`src/features/email/review-invite/`)

- Template: dark glass card, gold star, white CTA
- Subject: `How was your visit with {businessName}?`
- Sent via Resend when invite is created (best-effort)

---

## Database tables (summary)

### `review_invites`

Created on booking complete when eligible. Stores **`link_token_hash`** only (SHA-256 hex of raw token).

Key columns: `business_id`, `booking_id`, `customer_id`, `status` (`pending` | `submitted` | `expired` | `cancelled`), `expires_at`, `email_sent_at`.

See [REVIEW_INVITES_TABLE.md](./REVIEW_INVITES_TABLE.md).

### `reviews`

Created on customer submit.

Key columns: `business_id`, `booking_id`, `review_invite_id`, `customer_id`, `rating` (1–5), `body`, `author_display_name`, `is_hidden`, `owner_reply_body`, `owner_replied_at`.

Unique: one review per `(business_id, customer_id)` when `customer_id` is set.

See [REVIEWS_TABLE.md](./REVIEWS_TABLE.md).

### `google_business_connections` / `google_reviews`

Imported Google Business Profile reviews. Separate from `reviews`. Service role only. See [GOOGLE_REVIEWS.md](./GOOGLE_REVIEWS.md).

Full ER diagram and RLS: [DATABASE.md](./DATABASE.md).

---

## Data loading — what we SELECT

### Dashboard — `loadDashboardReviews`

```sql
-- Conceptual
SELECT id, author_display_name, rating, body, created_at,
       owner_reply_body, owner_replied_at, is_hidden
FROM reviews
WHERE business_id = :ownerBusinessId
ORDER BY created_at DESC
LIMIT 100;
```

Maps to **`DashboardReview`** = `PublicProfileReview` + `isHidden`.

### Public profile (full tab) — `loadPublicBusinessReviews`

```sql
SELECT id, author_display_name, rating, body, created_at,
       owner_reply_body, owner_replied_at
FROM reviews
WHERE business_id = :businessId AND is_hidden = false
ORDER BY created_at DESC
LIMIT 50;
```

Plus in-memory **`PublicProfileReviewsSummary`** (average, count, breakdown).

### Public profile (SSR summary) — `loadPublicReviewSummary`

```sql
SELECT rating FROM reviews
WHERE business_id = :businessId AND is_hidden = false
LIMIT 50;
```

No bodies — cheap header/tab gate.

### Booking list — review flags — `loadReviewInviteEligibilityContext`

Batch for all bookings on load:

- `reviews.customer_id` for business → `customerAlreadyReviewed` per booking
- Pending `review_invites` per customer
- Existing invites per `booking_id`
- Composed into `willSendReviewInviteOnComplete` per row

---

## App types (TypeScript)

### `PublicProfileReview` (`types/publicProfile.ts`)

```ts
{
  id: string;
  authorDisplayName: string;
  rating: number;        // 1–5
  body: string;
  createdAt: string;     // ISO
  source?: 'servicelink' | 'google';
  ownerReply?: { body: string; repliedAt: string };
}
```

### `DashboardReview`

`PublicProfileReview & { isHidden: boolean }`

### `PublicProfileReviewsData`

```ts
{
  reviews: PublicProfileReview[];
  summary: PublicProfileReviewsSummary;
  googleReviews?: PublicProfileReview[];
  googleSummary?: PublicProfileReviewsSummary | null;
}
```

### Submit body (`validateSubmitReviewBody`)

```ts
{ token: string; rating: number; body?: string }  // body max 2000 chars
```

---

## Mobile — review invite (SMS-first, email fallback)

> Prefer the **`job_completed` booking action** ([`mobile-booking-actions.md`](../../../../docs/contracts/mobile-booking-actions.md)) — it marks the booking complete **and** sends the one completion notification. This `/review-invite` endpoint is the legacy path where mobile marks the booking complete in Supabase itself.

Mobile updates bookings directly in Supabase. After marking a booking **completed**, call this API when your local eligibility checks pass (same rules as web: a reachable channel — phone **or** email, `customer_id`, no existing review). The server delivers **SMS-first** with an email fallback.

**`POST /api/availability/bookings/{bookingId}/review-invite`**

- **Auth:** Owner session (same JWT as other dashboard APIs)
- **Precondition:** Booking `status = completed` (returns 400 otherwise)
- **Idempotent:** Safe to call if web already sent on PATCH complete — skips with `reason`

**Success — invite delivered**

```json
{
  "success": true,
  "sent": true,
  "skipped": false,
  "channel": "sms",
  "inviteId": "uuid"
}
```

**Success — skipped (not eligible or already invited)**

```json
{
  "success": true,
  "sent": false,
  "skipped": true,
  "reason": "customer_already_reviewed"
}
```

`reason` values: `no_contact_method` | `no_customer_id` | `invite_already_exists` | `customer_already_reviewed` | `pending_invite_exists`

**Success — invite created, delivery failed (best-effort)**

```json
{
  "success": true,
  "sent": false,
  "skipped": false,
  "channel": "none",
  "inviteId": "uuid"
}
```

**Errors:** `401` / `404` / `500` → `{ "success": false, "error": "..." }`

Responses include **`X-Request-ID`** for tracing. Structured logs use prefix **`[review-invite]`** (`reviewInviteRouteLog.ts`).

Server helper: `requestReviewInviteForBooking` in `src/features/reviews/server/`.

**Mobile integration contract (copy to Expo AI):** [docs/contracts/mobile-review-invite-on-complete.md](../../../docs/contracts/mobile-review-invite-on-complete.md)

---

## Environment

| Variable                              | Used for                        |
| ------------------------------------- | ------------------------------- |
| `RESEND_API_KEY`                      | Review invite email (fallback)  |
| SMS provider env (Telnyx, when wired) | Review invite SMS (priority)    |
| `SITE_URL` / `NEXT_PUBLIC_SITE_URL`   | Absolute `/review/{token}` link |

---

## Code map

```
src/features/reviews/
  docs/           ← you are here
  server/         createReviewInviteIfEligible, requestReviewInviteForBooking, submit, public loaders
  dashboard/      owner UI + loadDashboardReviews, PATCH reply
  public/         customer /review UI
  utils/          token hash, summary, API paths
  types/          publicProfile, loadResults

src/features/business-profile/reviews/   public profile tab UI
src/features/email/review-invite/        HTML + plain-text email

src/app/api/reviews/                     owner APIs
src/app/api/public/reviews/submit/       customer submit
src/app/api/public/profile/[slug]/reviews/
src/app/review/[token]/page.tsx
src/app/api/availability/bookings/[id]/  complete → invite hook
```

---

## Not built / deferred

| Item                                                    | Notes                                                 |
| ------------------------------------------------------- | ----------------------------------------------------- |
| Owner resend invite                                     | Manual workaround: contact customer with support      |
| Receipt + review combined message                       | Complete sends the hub link. Review lives on the hub. |
| `is_hidden` toggle in dashboard UI                      | API may support; UI TBD                               |
| Background job to set `review_invites.status = expired` | Expiry enforced at read time via `expires_at`         |
| OTP / code before review                                | Magic link only; likely unnecessary friction          |

---

## Testing (entry points)

| Area               | Tests                                                                             |
| ------------------ | --------------------------------------------------------------------------------- |
| Invite eligibility | `testing/reviewInviteEligibility.test.ts`, `createReviewInviteIfEligible.test.ts` |
| Submit validation  | `testing/validateSubmitReviewBody.test.ts`                                        |
| Email template     | `features/email/testing/reviewInviteTemplate.test.ts`                             |
| Dashboard API      | `dashboard/testing/reviewsRouteGet.test.ts`, `reviewsRoutePatch.test.ts`          |
| Public form        | `public/testing/PublicReviewForm.test.ts`                                         |
| Complete modal     | `availability/booking/testing/availabilityBookingDetailPanelComplete.test.ts`     |
