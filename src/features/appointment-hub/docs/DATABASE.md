# Appointment hub — database reference

Schema and related columns for the public appointment hub. Start with [FLOWS.md](./FLOWS.md) for product behavior.

Migrations:

1. [`migrations/001_appointment_hub_links.sql`](./migrations/001_appointment_hub_links.sql) — hub codes
2. [`src/features/payments/docs/migrations/001_booking_payments_deposit_refund.sql`](../../payments/docs/migrations/001_booking_payments_deposit_refund.sql) — refund tracking on `booking_payments`

---

## `appointment_hub_links`

One row per visit. The public URL is `/a/{code}`.

| Column        | Type          | Notes                                                                                     |
| ------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `visit_id`    | `uuid`        | PK. Matches `bookings.visit_id`. Single-job visits set `visit_id = bookings.id`.          |
| `business_id` | `uuid`        | FK → `business_profiles(id)` ON DELETE CASCADE                                            |
| `code`        | `text`        | Unique. Exactly 12 chars from `23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` |
| `created_at`  | `timestamptz` | Default `now()`                                                                           |

Constraints and indexes:

- `appointment_hub_links_code_key` unique on `code`
- `appointment_hub_links_code_format` check on the 12-character alphabet
- `appointment_hub_links_business_id_idx` on `business_id`

### Who can read or write

- RLS is enabled.
- `anon` and `authenticated` have **no** table grants.
- `service_role` has full access.
- Public pages and APIs use the service-role client after validating the code.

Do not add a client SELECT policy. The code is the capability.

### How rows are created

Two writers, both idempotent:

1. Postgres trigger `bookings_sync_appointment_hub_link` on `bookings` INSERT / `visit_id` UPDATE / DELETE. Helper: `ensure_appointment_hub_link_for_visit`.
2. App helper `ensureAppointmentHubLink` when a customer message needs a URL.

If the last booking for a visit is deleted, the trigger deletes the hub row.

`resolveAppointmentHubUrl` mints the row if needed and returns `{email base}/a/{code}`. If minting fails, the booking still succeeds and callers use another URL (receipt/invoice).

---

## Visit grouping

Multi-job appointments share one `visit_id`. The hub loads every `bookings` row with that `visit_id`, ordered by `visit_job_index`.

| Aggregate                  | Rule                                            |
| -------------------------- | ----------------------------------------------- |
| Booking status `cancelled` | Every job is cancelled                          |
| Booking status `completed` | Every job is completed                          |
| Job status `completed`     | Every job is completed                          |
| Job status `in_progress`   | Any job is in progress                          |
| Job status `on_the_way`    | Any job is on the way                           |
| Duration                   | Sum of job durations                            |
| Money                      | Sum of `booking_payments` for those booking ids |

Primary job for customer/review identity is the first row (`visit_job_index` ascending).

---

## `booking_payments` fields the hub uses

Full column list: [`BOOKING_PAYMENTS_TABLE.md`](../../payments/docs/BOOKING_PAYMENTS_TABLE.md). One row per booking.

| Column                                               | Hub use                                            |
| ---------------------------------------------------- | -------------------------------------------------- |
| `payment_status`                                     | `awaiting_payment`, `deposit_paid`, `paid_full`, … |
| `required_online_amount_cents`                       | Deposit amount when a deposit was requested        |
| `paid_online_amount_cents`                           | Online amount collected                            |
| `remaining_amount_cents`                             | Still due                                          |
| `total_amount_cents`                                 | Visit total snapshot                               |
| `deposit_type` / `deposit_value`                     | How the deposit was configured                     |
| `last_checkout_session_id`                           | Latest hub Checkout session                        |
| `stripe_payment_intent_id`                           | Used to refund on owner cancel                     |
| `deposit_resolution`                                 | `refunded` or `kept` after owner cancel            |
| `refunded_amount_cents`                              | Amount refunded                                    |
| `stripe_refund_id`                                   | Stripe refund id                                   |
| `refund_status`                                      | `pending`, `succeeded`, `failed`                   |
| `deposit_resolved_at`                                | When refund/keep was recorded                      |
| `tax_cents` / `tip_cents`                            | Totals on the hub                                  |
| `payment_method_selected` / `session_payment_method` | Paid method label                                  |

Reads go through `selectWithOptionalRefundColumns`. If refund columns are missing (`42703`), the loader retries without them so Deposit due still renders.

### Owner-created deposit row

When the owner creates a visit with Require deposit:

- Booking `status` stays `confirmed` (slot is held).
- `booking_payments.payment_status = awaiting_payment`
- `payment_method_selected = none`
- `paid_online_amount_cents = 0`
- `required_online_amount_cents` = deposit cents
- `remaining_amount_cents` = full total

After hub Checkout succeeds:

- `provider = stripe`
- `payment_method_selected = pay_now`
- `paid_online_amount_cents` increases by the Checkout amount
- `remaining_amount_cents` decreases
- `payment_status = deposit_paid` if remaining > 0, else `paid_full`
- `stripe_payment_intent_id` is stored

---

## Other tables the hub reads

| Table                        | What the hub uses                                                                                                                               |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `bookings`                   | Schedule, status, job status, location type, city/state, vehicle, jobs. Does **not** send customer name/email/phone/street to the public model. |
| `business_profiles`          | Name, slug, phone, shop address                                                                                                                 |
| `booking_session_fee_lines`  | Close-out fees/discounts                                                                                                                        |
| `booking_invoices`           | Receipt short code → `/r/{code}`                                                                                                                |
| `invoices`                   | Unpaid sent shop bill → `/b/{shortCode}`                                                                                                        |
| `reviews` / `review_invites` | Whether a ServiceLink review is already submitted                                                                                               |
| `payment_accounts`           | Connect account must have `charges_enabled` and `onboarding_status = complete` before Checkout                                                  |

Checkout loads `customer_email` only to prefill Stripe. That email is not rendered on the hub page.

---

## Example queries

Look up a hub by code (service role):

```sql
select visit_id, business_id, code
from appointment_hub_links
where code = 'AbCdEfGh1234';
```

Load the visit:

```sql
select id, status, job_status, service_location_type, visit_job_index
from bookings
where visit_id = '<visit uuid>'
order by visit_job_index;
```

Unpaid owner deposit:

```sql
select payment_status, required_online_amount_cents, paid_online_amount_cents, remaining_amount_cents
from booking_payments
where booking_id = '<booking uuid>';
```
