# Appointment hub — end-to-end flows

Human-readable reference for the customer appointment hub: product rules, page states, payments, reviews, notifications, and data shapes. Use this for onboarding and AI context.

**Related docs**

| Doc                                                                               | Use when                                                 |
| --------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [DATABASE.md](./DATABASE.md)                                                      | `appointment_hub_links`, visit grouping, payment columns |
| [SERVER.md](./SERVER.md)                                                          | Server modules, rate limits, tests                       |
| [README.md](./README.md)                                                          | Index and short product policy                           |
| [`BOOKING_PAYMENTS_TABLE.md`](../../payments/docs/BOOKING_PAYMENTS_TABLE.md)      | Full `booking_payments` columns                          |
| [`CONNECT_WEBHOOK_EVENTS.md`](../../../app/api/stripe/CONNECT_WEBHOOK_EVENTS.md)  | Stripe events the hub needs                              |
| [`reviews/docs/FLOWS.md`](../../reviews/docs/FLOWS.md)                            | One review per customer, invite tokens                   |
| [`mobile-booking-cancel.md`](../../../../docs/contracts/mobile-booking-cancel.md) | Owner cancel + refund/keep                               |

---

## Overview

The hub is the customer’s live page for one visit: **`/a/{code}`**. There is no customer login. The code is the capability.

Customers open the same link for:

- confirmation and calendar
- paying an owner-requested deposit
- live job status
- receipt after complete
- leaving a review after complete and paid

```mermaid
sequenceDiagram
  participant Owner
  participant App
  participant DB
  participant Stripe
  participant Customer

  Owner->>App: Create visit (optional Require deposit)
  App->>DB: INSERT bookings + booking_payments
  App->>DB: mint appointment_hub_links
  App->>Customer: Email/SMS with /a/{code}
  Customer->>App: Open /a/{code}
  alt deposit due
    Customer->>App: POST /api/public/appointment-hub/checkout
    App->>Stripe: Connect Checkout (direct charge)
    Stripe->>App: checkout.session.completed
    App->>DB: booking_payments deposit_paid
    App->>Customer: Deposit received
    App->>Owner: Inbox + push Deposit paid
  end
  Owner->>App: job_completed
  App->>Customer: Complete email/SMS with hub URL
  Customer->>App: View receipt / leave review
```

---

## Product rules

| Rule                             | Behavior                                                                                |
| -------------------------------- | --------------------------------------------------------------------------------------- |
| **One link per visit**           | Keyed by `bookings.visit_id`. Multi-job visits share one code.                          |
| **Code, not UUID**               | 12 characters from a 56-symbol alphabet (~70 bits). Booking UUIDs 404.                  |
| **Capability URL**               | Anyone with the link can open it. Treat SMS/email as the delivery channel.              |
| **Noindex**                      | `/a` layout sets `robots: noindex, nofollow`.                                           |
| **Public model is stripped**     | No customer name, email, phone, booking id, visit id, or mobile street.                 |
| **Shop vs mobile location**      | Shop visits show the shop street. Mobile visits show “At your address” plus city/state. |
| **Owner deposit holds the slot** | Visit stays `confirmed`. Unpaid deposit is `awaiting_payment`.                          |
| **Hub Cancel is hidden**         | `showCancel` is always `false` until cancel-fee work.                                   |
| **Add to calendar is secondary** | White outline button. Never the black primary. Downloads `appointment.ics`.             |
| **Completion points at the hub** | Complete email/SMS send `/a/{code}`. Receipt and review live on the hub.                |
| **Review after paid complete**   | Review card appears only when the visit is complete and `remainingCents === 0`.         |

Parked, not built:

- Hub cancel button and cancel fee
- Request deposit from appointment details after create
- Resend hub link
- Deeper refund timeline on booking details
- Mobile shop jobs still include On the way; web hub already hides that step for shop visits

---

## How a hub link is created

1. Booking insert sets `visit_id` (single-job: `visit_id = bookings.id`).
2. Trigger `bookings_sync_appointment_hub_link` mints `appointment_hub_links`.
3. `createBooking` also calls `ensureAppointmentHubLink` after `visit_id` is set.
4. Customer messages call `resolveAppointmentHubUrl`, which mints if needed and returns `{email base}/a/{code}`.

If minting fails, the booking still succeeds. Completion then falls back to the receipt URL.

Public lookup: validate code → load `appointment_hub_links` by `code` → load every `bookings` row for that `visit_id`.

---

## Public page load

`GET /a/{code}` (`src/app/a/[code]/page.tsx`):

1. Rate limit. Over limit → 404.
2. If `?session_id=` is present, `confirmAppointmentHubDepositCheckoutReturn` tries to mark the deposit paid (covers a late webhook).
3. `loadPublicAppointmentHub` builds `AppointmentHubModel`.
4. `resolveAppointmentHubView` builds headlines, steps, and actions.
5. `AppointmentHubPage` renders. Missing/invalid code → 404.

`GET /a` always 404s.

---

## What the customer sees

The page always shows business name, contact buttons, status, headline, visit details, and services.

Location:

| Visit  | Title                          | Detail           |
| ------ | ------------------------------ | ---------------- |
| Shop   | Shop street (or “At the shop”) | City, state, zip |
| Mobile | At your address                | City, state only |

Vehicle lines and add-ons appear on the services card. Payment status labels:

| Condition                             | Label              | Note                                           |
| ------------------------------------- | ------------------ | ---------------------------------------------- |
| Deposit required and unpaid           | Deposit due        | Pay the deposit to hold this appointment.      |
| Deposit paid, balance left            | Deposit paid       | Pay the remaining balance at your appointment. |
| Nothing remaining, some paid          | Paid               | —                                              |
| Nothing remaining, nothing paid       | No payment due     | —                                              |
| Partial payment, no deposit           | Balance due        | Pay the remaining balance at your appointment. |
| Nothing paid, nothing required online | Pay at appointment | Nothing has been charged yet.                  |

---

## Page states

`resolveAppointmentHubView` is the state machine. Order of checks matters.

| State                       | When                                     | Headline                     | Primary action                                     |
| --------------------------- | ---------------------------------------- | ---------------------------- | -------------------------------------------------- |
| Cancelled                   | `bookingStatus === cancelled`            | Appointment cancelled        | None. Supporting copy covers refund/keep.          |
| Expired                     | `bookingStatus === expired`              | Request expired              | None                                               |
| Requested                   | `bookingStatus === requested`            | Waiting for confirmation     | None                                               |
| Complete + unpaid shop bill | Completed and `invoiceDue`               | Your appointment is ready    | Pay invoice → `/b/{shortCode}`                     |
| Complete + amount due       | Completed and remaining > 0              | Your appointment is complete | None. Amount due shown.                            |
| Complete + paid             | Completed and remaining 0                | All done. Thank you!         | Google: Leave a review. ServiceLink: in-page form. |
| Work finished               | `work_handoff_status` notified/skipped   | Your service is finished     | None                                               |
| In progress                 | `job_status === in_progress`             | Your service is underway     | None                                               |
| On the way                  | Mobile only, `job_status === on_the_way` | We’re on our way             | None                                               |
| Deposit due                 | Confirmed and deposit still due          | See you …                    | Pay deposit. Calendar is secondary.                |
| Confirmed                   | Default confirmed                        | See you …                    | Calendar                                           |

Cancelled supporting copy:

| Resolution         | Copy                                                                      |
| ------------------ | ------------------------------------------------------------------------- |
| none               | This visit is no longer scheduled.                                        |
| kept               | This visit is no longer scheduled. The deposit was kept.                  |
| refunded + pending | This visit is no longer scheduled. Your deposit refund is on the way.     |
| refunded + failed  | This visit is no longer scheduled. The deposit refund did not go through. |
| refunded           | This visit is no longer scheduled. Your deposit was refunded.             |

### Stepper

| Visit  | Steps                                |
| ------ | ------------------------------------ |
| Mobile | Booked → On the way → Started → Done |
| Shop   | Booked → Started → Done              |

If a shop visit is marked `on_the_way`, the hub stays on the confirmed view. Web complete uses `job_completed` and skips On the way / In progress, so a web-completed visit jumps to Done.

Requested visits show the first step as **Requested**.

---

## Owner create with deposit

Owner create is `POST /api/public/bookings` with `ownerManualBooking` and `requireDeposit: true`. Web cookies and mobile Bearer use the same route. Mobile contract: [`docs/contracts/mobile-owner-create-booking-deposit.md`](../../../../docs/contracts/mobile-owner-create-booking-deposit.md).

Ready checks (`assertOwnerCreateDepositReady`): Pro, payments on, deposits on, Stripe Connect charges enabled.

On success:

- Booking `status` stays **confirmed**. The slot is held.
- `booking_payments`: `awaiting_payment`, method `none`, paid `0`, required = deposit cents, remaining = full total.
- Customer email subject: **A deposit is required**. CTA: **Pay deposit** (full width) to the hub.
- Customer SMS: `Your appointment with {shop} is pending for {date} at {time}. A ${amount} deposit is requested to confirm: {hubUrl}`

Owner appointment details show **Deposit due** until the customer pays, then **Deposit paid**.

Public self-serve booking checkout is a different path (`booking_checkout`). The hub deposit Checkout updates an **existing** visit. It does not create a booking.

---

## Approve a request with deposits

Public request appointments still skip checkout. After `PATCH` approve:

1. Status becomes **confirmed**.
2. If payments and deposits are on, and Pro + Stripe Connect are ready, `attachApprovedRequestDeposit` writes the shop deposit onto `booking_payments` (`awaiting_payment`, required = deposit cents).
3. Customer email and SMS reuse the owner-deposit copy: **A deposit is required**, **Pay deposit**, hub link.
4. Hub shows **Confirmed** with **Pay deposit**. After pay, the existing hub deposit Checkout path marks it paid.

If deposits are off, or Stripe is not ready, approval still confirms and sends the normal request-approved messages. Request deposit from appointment details stays parked.

---

## Pay deposit

`POST /api/public/appointment-hub/checkout` body: `{ code }`.

`createAppointmentHubDepositCheckout`:

1. Resolve code → visit → payment + Connect account (`charges_enabled` and `onboarding_status = complete`).
2. Reject cancelled/expired (409).
3. If nothing is due, return `{ alreadyPaid: true }`.
4. Card minimum is 50 cents.
5. Create Connect Checkout, direct charge, `mode: payment`.
6. Metadata `kind = appointment_hub_deposit`, plus `bookingId`, `businessId`, `hubCode`.
7. Success URL `/a/{code}?session_id={CHECKOUT_SESSION_ID}`. Cancel URL `/a/{code}`.
8. Store `last_checkout_session_id`.

Fulfillment (`applyAppointmentHubDepositCheckoutCompleted`) runs from:

- Connect `checkout.session.completed`
- Connect `checkout.session.async_payment_succeeded`
- Hub return URL with `session_id`

Rules:

- Amount must equal deposit still due. Mismatch is logged and ignored.
- Update is conditional on the current `payment_status`, so a webhook and a return URL send one notice.
- If the visit is already cancelled, refund the Checkout amount and leave the row unpaid.
- On success: `provider = stripe`, `payment_method_selected = pay_now`, paid/remaining updated, `stripe_payment_intent_id` stored, status `deposit_paid` or `paid_full`.

After pay:

- Customer email/SMS: deposit received + hub link
- Owner: `notifications.type = appointment_deposit_paid`, title **Deposit paid**, Expo push. Dedupe key `appointment_deposit_paid:{bookingId}`.

---

## Owner cancel after a paid deposit

Cancel is owner-driven from appointment details (web or mobile) or `PATCH /api/availability/bookings/{id}`. Mobile loads `GET /api/availability/bookings/{id}` first to read `payment.paidOnlineAmountCents`.

UI: Cancel → Refund deposit or Keep deposit → if Refund, confirm → Stripe refund.

Server (`cancelBookingWithDeposit`):

1. If `paid_online_amount_cents > 0` and not already refunded, require `depositResolution` of `refund` or `keep`. Missing → 409.
2. Refund runs **before** cancel. Idempotency key `booking-online-refund:{bookingId}`. Failed refund leaves the visit confirmed.
3. Keep records `deposit_resolution = kept`.
4. If nothing was paid online, expire the open Checkout session so the customer cannot pay after cancel.
5. Then set `bookings.status = cancelled`.
6. Best-effort customer email **and** SMS.

Cancel email: `Your appointment with {shop} was canceled.` Refunded adds `Your $10.00 deposit will be refunded.` Kept adds `The $10.00 deposit was kept.` No customer name.

Cancel SMS: `Your appointment with {shop} for {date} at {time} was canceled.` Same refund/keep sentence.

Booking details keep Deposit paid / Amount paid / Amount due and add a grey **Refunded** (or Refund pending / Refund failed / Kept) tag next to Payment.

Refund webhooks: `charge.refunded`, `refund.updated`, `refund.failed` → `applyBookingDepositRefundWebhook`.

---

## Complete, receipt, review

Dashboard Complete and mobile Complete both call `POST /api/availability/bookings/{id}/actions` with `action: "job_completed"`. That persists invoice + payment, then `sendJobCompletedCustomerNotification`.

A legacy `PATCH .../bookings/{id}` with `status: "completed"` still uses `completeBookingWithSideEffects` and the older review-invite delivery. The dashboard Complete sheet does not use that path.

Customer complete email:

- Subject: `Your appointment with {shop} is complete`
- Heading: Thanks for your visit
- Subtitle: Your appointment is complete.
- CTA: **View appointment** when the hub URL exists, else View receipt
- No customer name. No separate Leave a review block.

Customer complete SMS:

```
{shop}: Your appointment is complete.
View appointment: {hubUrl}

We'd greatly appreciate a review.
```

The review sentence is included only when a review URL was resolved and not skipped. The hub is still the only link.

On the hub after complete + paid:

- **View receipt** is a full-width outline button with a receipt icon. It opens `AppointmentHubReceiptDialog` from the invoice snapshot. The public receipt page remains `/r/{code}`.
- ServiceLink review card: “How did we do?” / “We’d love to hear how it went.” Submit posts to `/api/public/appointment-hub/review`.
- After submit: “Thank you!” / “Your review has been received.”
- Google destination: same prompt, primary **Leave a review** opens the Google URL. Hub POST is rejected with 409.

`submitAppointmentHubReview` requires the visit completed, mints a pending invite if needed, then uses the same submit path as `/review/{token}`. Owner gets in-app + Expo push **New review**.

Review invites: one pending invite per customer. Reused pending invites must update `booking_id` to the latest completed visit (`ensureReviewInviteRecordIfEligible`, `resolveAssistantReviewInviteUrl`).

---

## Other messages that include the hub

These append the hub URL when it can be built:

| Message                            | Hub CTA                                  |
| ---------------------------------- | ---------------------------------------- |
| Confirmed appointment email        | View appointment (full width)            |
| Confirmed / request / approved SMS | `View your appointment: {url}`           |
| Deposit required email             | Pay deposit                              |
| Deposit received email/SMS         | View appointment / View your appointment |
| Request received email             | View appointment                         |
| Membership visit confirmation      | Hub URL when minted                      |
| Job completed email/SMS            | View appointment                         |

Reminder, reschedule, on-the-way, and job-started SMS do not currently attach the hub link.

---

## HTTP API

| Method | Path                                   | Auth | Result                                        |
| ------ | -------------------------------------- | ---- | --------------------------------------------- |
| GET    | `/a/{code}`                            | None | Hub page or 404                               |
| POST   | `/api/public/appointment-hub/checkout` | None | `{ success, url }` or `{ alreadyPaid: true }` |
| POST   | `/api/public/appointment-hub/review`   | None | `{ success: true }`                           |

Checkout errors: 400 missing code, 404 unknown, 409 cancelled, 422 amount too small, 429 rate limit, 502/500 Stripe.

Review body: `{ code, rating, body }`. Rating must be an integer 1–5.

---

## Security notes for later work

- Keep `appointment_hub_links` service-role only. Do not add anon SELECT.
- Do not put booking UUIDs in hub URLs.
- Do not add customer name, phone, email, or mobile street to `AppointmentHubModel`.
- Checkout may read `customer_email` only to prefill Stripe.
- Invalid, unknown, and rate-limited page loads all 404.
- Production `/a/{code}` 404s until this branch is deployed.

---

## Testing

| Area                     | Tests                                                           |
| ------------------------ | --------------------------------------------------------------- |
| Codes                    | `testing/appointmentHubCode.test.ts`                            |
| View states / shop steps | `testing/resolveAppointmentHubView.test.ts`                     |
| Public location          | `testing/formatAppointmentHubPublicLocation.test.ts`            |
| Deposit due              | `testing/appointmentHubDepositDueCents.test.ts`                 |
| Checkout fulfill         | `testing/applyAppointmentHubDepositCheckoutCompleted.test.ts`   |
| Owner deposit notice     | `testing/notifyOwnerAppointmentDepositPaid.test.ts`             |
| Cancel refund/keep       | `availability/booking/testing/cancelBookingWithDeposit.test.ts` |
| Completion SMS           | `sms/testing/bookingSms.test.ts`                                |
