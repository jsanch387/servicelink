# Appointment hub — documentation index

The appointment hub is the customer’s live page for one visit: `/a/{code}`. It is a capability URL. Anyone with the link can open it. There is no customer login.

Start with **[FLOWS.md](./FLOWS.md)** for product rules, page states, payments, reviews, and notifications. Use the other docs when changing schema or server modules.

## Product and architecture

| Doc                          | When to read                                                           |
| ---------------------------- | ---------------------------------------------------------------------- |
| **[FLOWS.md](./FLOWS.md)**   | **Start here.** End-to-end flows, page states, APIs, copy, parked work |
| [SERVER.md](./SERVER.md)     | Server module map, loaders, Stripe, notifications                      |
| [DATABASE.md](./DATABASE.md) | `appointment_hub_links`, related booking/payment columns, RLS          |

## Related docs

| Doc                                                                                                                                                       | Why it matters                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| [`src/features/payments/docs/BOOKING_PAYMENTS_TABLE.md`](../../payments/docs/BOOKING_PAYMENTS_TABLE.md)                                                   | `booking_payments` including refund columns |
| [`src/features/payments/docs/migrations/001_booking_payments_deposit_refund.sql`](../../payments/docs/migrations/001_booking_payments_deposit_refund.sql) | Refund tracking columns                     |
| [`src/app/api/stripe/CONNECT_WEBHOOK_EVENTS.md`](../../../app/api/stripe/CONNECT_WEBHOOK_EVENTS.md)                                                       | Connect events for hub deposit and refunds  |
| [`src/features/reviews/docs/FLOWS.md`](../../reviews/docs/FLOWS.md)                                                                                       | Review invites, one review per customer     |
| [`docs/contracts/mobile-booking-cancel.md`](../../../../docs/contracts/mobile-booking-cancel.md)                                                          | Owner cancel + refund/keep                  |
| [`docs/ARCHITECTURE.md`](../../../../docs/ARCHITECTURE.md)                                                                                                | Product map                                 |

## App code

| Path                                                   | Role                                                     |
| ------------------------------------------------------ | -------------------------------------------------------- |
| `src/app/a/[code]/page.tsx`                            | Public hub page                                          |
| `src/app/api/public/appointment-hub/checkout/route.ts` | Start deposit Checkout                                   |
| `src/app/api/public/appointment-hub/review/route.ts`   | Submit a ServiceLink review from the hub                 |
| `../server/`                                           | Loaders, Checkout, review submit, owner/customer notices |
| `../utils/resolveAppointmentHubView.ts`                | Page state machine                                       |
| `../components/`                                       | Hub UI                                                   |
| `src/constants/routes.ts`                              | `getPublicAppointmentHubPath`, public API paths          |

## Product policy (short)

- One hub link per **visit** (`bookings.visit_id`), not per job row.
- The public code is 12 characters from a 56-symbol alphabet. Booking UUIDs are rejected.
- The hub never shows customer name, email, phone, or a mobile street address.
- Shop visits show the shop address. Mobile visits show “At your address” plus city/state.
- Owner-created deposits hold the slot as **confirmed**. Unpaid deposit is `awaiting_payment`.
- Hub **Cancel** is hidden until cancel-fee work.
- Completion email and SMS send the hub link. The hub is the main place for receipt and review.
