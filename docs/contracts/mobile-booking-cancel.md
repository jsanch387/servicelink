# Contract: Mobile — Cancel appointment

Owner cancels a **confirmed** availability booking from the native app. The **server** owns the status update, customer cancel email, and membership period-visit unlink. Mobile must **not** `UPDATE bookings` in Supabase directly.

**Web already does this** via `PATCH /api/availability/bookings/[id]` → `updateBookingStatus(..., 'cancelled')`.  
**Implementation:** `src/app/api/availability/bookings/[id]/route.ts`, `updateBookingStatus` in `bookingService.ts`, `notifyCustomerAvailabilityBookingCanceled`.

> **Auth:** `getAuthenticatedUser` — mobile **Bearer** or web cookie (same as `POST …/actions`).

---

## Endpoint

|             |                                                   |
| ----------- | ------------------------------------------------- |
| **Method**  | `PATCH`                                           |
| **Path**    | `/api/availability/bookings/{bookingId}`          |
| **Example** | `https://<host>/api/availability/bookings/<uuid>` |

`{bookingId}` = `bookings.id` (same id returned from create / used for actions).

---

## Authentication

| Header          | Value                            |
| --------------- | -------------------------------- |
| `Authorization` | `Bearer <Supabase access_token>` |
| `Content-Type`  | `application/json`               |

Owner must own the booking’s business (`business_profiles.profile_id = auth.uid()`). Wrong business / missing booking → **404**.

---

## Request body

```json
{ "status": "cancelled" }
```

When the visit already collected an online payment, also send the shop’s choice:

```json
{ "status": "cancelled", "depositResolution": "refund" }
```

| Field               | Type   | Required | Notes                                                                                         |
| ------------------- | ------ | -------- | --------------------------------------------------------------------------------------------- |
| `status`            | string | Yes      | Must be exactly `"cancelled"` (British spelling — matches DB check)                           |
| `depositResolution` | string | No\*     | `"refund"` or `"keep"`. Required when `paidOnlineAmountCents > 0`. Refund runs before cancel. |

Do **not** send `scheduledDate` / `startTime` in the same request (those are reschedule-only).

If the row is still `requested`, this same body is a **deny**, not this cancel. The customer gets “your appointment request was not confirmed,” not the canceled-appointment email. See [`mobile-booking-request-deny.md`](./mobile-booking-request-deny.md). The steps below apply when the visit was already confirmed.

---

## What the server does (in order)

1. Auth + resolve owner business.
2. If an online payment was collected, require `depositResolution`. `refund` creates a Stripe refund on the shop Connect account first. A failed refund leaves the visit confirmed. `keep` records that the shop kept the money.
3. If the deposit is still unpaid, expire any open Checkout session so the customer cannot pay after cancel.
4. Update `bookings.status` → `cancelled` (RLS / ownership scoped).
5. **Best-effort** if this booking is a membership period visit: clear `customer_memberships.period_visit_*` → subscriber goes back to **Needs visit** when eligible, and nudge the **owner** (in-app + push: “Subscription needs a visit” / “Schedule a visit for {Name}”).
6. **Best-effort** customer email and SMS: cancel confirmation (`notifyCustomerAvailabilityBookingCanceled`). Both channels send when both contacts exist. Refund or keep is included when that choice was recorded. Failures do **not** roll back the cancel.
7. Return the updated booking display payload.

Slot frees because status is no longer `confirmed`. The public hub `/a/{code}` then shows Appointment cancelled.

---

## Success response

**200**

```json
{
  "success": true,
  "data": {
    "id": "<bookingId>",
    "status": "cancelled",
    "scheduledDate": "2026-08-20",
    "startTime": "09:00",
    "customerName": "Jane Doe",
    "serviceName": "Exterior Wash"
  }
}
```

`data` is the same display shape web uses (`mapBookingRowToDisplay`). Treat `data.status === "cancelled"` as source of truth; update local cache / remove from “upcoming”.

There is **no** separate `email: { sent }` block today — email is fire-and-forget. If mobile needs an explicit outcome later, that can be added without changing the cancel semantics.

---

## Error responses

| Status  | When                                                             | Body                                                                             |
| ------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **400** | Missing/invalid `status`, or status + reschedule fields together | `{ "success": false, "error": "…" }`                                             |
| **409** | Online payment collected and `depositResolution` omitted         | `{ "success": false, "error": "Choose whether to refund or keep the deposit." }` |
| **502** | Stripe refund failed                                             | `{ "success": false, "error": "…" }`                                             |
| **401** | Missing/invalid auth                                             | `{ "success": false, "error": "Authentication required" }`                       |
| **404** | No business / booking not found for this owner                   | `{ "success": false, "error": "…" }`                                             |
| **500** | Unexpected failure                                               | `{ "success": false, "error": "Failed to update booking" }`                      |

**Idempotency:** Re-PATCHing an already-`cancelled` booking should still succeed as an update (same status). Prefer treating **200** as “canceled”; refetch if UI is unsure.

Do **not** use this endpoint for:

| Goal                                 | Use instead                                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Mark job complete                    | `POST …/actions` `{ "action": "job_completed" }` (or web complete sheet)                                                     |
| Reschedule                           | Same `PATCH` with `{ "scheduledDate", "startTime" }` only — [`mobile-booking-reschedule.md`](./mobile-booking-reschedule.md) |
| Hard-delete row                      | `DELETE /api/availability/bookings/{id}` (no cancel email; rare)                                                             |
| Cancel **membership** (stop billing) | Memberships subscriber cancel APIs — not this                                                                                |

---

## Load payment before cancel

```http
GET /api/availability/bookings/{bookingId}
```

Bearer auth. **200** `data` is the same display shape as the list, including `payment`.

If `payment.paidOnlineAmountCents > 0`, ask refund or keep before PATCH. Unpaid deposits have `paidOnlineAmountCents = 0` and use the simple cancel.

`GET /api/availability/bookings` also accepts Bearer and includes `payment` on each row.

---

## Mobile UI rules

1. If `paidOnlineAmountCents` is 0, confirm (“Cancel booking?”).
2. If `paidOnlineAmountCents > 0`, ask: refund the deposit, or keep it and cancel. Refund opens a second confirm (“Refund deposit?”) before the PATCH.
3. Keep sends `depositResolution: "keep"`. Refund sends `depositResolution: "refund"`.
4. On **200**: remove from upcoming / show canceled; toast success. Show Refunded / Kept from `payment`.
5. Do **not** send the cancel email or SMS from the app. Do **not** call Stripe from the app.
6. If this booking was a membership period visit, refetch subscriber detail — visit status should flip to **needs_visit** (when eligible).
7. On **4xx/5xx**: keep booking confirmed; show `error` string. **502** means the refund failed.

---

## Suggested client helper

```ts
async function cancelAppointment(args: {
  accessToken: string;
  bookingId: string;
  apiOrigin: string;
  depositResolution?: 'refund' | 'keep';
}): Promise<
  | { ok: true; booking: { id: string; status: string } }
  | { ok: false; error: string }
> {
  const res = await fetch(
    `${args.apiOrigin}/api/availability/bookings/${args.bookingId}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${args.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        args.depositResolution
          ? { status: 'cancelled', depositResolution: args.depositResolution }
          : { status: 'cancelled' }
      ),
    }
  );
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    error?: string;
    data?: { id: string; status: string };
  } | null;

  if (!res.ok || !json?.success || !json.data) {
    return { ok: false, error: json?.error ?? 'Could not cancel appointment.' };
  }
  return { ok: true, booking: json.data };
}
```

---

## Web checklist before mobile ships

- [x] `PATCH /api/availability/bookings/[id]` accepts **Bearer** via `getAuthenticatedUser` (parity with `/actions`)
- [x] `GET /api/availability/bookings/[id]` returns `payment.paidOnlineAmountCents` for the refund/keep choice
- [x] Paid online cancel requires `depositResolution` and refunds before cancel
- [ ] Cancel still sends customer email when email on file
- [ ] Membership period visit unlink still runs on cancel
- [ ] Smoke: cancel confirmed booking → status `cancelled` → customer gets email → slot free
- [ ] Smoke: paid deposit → Refund and cancel → Stripe refund → cancelled + Refunded

---

## Related

| Doc                                                                                      | Topic                         |
| ---------------------------------------------------------------------------------------- | ----------------------------- |
| [`mobile-booking-actions.md`](./mobile-booking-actions.md)                               | On the way / start / complete |
| [`mobile-subscriptions-period-visit.md`](./mobile-subscriptions-period-visit.md)         | Visit status after unlink     |
| [`mobile-subscriptions-owner-book-visit.md`](./mobile-subscriptions-owner-book-visit.md) | Booking a covered visit       |
| Availability `FLOWS.md`                                                                  | Web PATCH / DELETE overview   |
