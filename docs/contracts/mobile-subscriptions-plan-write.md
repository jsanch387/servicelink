# Contract: Mobile — Create, edit, or delete a subscription plan

Owner writes a customer subscription plan from ServiceLink mobile. Same routes as the web dashboard. The server writes the plan and syncs Stripe on the shop’s Connect account. The app must **not** call Stripe or insert `membership_*` rows.

**Validation:** `parseMembershipPlanWriteBody`  
**Create:** `createMembershipPlanForBusiness`  
**Edit:** `updateMembershipPlanForBusiness`  
**Delete:** `deleteMembershipPlanForBusiness`

---

## Authentication

| Header          | Value                            |
| --------------- | -------------------------------- |
| `Authorization` | `Bearer <Supabase access_token>` |
| `Content-Type`  | `application/json`               |

The shop is the signed-in owner’s business. Optional `businessId` in the JSON body must match that shop. Omit it.

The owner needs `billing.manage`, and subscriptions must be ready for the shop (Pro, payments, Connect). Otherwise **403**.

---

## Shared body

Create and edit use the same JSON. Send **one** shape.

A non-empty `priceOptions` array is a named-price plan. `cadenceOptions` is ignored. An empty or omitted `priceOptions` is a one-price plan and uses `cadenceOptions`.

### Schedules

These are the only pairs. One visit per billing period. Do not send `year`, `quarter`, or any other count.

| Label          | `intervalUnit` | `intervalCount` | Suffix next to a single price |
| -------------- | -------------- | --------------- | ----------------------------- |
| Weekly         | `week`         | `1`             | `/wk`                         |
| Every 2 weeks  | `week`         | `2`             | `/2wk`                        |
| Monthly        | `month`        | `1`             | `/mo`                         |
| Every 3 months | `month`        | `3`             | `/3mo`                        |
| Every 6 months | `month`        | `6`             | `/6mo`                        |

`priceCents` is a positive integer, cents, before tax. The server adds the shop tax when it creates the Stripe Price.

On a one-price plan the same pair cannot appear twice. On a named-price plan the same pair can appear on two options. It cannot appear twice on one option.

### One price

Every schedule uses the same visit length.

```json
{
  "name": "Full Maintenance",
  "description": "Full vehicle maintenance upkeep.",
  "visitDurationMinutes": 120,
  "cadenceOptions": [
    { "intervalUnit": "month", "intervalCount": 3, "priceCents": 15000 }
  ]
}
```

### Named prices

Each option has its own name and visit length, and one or more schedules.

```json
{
  "name": "Maintenance",
  "description": "Choose a size.",
  "visitDurationMinutes": 60,
  "priceOptions": [
    {
      "id": "00000000-0000-4000-8000-000000000001",
      "name": "Small car",
      "visitDurationMinutes": 60,
      "prices": [
        { "intervalUnit": "week", "intervalCount": 2, "priceCents": 6000 },
        { "intervalUnit": "month", "intervalCount": 1, "priceCents": 10000 }
      ]
    },
    {
      "name": "Truck",
      "visitDurationMinutes": 120,
      "prices": [
        { "intervalUnit": "month", "intervalCount": 1, "priceCents": 15000 }
      ]
    }
  ]
}
```

On **create**, omit every `id`. The server assigns option ids and price ids.

On **edit**, `id` is the existing `priceOptions[].id` from the last plan response. Omit it to add an option. A non-UUID is treated as a new option.

| Field                                 | Type   | Required                         | Notes                                                         |
| ------------------------------------- | ------ | -------------------------------- | ------------------------------------------------------------- |
| `name`                                | string | Yes                              | Trimmed. Empty is rejected.                                   |
| `description`                         | string | No                               | Shown on the booking link. Omit or send `""`.                 |
| `visitDurationMinutes`                | int    | One-price plans                  | 30–630, multiple of 30. Omitted becomes 60.                   |
| `cadenceOptions`                      | array  | Yes when `priceOptions` is empty | At least one schedule.                                        |
| `priceOptions`                        | array  | Named prices                     | Non-empty. The save is then a named-price plan.               |
| `priceOptions[].id`                   | string | Edit only                        | Existing option UUID. Omitted on create and on a new option.  |
| `priceOptions[].name`                 | string | Yes                              | Unique on the plan after trim, compared case-insensitively.   |
| `priceOptions[].visitDurationMinutes` | int    | Yes                              | 30–630, multiple of 30. Used for every visit on that option.  |
| `priceOptions[].prices`               | array  | Yes                              | At least one schedule. Same fields as a `cadenceOptions` row. |

For a named-price save, the plan’s stored visit length is the **first option’s** duration. Each option still keeps its own duration.

---

## Create

|             |                                        |
| ----------- | -------------------------------------- |
| **Method**  | `POST`                                 |
| **Path**    | `/api/memberships/plans`               |
| **Example** | `https://<host>/api/memberships/plans` |

### Success — `200`

```json
{ "success": true, "plan": {} }
```

`plan` is `OwnerSubscriptionPlan`.

- One price: `cadenceOptions[]` holds the prices. Each `id` is `membership_plan_prices.id`. `priceOptions` is `[]`.
- Named prices: `cadenceOptions` is `[]`. `priceOptions[]` has `id`, `name`, `visitDurationMinutes`, `sortOrder`, and `prices[]`. Each price `id` is `membership_plan_prices.id`.
- `priceCents` is the pre-tax amount you sent. `activeSubscriberCount` is `0`. `isPublished` is `true`.
- The first price inserted is `isDefault: true`. Cards ignore that flag. One price shows the amount and the suffix above. More than one price shows “Starting at” and the lowest `priceCents`.

If the price insert or the Stripe sync fails, the new plan row is deleted.

### Errors

| Status | When                                                                                                                                                                                                                                                                                                    |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`  | Missing name, bad duration, no prices, unknown schedule, bad price, duplicate option name, or the same schedule twice where it is not allowed. Body: `{ "success": false, "error": "..." }`. Unknown schedule: `"That schedule is not available."` Connect missing or Stripe sync failed is also `400`. |
| `401`  | Missing or invalid session.                                                                                                                                                                                                                                                                             |
| `403`  | Not allowed to manage billing, subscriptions are not ready, or `businessId` does not match this owner.                                                                                                                                                                                                  |
| `500`  | `{ "success": false, "error": "Failed to create plan" }`.                                                                                                                                                                                                                                               |

---

## Edit

|             |                                                    |
| ----------- | -------------------------------------------------- |
| **Method**  | `PATCH`                                            |
| **Path**    | `/api/memberships/plans/{planId}`                  |
| **Example** | `https://<host>/api/memberships/plans/<plan uuid>` |

`{planId}` is `membership_plans.id`.

Send the **full** plan you want to keep: name, description, and every price. Prices left out are removed. Web uses this same PATCH for “edit name and description” and for “add, edit, or delete a price.” A name-only change still includes the current prices.

### How a price is kept

| Plan         | Match                                                                 |
| ------------ | --------------------------------------------------------------------- |
| One price    | `intervalUnit` + `intervalCount`. There are no price ids in the body. |
| Named prices | Option `id` + `intervalUnit` + `intervalCount`.                       |

A match updates `priceCents` on the **same** `membership_plan_prices` row. Subscribers stay on `plan_price_id` and keep `amount_cents`. If the amount, interval, or tax no longer matches the Stripe Price, the server archives the old Price and creates a new one for **new** checkouts.

Changing only `visitDurationMinutes` does not create a new Stripe Price. Later visits read the current duration.

A schedule that is no longer in the body is deleted. That is blocked when someone is still subscribed to that price:

```json
{
  "success": false,
  "error": "Can't remove Every 2 weeks — 1 customer is still subscribed to that price."
}
```

One-price removals say “that option” instead of “that price.” Status is **400**.

Changing a named price from monthly to every 2 weeks is a removal of the old schedule plus an insert. It fails when the old price still has subscribers.

Options whose `id` is not in the body are removed, along with their prices, under the same subscriber check.

Sending `priceOptions` for a plan that was one price replaces those prices with named options. Sending only `cadenceOptions` for a named plan replaces the named options with one-price schedules. Both are blocked while a removed price still has subscribers.

### Success — `200`

```json
{ "success": true, "plan": {} }
```

Same `plan` shape as create. `activeSubscriberCount` is the live count. If Stripe sync fails after the database update, the response is **400** and the owner can retry. The database change is not rolled back.

### Errors

| Status | When                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `400`  | Same validation as create, a price removal that still has subscribers, or Stripe sync failed. `{ "success": false, "error": "..." }`. |
| `401`  | Missing or invalid session.                                                                                                           |
| `403`  | Same as create.                                                                                                                       |
| `404`  | `{ "success": false, "error": "Plan not found." }`                                                                                    |
| `500`  | `{ "success": false, "error": "Failed to update plan" }`.                                                                             |

---

## Delete

|             |                                                    |
| ----------- | -------------------------------------------------- |
| **Method**  | `DELETE`                                           |
| **Path**    | `/api/memberships/plans/{planId}`                  |
| **Example** | `https://<host>/api/memberships/plans/<plan uuid>` |

No required body. Optional `{ "businessId": "..." }` is checked the same way as create and edit.

This soft-deletes the plan (`deleted_at`). It leaves the booking link and the owner list. It does **not** cancel Stripe subscriptions. If anyone is still active, delete is refused so the owner can cancel those memberships first.

Active means `active`, `trialing`, `past_due`, `unpaid`, or `paused`, and not already canceling at period end.

### Success — `200`

```json
{ "success": true, "activeSubscriberCount": 0 }
```

Stripe Product and Prices are archived when Connect is available (`active: false`). That archive is best-effort. A skipped archive still returns success.

### Errors

| Status | When                                                                                                                                         |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`  | Missing plan id, or the soft-delete update failed.                                                                                           |
| `401`  | Missing or invalid session.                                                                                                                  |
| `403`  | Same as create.                                                                                                                              |
| `404`  | `{ "success": false, "error": "Plan not found.", "code": "not_found" }`                                                                      |
| `409`  | `{ "success": false, "error": "This plan still has 2 active subscribers. Move or cancel them before deleting.", "code": "has_subscribers" }` |
| `500`  | `{ "success": false, "error": "Failed to delete plan" }`.                                                                                    |

---

## What these calls do not do

They do not subscribe a customer. Public checkout stays on the booking link. They do not change `amount_cents` on people who already subscribed.
