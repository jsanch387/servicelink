# Appointment hub — server module map

Use this when changing loaders, Checkout, webhooks, or notifications. Product behavior lives in [FLOWS.md](./FLOWS.md).

Public routes stay thin. Feature servers own the work.

---

## Public entry points

| Entry                                       | File                                                            | Server                                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `GET /a/{code}`                             | `src/app/a/[code]/page.tsx`                                     | Rate limit → optional `?session_id=` confirm → `loadPublicAppointmentHub` → `resolveAppointmentHubView` |
| `GET /a`                                    | `src/app/a/page.tsx`                                            | Always 404                                                                                              |
| `POST /api/public/appointment-hub/checkout` | `src/app/api/public/appointment-hub/checkout/route.ts`          | `createAppointmentHubDepositCheckout`                                                                   |
| `POST /api/public/appointment-hub/review`   | `src/app/api/public/appointment-hub/review/route.ts`            | `submitAppointmentHubReview`                                                                            |
| Connect webhook                             | `src/app/api/stripe/webhook/route.ts`                           | `appointment_hub_deposit` → `applyAppointmentHubDepositCheckoutCompleted`                               |
| Owner cancel                                | `PATCH /api/availability/bookings/{id}`                         | `cancelBookingWithDeposit`                                                                              |
| Owner approve request                       | `PATCH /api/availability/bookings/{id}` `{ status: confirmed }` | `approveRequestedBooking` → maybe `attachApprovedRequestDeposit`                                        |

Rate limits (`src/server/rateLimit/publicApiRateLimit.ts`):

- Hub page and review: 120 / 15 min per IP, 40 / 15 min per IP+code
- Checkout: 30 / hour per IP, 8 / hour per IP+code
- Over limit on the page → 404. Over limit on APIs → 429.

Invalid codes, unknown codes, and rate-limited page loads all look like not found.

---

## Load and view

| Module                                   | Role                                          |
| ---------------------------------------- | --------------------------------------------- |
| `utils/appointmentHubCode.ts`            | Mint and validate 12-char codes               |
| `server/ensureAppointmentHubLink.ts`     | Get or insert `appointment_hub_links`         |
| `server/resolveAppointmentHubUrl.ts`     | Ensure link, return absolute hub URL          |
| `server/loadPublicAppointmentHub.ts`     | Build `AppointmentHubModel`. Strips PII.      |
| `server/loadAppointmentHubReview.ts`     | Review card eligibility after complete + paid |
| `utils/formatAppointmentHubDisplay.ts`   | Dates, money, public location                 |
| `utils/resolveAppointmentHubView.ts`     | Headlines, steps, actions                     |
| `server/mapAppointmentHubJobs.ts`        | Service lines from booking rows               |
| `utils/appointmentHubDepositDueCents.ts` | Deposit still due                             |

`AppointmentHubModel` is the public contract. It includes business name/phone, schedule, jobs, payment totals, location title/detail, receipt/invoice paths, and review kind. It does **not** include customer name, email, phone, booking id, visit id, or mobile street.

---

## Deposit Checkout

| Module                                                  | Role                                                           |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| `server/loadAppointmentHubDepositCheckoutTarget.ts`     | Resolve code → visit → payment + Connect account               |
| `server/createAppointmentHubDepositCheckout.ts`         | Create Connect Checkout; confirm return `session_id`           |
| `server/applyAppointmentHubDepositCheckoutCompleted.ts` | Mark paid if amount matches; refund if visit already cancelled |
| `server/appointmentHubDepositCheckoutKind.ts`           | `metadata.kind = appointment_hub_deposit`; card min 50 cents   |
| `server/notifyAppointmentHubDepositPaid.ts`             | Customer confirmation email + SMS                              |
| `server/notifyOwnerAppointmentDepositPaid.ts`           | Owner inbox + Expo push                                        |

Checkout is a **direct charge** on the shop Connect account. Success URL is `/a/{code}?session_id={CHECKOUT_SESSION_ID}`. Cancel URL is `/a/{code}`.

The webhook and the return URL both call `applyAppointmentHubDepositCheckoutCompleted`. The update is conditional on the current `payment_status`, so a double fulfill does not send a second notice.

If Checkout completes after cancel, the handler refunds and does **not** mark the row paid.

Amount must equal the deposit still due. A mismatch is logged and ignored.

---

## Review submit

`submitAppointmentHubReview`:

1. Resolve hub code → visit → primary booking
2. Require the visit completed
3. Reject if the shop’s review destination is Google
4. Load or mint a pending `review_invites` row (`ensureReviewInviteRecordIfEligible`)
5. `submitPublicReviewFromContext` writes `reviews`, marks the invite submitted, and calls `notifyOwnerForReviewSubmitted`

That notify inserts `notifications.type = review_submitted` and sends Expo push **New review** when the owner has a device token.

Google shops never submit a ServiceLink review on the hub. The page sends the customer to the Google URL.

---

## Owner cancel and refunds

| Module                                         | Role                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `cancelBookingWithDeposit.ts`                  | Require refund/keep when online money was collected. Refund first. |
| `refundBookingOnlinePayment.ts`                | Connect refund, idempotency `booking-online-refund:{bookingId}`    |
| `applyBookingDepositRefundWebhook.ts`          | `charge.refunded`, `refund.updated`, `refund.failed`               |
| `notifyCustomerAvailabilityBookingCanceled.ts` | Cancel email + SMS                                                 |

`PATCH` body: `{ status: "cancelled", depositResolution?: "refund" \| "keep" }`. Missing resolution when `paid_online_amount_cents > 0` returns 409.

A failed refund leaves the visit confirmed.

---

## Notifications that include the hub URL

`resolveAppointmentHubUrl` is used when sending:

- Owner-created confirmation / deposit-required email and SMS
- Public booking confirmation
- Request received / approved
- Membership visit confirmation
- Hub deposit received
- Job completed email and SMS

Completion prefers the hub URL. If the hub URL cannot be built, it falls back to the receipt/invoice URL.

Completion SMS (`buildJobCompletedInvoiceSms`):

```
{Business}: Your appointment is complete.
View appointment: {hubUrl}

We'd greatly appreciate a review.
```

The review sentence is included only when `includeReviewHint` is true (`reviewRequest.ok && !skipped && url`). The hub remains the only link.

---

## Tests

| File                                                                         | Covers                                |
| ---------------------------------------------------------------------------- | ------------------------------------- |
| `testing/appointmentHubCode.test.ts`                                         | Code mint/validate                    |
| `testing/resolveAppointmentHubView.test.ts`                                  | Page states, shop steps, deposit CTAs |
| `testing/formatAppointmentHubPublicLocation.test.ts`                         | Shop vs mobile location               |
| `testing/appointmentHubDepositDueCents.test.ts`                              | Deposit due math                      |
| `testing/applyAppointmentHubDepositCheckoutCompleted.test.ts`                | Pay, mismatch, cancel refund          |
| `testing/notifyOwnerAppointmentDepositPaid.test.ts`                          | Owner notice                          |
| `src/features/sms/testing/bookingSms.test.ts`                                | Completion SMS + review sentence      |
| `src/features/availability/booking/testing/cancelBookingWithDeposit.test.ts` | Refund/keep cancel                    |
