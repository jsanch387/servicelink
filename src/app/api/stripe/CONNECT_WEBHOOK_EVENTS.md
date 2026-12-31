# Stripe Connect webhook events

Source of truth for **which Stripe events the Connect destination must send** to `POST /api/stripe/webhook-connect`.

Scanned from `src/app/api/stripe/webhook/route.ts` (shared handler) and every Connect charge path. Update this file when you add a new Connect product or webhook branch.

Two destinations, different scopes:

| Destination                         | URL                           | Stripe scope                  | Env secret                      |
| ----------------------------------- | ----------------------------- | ----------------------------- | ------------------------------- |
| Platform (ServiceLink Pro billing)  | `/api/stripe/webhook`         | **Your account**              | `STRIPE_WEBHOOK_SECRET`         |
| Connect (merchant / customer money) | `/api/stripe/webhook-connect` | **Connected and v2 accounts** | `STRIPE_CONNECT_WEBHOOK_SECRET` |

All live customer charges are **direct charges** on the connected account (`stripe.checkout.sessions.create` / PaymentIntents with `{ stripeAccount }`). Those events only arrive on the Connect destination.

---

## Connect destination — required list

Select **all** of these on the destination whose URL is `https://myservicelink.app/api/stripe/webhook-connect` (and the same list in test mode).

| Event                           | Required | Why                                                                                                                                                                   |
| ------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checkout.session.completed`    | **Yes**  | Booking checkout, quote deposit or full payment, customer invoice card pay, appointment hub deposit, membership signup, maintenance card enroll, create-payment links |
| `checkout.session.expired`      | **Yes**  | Create-payment links: mark `payment_requests` expired after 24h                                                                                                       |
| `payment_intent.succeeded`      | **Yes**  | Create-payment Tap to Pay → `payment_requests` paid                                                                                                                   |
| `payment_intent.canceled`       | **Yes**  | Create-payment Tap to Pay → canceled                                                                                                                                  |
| `payment_intent.payment_failed` | **Yes**  | Create-payment Tap to Pay → failed                                                                                                                                    |
| `charge.updated`                | **Yes**  | Booking Tap to Pay: store `session_stripe_fee_cents` once the balance-transaction fee exists                                                                          |
| `charge.refunded`               | **Yes**  | Booking deposit refund: mark `booking_payments` refunded, including Dashboard refunds                                                                                 |
| `refund.updated`                | **Yes**  | Booking deposit refund status: pending → succeeded or failed                                                                                                          |
| `refund.failed`                 | **Yes**  | Booking deposit refund failed after it was pending                                                                                                                    |
| `invoice.paid`                  | **Yes**  | Membership renewal: ledger + customer receipt. First Checkout invoice is skipped for the receipt (`subscription_create`)                                              |
| `invoice.payment_failed`        | **Yes**  | Membership dunning email + `last_payment_failed_at`                                                                                                                   |
| `customer.subscription.updated` | **Yes**  | Membership period sync + next-visit email/SMS + owner nudge                                                                                                           |
| `customer.subscription.deleted` | **Yes**  | Membership ended → cancel email + status                                                                                                                              |

If any required event is missing, Stripe still charges the card and our app stays silent (same failure mode as the weekly membership renewal).

---

## Per product

Handler is one route. It branches on `event.type`, then on Stripe `metadata.kind` (or invoice/subscription membership lookup).

### Availability booking checkout

- Create: `POST /api/public/booking-checkout` → Checkout `mode: payment` on Connect
- Metadata: `kind = booking_checkout`
- **Needs:** `checkout.session.completed`
- Creates the `bookings` row only after this event (plus emails / SMS)
- Docs: `src/features/payments/docs/BOOKING_CHECKOUT_FLOW.md`

### Appointment hub deposit

- Create: `POST /api/public/appointment-hub/checkout` from `/a/{code}` → Checkout `mode: payment` on Connect
- Metadata: `kind = appointment_hub_deposit`
- **Needs:** `checkout.session.completed`
- **Needs:** `checkout.session.async_payment_succeeded` for delayed methods
- **Needs:** `charge.refunded`, `refund.updated`, `refund.failed` after an owner refunds a deposit
- Updates the existing `booking_payments` row. Does not create a booking. Amount must match the deposit still due. `/a/{code}?session_id=` also confirms on return if the webhook is late.
- Stores `stripe_payment_intent_id` so a later owner cancel can refund the deposit.
- If Checkout completes after the visit is cancelled, the deposit is refunded and the row is not marked paid.

### Customer invoice (card)

- Create: `POST /api/public/invoices/checkout` from `/b/{shortCode}` → Checkout `mode: payment` on Connect
- Metadata: `kind = customer_invoice`
- **Needs:** `checkout.session.completed`
- Marks the sent invoice `paid`, sets `paid_at`, then notifies the owner (inbox + push). Amount must match `total_cents`. A void invoice stays void.
- Owner cash / payment-app / other does not use Stripe (`POST /api/invoices/{id}/paid`)
- Docs: `src/features/invoices/docs/README.md`

### Quote accept payment

- Create: `POST /api/quotes/respond` when the quote requires a deposit or full payment → Checkout `mode: payment` on Connect
- Metadata: `kind = quote_checkout`
- **Needs:** `checkout.session.completed`
- Creates the booking only after this event, then writes `booking_payments`. Pay in person and “no payment” skip Stripe.
- Docs: `src/features/quotes/docs/README.md` (Payment to accept) and `src/features/quotes/docs/PUBLIC_QUOTE_REQUEST_AND_BOOKING_FLOW.md`

### Memberships (customer subscriptions)

- Create: `POST /api/public/memberships/checkout` → Checkout `mode: subscription` on Connect
- Metadata: `kind = membership_checkout` (copied onto the Stripe Subscription)
- **Needs:** `checkout.session.completed` (first visit + confirm emails)
- **Needs:** `invoice.paid` / `invoice.payment_failed` (renewal receipt / fail email)
- **Needs:** `customer.subscription.updated` (period + “book next visit”)
- **Needs:** `customer.subscription.deleted` (canceled)
- Docs: `src/features/subscriptions/docs/FLOWS.md`

### Maintenance enrollment (card)

- Create: `POST /api/public/maintenance-enrollment/checkout` → Checkout on Connect
- Metadata: `kind = maintenance_enrollment`
- **Needs:** `checkout.session.completed` (accept enrollment + first calendar booking)
- Pay-in-person path does not use Stripe
- Docs: `src/features/maintenance/docs/README.md`

### Create payment — Payment link (mobile)

- Create: `POST /api/payments/link` → Checkout `mode: payment` on Connect
- Metadata: `kind = walkup_payment_link`
- **Needs:** `checkout.session.completed` (paid / amount mismatch → failed)
- **Needs:** `checkout.session.expired` (open link past 24h)
- `/p/{code}` also re-checks Stripe on load if the webhook is late
- Docs: `src/features/payments/docs/WALKUP_PAYMENT_LINK.md`

### Create payment — Tap to Pay (mobile)

- Create: `POST /api/payments/tap-to-pay/intent` → PaymentIntent `card_present` on Connect
- Metadata: `kind = walkup_tap_to_pay`
- **Needs:** `payment_intent.succeeded` / `canceled` / `payment_failed`
- Mobile does **not** call a complete API; the webhook is the write path
- Docs: `src/features/payments/docs/WALKUP_TAP_TO_PAY.md`

### Booking Tap to Pay (job complete)

- PaymentIntent metadata: `kind = booking_tap_to_pay`
- `job_completed` still verifies the PaymentIntent and writes the tip. It does not invent a processing fee
- **Needs:** `payment_intent.succeeded` and `charge.updated` to store `booking_payments.session_stripe_fee_cents` after Stripe reports the balance-transaction fee
- The fee stays null until that report. `0` is stored only when Stripe reports a zero fee
- These events do not complete the job and do not touch walk-up Tap to Pay

### Connect onboarding

- Return / refresh URLs call `accounts.retrieve` and update `payment_accounts`
- `account.updated` is **not handled** in the webhook today
- Optional to leave selected; not required for charges or memberships
- Docs: `src/features/payments/docs/CONNECT_ONBOARDING.md`

### Payments → Transactions

- Live Stripe list (`balanceTransactions.list` on the connected account)
- Transactions still read Stripe live. Booking deposit refunds also need `charge.refunded`, `refund.updated`, and `refund.failed` so the visit record stays in sync.

---

## Subscribed in production but unused

Safe to leave on. The handler returns 200 and does nothing.

| Event                                      | Notes                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `checkout.session.async_payment_succeeded` | For delayed methods (ACH, etc.). Appointment hub deposits fulfill on this event. Other Card Checkout products do not need it |
| `checkout.session.async_payment_failed`    | Same. Unused                                                                                                                 |
| `account.updated`                          | Planned for `payment_accounts` drift; onboarding still uses return-URL sync                                                  |

---

## Do not add (not handled, not needed)

These showed up on the Connect destination during the weekly renewal and are easy to confuse with “we got the webhook.”

| Event / Dashboard label                 | Why we skip it                                                  |
| --------------------------------------- | --------------------------------------------------------------- |
| `invoice.upcoming` (“invoice incoming”) | Heads-up before the invoice exists. No membership side effects  |
| `balance.available`                     | Payout/funds availability. Transactions page reads balance live |
| `invoice.created` / `invoice.finalized` | We act on paid / payment_failed only                            |
| `invoice.payment_succeeded`             | Prefer `invoice.paid` (handles `$0` and paid invoices)          |
| `charge.succeeded`                      | Redundant with Checkout / PaymentIntent / invoice events        |
| `payout.paid` / `payout.failed`         | Same                                                            |
| `customer.subscription.trial_will_end`  | Platform Pro leftover; memberships have no trial                |

---

## Platform destination (not Connect)

`/api/stripe/webhook` — **Your account** only. ServiceLink Pro for the business owner.

| Event                           | Required | Why                                    |
| ------------------------------- | -------- | -------------------------------------- |
| `checkout.session.completed`    | Yes      | First paid Pro                         |
| `customer.subscription.updated` | Yes      | Pro renewal / past_due / cancel-at-end |
| `customer.subscription.deleted` | Yes      | Pro ended → Free                       |
| `invoice.payment_failed`        | Yes      | Owner payment-failed email             |

Do **not** put membership / booking / payment-link events only on this destination. They fire on the connected account and will never arrive here.

Platform does **not** need `invoice.paid`.

---

## After changing the destination

1. Confirm the destination URL is `/api/stripe/webhook-connect` and scope is **Connected and v2 accounts**.
2. If you have more than one Connect destination (classic webhook + “PECs” / Event Destination), the one that actually POSTs to our app must have the **full required list**.
3. Replay missed events from Stripe → Developers → Events (kept ~30 days) so already-charged memberships get period + messages.
4. Local: `stripe listen --forward-to localhost:3000/api/stripe/webhook-connect` with the same event types.
