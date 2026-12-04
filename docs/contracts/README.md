# Mobile / public API contracts

Hand-off docs for native and public clients. **Web implementation lives in this repo**; the app should follow these instead of calling Stripe or writing memberships/bookings directly.

## Subscriptions (customer memberships)

Read first, then writes in the order an owner typically uses them.

| Doc                                                                                        | What it covers                                                             |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| [mobile-subscriptions-phase1-data.md](./mobile-subscriptions-phase1-data.md)               | Plans + subscribers: tables, SELECT, mapped UI fields                      |
| [mobile-subscriptions-plan-write.md](./mobile-subscriptions-plan-write.md)                 | Create or edit a plan, including every 3 months and every 6 months         |
| [mobile-subscriptions-period-visit.md](./mobile-subscriptions-period-visit.md)             | `visitStatus` (needs visit / scheduled / complete)                         |
| [mobile-subscriptions-owner-book-visit.md](./mobile-subscriptions-owner-book-visit.md)     | Owner books a covered visit (`POST /api/public/bookings` + `membershipId`) |
| [mobile-subscriptions-send-schedule-link.md](./mobile-subscriptions-send-schedule-link.md) | Email/SMS the public schedule link                                         |
| [mobile-booking-cancel.md](./mobile-booking-cancel.md)                                     | Cancel an appointment (frees the period visit)                             |
| [mobile-subscriptions-cancel.md](./mobile-subscriptions-cancel.md)                         | Cancel the **membership** (period-end or now)                              |

Owner dashboard docs: `src/features/subscriptions/docs/`.

## Bookings

| Doc                                                                                    | What it covers                                                         |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [mobile-owner-create-booking.md](./mobile-owner-create-booking.md)                     | Owner create (legacy single-job). May stack jobs; public still blocks. |
| [mobile-owner-create-booking-multi-job.md](./mobile-owner-create-booking-multi-job.md) | Owner create (`jobs[]`)                                                |
| [mobile-owner-create-booking-sale.md](./mobile-owner-create-booking-sale.md)           | Sale / discount on create                                              |
| [public-multi-job-booking.md](./public-multi-job-booking.md)                           | Public multi-job book                                                  |
| [mobile-booking-actions.md](./mobile-booking-actions.md)                               | On the way / start / complete + SMS                                    |
| [mobile-sms-skip.md](./mobile-sms-skip.md)                                             | When we skip the customer text (`sms.reason`); do not block the flow   |
| [mobile-booking-work-finished.md](./mobile-booking-work-finished.md)                   | Done / Skip                                                            |
| [mobile-booking-actual-duration.md](./mobile-booking-actual-duration.md)               | Temporary: actual visit duration stamps (read/display on mobile)       |
| [mobile-booking-job-completed.md](./mobile-booking-job-completed.md)                   | Complete sheet                                                         |
| [mobile-booking-cancel.md](./mobile-booking-cancel.md)                                 | Cancel appointment                                                     |
| [mobile-booking-reschedule.md](./mobile-booking-reschedule.md)                         | Reschedule appointment (`PATCH` date + time) + customer email/SMS      |
| [mobile-booking-assignee.md](./mobile-booking-assignee.md)                             | Set / clear assignee (`PATCH …/assignee`) + job-assigned notify        |
| [mobile-booking-tap-to-pay.md](./mobile-booking-tap-to-pay.md)                         | Tap to pay                                                             |
| [mobile-review-invite-on-complete.md](./mobile-review-invite-on-complete.md)           | Review invite                                                          |

## Assistant

| Doc                                                          | What it covers                                                               |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [mobile-assistant-send.md](./mobile-assistant-send.md)       | Prepare → send/skip texts: fixed v1 copy, batch 10, monthly quota, today API |
| [mobile-assistant-usage.md](./mobile-assistant-usage.md)     | `GET /api/assistant/usage` — text `usage` + Ask `chat` monthly caps          |
| [mobile-assistant-welcome.md](./mobile-assistant-welcome.md) | First-time 3-step welcome modal + `POST /api/assistant/welcome-seen`         |

## Quotes, maintenance, onboarding, other

| Doc                                                                          | What it covers                                                        |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [mobile-quote-read.md](./mobile-quote-read.md)                               | Read quotes                                                           |
| [mobile-quote-send.md](./mobile-quote-send.md)                               | Send quote, including optional `paymentCollection`                    |
| [mobile-invoices.md](./mobile-invoices.md)                                   | Owner invoices: list, open, save draft, send, mark paid, void, delete |
| [mobile-maintenance-enrollment.md](./mobile-maintenance-enrollment.md)       | Maintenance plans                                                     |
| [mobile-onboarding-complete.md](./mobile-onboarding-complete.md)             | Onboarding complete                                                   |
| [mobile-stripe-connect-onboarding.md](./mobile-stripe-connect-onboarding.md) | Connect onboarding                                                    |
| [mobile-google-reviews-connect.md](./mobile-google-reviews-connect.md)       | Connect Google reviews and confirm the import                         |
| [mobile-reviews-read.md](./mobile-reviews-read.md)                           | Reviews inbox + settings UI (read): list, status, destination         |
| [mobile-reviews-reply.md](./mobile-reviews-reply.md)                         | Temporary: reply to ServiceLink review (`PATCH /api/reviews/[id]`)    |
| [mobile-create-payment-link.md](./mobile-create-payment-link.md)             | Create payment → Payment link (`POST /api/payments/link`)             |
| [mobile-create-payment-tap-to-pay.md](./mobile-create-payment-tap-to-pay.md) | Create payment → Tap to pay (`POST /api/payments/tap-to-pay/intent`)  |
| [mobile-payments-transactions.md](./mobile-payments-transactions.md)         | Payments → Transactions (`GET /api/payments/transactions`)            |
| [mobile-entitlement-paywall.md](./mobile-entitlement-paywall.md)             | Pro paywall                                                           |
| [mobile-push-notifications.md](./mobile-push-notifications.md)               | Expo push                                                             |
| [Cron feature](../../src/features/cron/docs/README.md)                       | Scheduled jobs (first: owner appointment reminder)                    |
| [mobile-contact-form.md](./mobile-contact-form.md)                           | Public contact form                                                   |
| [mobile-team-invite.md](./mobile-team-invite.md)                             | Owner sends a team invite (`POST /api/team/invites`)                  |
| [mobile-team-remove.md](./mobile-team-remove.md)                             | Owner removes invite or member (`POST /api/team/remove`)              |
| [mobile-service-area-collection.md](./mobile-service-area-collection.md)     | Service area                                                          |
| [service-categories-data.md](./service-categories-data.md)                   | Service categories                                                    |

## Conventions

- **Auth:** `Authorization: Bearer <Supabase access_token>` unless the doc says public / token.
- **Writes:** server owns Stripe, email, SMS, and membership columns. App triggers actions and reads state.
- **Tenancy:** owner APIs resolve `business_id` from the authenticated profile, not a client-supplied id (optional `businessId` on some writes is checked to match).
