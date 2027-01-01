# Contract: Mobile — `job_completed` (Complete sheet / Phase 1)

> **Completion messages:** Completion persists fees, payment, invoice, and marks the booking complete. SMS and/or email go out based on available contacts (both when both exist). The customer link prefers the appointment hub `/a/{code}`. If the hub URL cannot be built, it falls back to the receipt `/r/{shortCode}` or `/i/{invoicePublicToken}`. See [`../sms-outbound-paused.md`](../sms-outbound-paused.md) and [`src/features/appointment-hub/docs/FLOWS.md`](../../src/features/appointment-hub/docs/FLOWS.md).

Owner closes out a field job from the **Complete** full-screen sheet: add fees, collect balance, tap **Complete**. This is **cycle 2** of the extended booking lifecycle — payment close-out, invoice, and customer notification.

**Optional prior step:** [`mobile-booking-work-finished.md`](./mobile-booking-work-finished.md) (Done/Skip) — **not required** for completion. Only `on_the_way` remains as an optional progress notification.

**Related:** [`mobile-booking-actions.md`](./mobile-booking-actions.md) (shared actions endpoint), [`mobile-booking-work-finished.md`](./mobile-booking-work-finished.md) (Done/Skip).

**Server handler:** `src/features/availability/booking/server/handleJobCompletedAction.ts`  
**Migration:** [`docs/sql/booking_complete_phase1_migration.sql`](../sql/booking_complete_phase1_migration.sql)

---

## Product summary

After opening **Complete** from a confirmed booking, mobile shows the Complete sheet:

| Step | Mobile UI                                   | Server                                                                               |
| ---- | ------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1    | Line items (service + add-ons)              | From booking row                                                                     |
| 2    | Add fee (label + dollars)                   | `sessionFees[]` in request                                                           |
| 3    | Collect balance (Tap to Pay / Mark as paid) | `sessionPayment` in request                                                          |
| 4    | Tap **Complete**                            | `POST …/actions` `job_completed`                                                     |
| 5    | Success                                     | Booking leaves Next Up; customer gets SMS and/or email with the appointment hub link |

**Golden rule:** DB commit first; SMS/email best-effort second. Notification failure does **not** roll back completion.

**Do not call separately:** Supabase `UPDATE bookings SET status = completed`, `POST …/review-invite`, or per-fee endpoints.

---

## Endpoint

|                  |                                                  |
| ---------------- | ------------------------------------------------ |
| **Method**       | `POST`                                           |
| **Path**         | `/api/availability/bookings/{bookingId}/actions` |
| **Auth**         | `Authorization: Bearer <Supabase access_token>`  |
| **Content-Type** | `application/json`                               |
| **X-Request-ID** | Optional UUID (echoed in server logs)            |

### Request body

```json
{
  "action": "job_completed",
  "sessionFees": [{ "label": "Pet hair removal", "amountCents": 2500 }],
  "sessionPayment": {
    "method": "cash",
    "amountCents": 12000
  }
}
```

| Field                                  | Required             | Rules                                                                                                                                                                                                                                                           |
| -------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `action`                               | Yes                  | `"job_completed"`                                                                                                                                                                                                                                               |
| `sessionFees`                          | No                   | Default `[]`. Each: `{ kind?, label, amountCents }`. Omitted `kind` is `fee`. `kind` is `fee` or `discount`. `label` is 1–120 characters. `amountCents` is a whole number from 1 to 999999. A discount reduces the amount still due and is not stored as a fee. |
| `sessionPayment`                       | No                   | Omit when customer already paid in full online                                                                                                                                                                                                                  |
| `sessionPayment.method`                | When payment present | `cash` \| `payment_app` \| `other` \| `tap_to_pay`                                                                                                                                                                                                              |
| `sessionPayment.amountCents`           | When payment present | Integer ≥ 0                                                                                                                                                                                                                                                     |
| `sessionPayment.stripePaymentIntentId` | `tap_to_pay` only    | Required — see [`mobile-booking-tap-to-pay.md`](./mobile-booking-tap-to-pay.md)                                                                                                                                                                                 |

### Preconditions (server enforces)

| Check                 | Required             |
| --------------------- | -------------------- |
| `bookings.status`     | `confirmed`          |
| `bookings.job_status` | Not `completed`      |
| Amount due            | `0` (see math below) |

### Amount-due math (must match Complete sheet)

```
subtotalCents =
  service_price_cents
  + sum(addon_details[].priceCents)
  + sum(sessionFees where kind is fee)

amountDueCents =
  subtotalCents
  - booking_payments.paid_online_amount_cents
  - sum(sessionFees where kind is discount)
  - sessionPayment.amountCents   // 0 if omitted
```

A payment-time discount does not change the booked service price. Fees still follow the existing total. Discounts are subtracted once from the amount still due.

Server rejects with **400** `"Payment is still due on this booking."` when `amountDueCents > 0`.

Load `service_price_cents`, `addon_details`, and join/read `booking_payments` when rendering the Complete sheet.

---

## Success response (200)

```json
{
  "success": true,
  "action": "job_completed",
  "jobStatus": "completed",
  "bookingStatus": "completed",
  "workHandoffStatus": "notified",
  "invoicePublicToken": "a1b2c3…",
  "sms": { "sent": false, "messageId": null, "reason": "not_configured" },
  "email": { "sent": true, "messageId": "<resend-id>", "reason": null }
}
```

| Field                         | Notes                                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `jobStatus` / `bookingStatus` | Both `"completed"` — booking drops off Next Up                                                       |
| `workHandoffStatus`           | Echoes `notified` or `skipped` from Done/Skip step                                                   |
| `invoicePublicToken`          | Opaque token for customer invoice URL (optional for mobile UI today)                                 |
| `sms` / `email`               | Always present. Each channel sends independently when that contact exists (both can be `sent: true`) |

Customer invoice URL (for debugging): `{EXPO_PUBLIC_WEB_APP_URL}/i/{invoicePublicToken}`

### Idempotent retry

Already completed → **200**, same statuses, `sms.reason: "duplicate"`, `invoicePublicToken` returned if invoice exists.

---

## Error responses

```json
{ "success": false, "error": "Human-readable message" }
```

| HTTP    | When                                                               |
| ------- | ------------------------------------------------------------------ |
| **400** | Bad payload; payment still due; `tap_to_pay` without Stripe intent |
| **401** | Missing/invalid JWT                                                |
| **404** | Booking not found / not owned                                      |
| **409** | Not confirmed or already completed                                 |
| **429** | Rate limited — honor `Retry-After`                                 |
| **500** | Unexpected / persist failure                                       |

---

## Mobile integration checklist

### 1. Lifecycle order

Optional: `on_the_way` customer notification. **Complete** (`job_completed`) works from any confirmed booking — no `job_started`, `work_finished`, or handoff step required.

### 2. Complete sheet → HTTP

Build payload from sheet state:

```javascript
await postBookingAction(bookingId, 'job_completed', {
  sessionFees: fees.map(f => ({ label: f.label, amountCents: f.amountCents })),
  sessionPayment:
    amountDueCents > 0
      ? { method: selectedMethod, amountCents: collectedCents }
      : undefined,
});
```

Disable **Complete** until local `amountDueCents === 0`.

### 3. On 200

- Patch local caches: `job_status = completed`, `status = completed`
- Close Complete sheet; refresh Home / Next Up
- Toast from `sms` / `email` (reuse `bookingActionFeedback` patterns)
- Do **not** call legacy `completeBookingWithReviewInvite`

### 4. On error

- **409** not confirmed / already completed → refetch booking
- **400** payment due → recheck math vs server
- Network failure → safe to retry (idempotent when already completed)

### 5. Feature flags (already on)

- `MARK_COMPLETE_USE_JOB_COMPLETED_ACTION = true`
- `MARK_COMPLETE_USE_COMPLETE_VISIT_SCREEN = true`

---

## Customer notification (what the owner’s customer receives)

- **SMS:** `{Business}: Your appointment is complete.` then `View appointment: {hubUrl}`. When a review is being asked for, a blank line and `We'd greatly appreciate a review.`
- **Email:** Subject `Your appointment with {shop} is complete`. CTA **View appointment** when the hub URL exists, else **View receipt**.
- **Link:** `/a/{code}` when the hub URL can be built. Fallback `/r/{shortCode}` or `/i/{invoicePublicToken}`.
- SMS and email both send when both contacts exist.

---

## Tap to Pay (Phase 2)

Stripe Tap to Pay on the Complete sheet is documented separately:

**[`mobile-booking-tap-to-pay.md`](./mobile-booking-tap-to-pay.md)** — connection token, PaymentIntent, SDK flow, PI verification on `job_completed`, and DB migration.

Phase 1 **Mark as paid** (`cash` / `payment_app` / `other`) remains available without Tap to Pay.

---

## curl smoke test

Precondition: booking `status = confirmed`, amount-due math matches body.

```bash
curl -sS -X POST "$ORIGIN/api/availability/bookings/$BOOKING_ID/actions" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "X-Request-ID: $(uuidgen)" \
  -d '{
    "action": "job_completed",
    "sessionFees": [{ "label": "Pet hair", "amountCents": 2500 }],
    "sessionPayment": { "method": "cash", "amountCents": 14500 }
  }'
```

Verify: booking completed, fee lines + invoice row in DB, `invoicePublicToken` in response, SMS contains `/a/` (or receipt fallback) link, hub page loads.

---

## Server code map

| Concern                    | File                                                      |
| -------------------------- | --------------------------------------------------------- |
| Action branch              | `src/app/api/availability/bookings/[id]/actions/route.ts` |
| Validation + orchestration | `handleJobCompletedAction.ts`                             |
| Amount due                 | `computeBookingAmountDue.ts`                              |
| Persist + notify           | `persistJobCompletedTransaction.ts`                       |
| Public invoice page        | `src/app/i/[publicToken]/page.tsx`                        |
