import { normalizeUsPhoneDigits } from '@/lib/formatUsPhone';

export const ROUTES = {
  // Public routes (smooth scroll sections)
  HOME: '#home',
  FEATURES: '#features',
  HOW_IT_WORKS: '#how-it-works',
  TESTIMONIALS: '#testimonials',
  PRICING: '#pricing',
  ABOUT: '#about',
  CONTACT: '#contact',

  // Legal & support routes
  TERMS: '/terms',
  PRIVACY: '/privacy',
  CONTACT_PAGE: '/contact',
  /** Public return page after a create-payment Checkout. */
  PAY_COMPLETE: '/pay/complete',
  /** Short branded pay link the owner shares (`/p/{shortCode}`). */
  PAY_LINK: (shortCode: string) => `/p/${encodeURIComponent(shortCode.trim())}`,

  // Marketing pages
  FEATURES_PAGE: '/features',
  PRICING_PAGE: '/pricing',
  AFFILIATES: '/affiliates',
  FIND_DETAILERS: '/find-detailers',
  /** City SEO page; use getFindDetailersCityPath(slug). */
  FIND_DETAILERS_CITY: (citySlug: string) =>
    `/find-detailers/${encodeURIComponent(citySlug.trim().toLowerCase())}`,

  // Public content (guides, blogs, SEO)
  RESOURCES: '/resources',
  /** Path for a single guide; use getResourceGuidePath(slug) for links. */
  RESOURCE_GUIDE: (slug: string) => `/resources/${slug}`,

  /** Free ads masterclass — email gate (landing). */
  WORKSHOP: '/workshop',
  /** Gated workshop video. */
  WORKSHOP_WATCH: '/workshop/watch',
  /** @deprecated Use `ROUTES.WORKSHOP` — redirects to `/workshop`. */
  WORKSHOP_RUN_ADS: '/workshop/run-ads',
  /** Signup with workshop funnel attribution (`?from=workshop`). */
  WORKSHOP_SIGNUP: '/signup?from=workshop',

  // Authentication routes
  AUTH: {
    LOGIN: '/login',
    SIGNUP: '/signup',
    /** PKCE `code` exchange (OAuth + password recovery). Use `?next=` for post-auth path. */
    CALLBACK: '/auth/callback',
    /** Shown after email/password sign-up when Supabase requires confirming email (no session yet). */
    CHECK_EMAIL: '/auth/check-email',
    /** After clicking the confirm link (same browser): session is set in callback, then user lands here before dashboard. */
    EMAIL_CONFIRMED: '/auth/email-confirmed',
    FORGOT_PASSWORD: '/auth/forgot-password',
    RESET_PASSWORD: '/auth/reset-password',
  },

  // Business profile routes
  BUSINESS: {
    PROFILE: '/business/:id',
    CREATE: '/business/create',
    EDIT: '/business/:id/edit',
    DASHBOARD: '/business/dashboard',
    BOOK: '/:slug/book',
    BOOK_SERVICE_DETAILS: '/:slug/book/details',
  },

  // Dashboard routes
  DASHBOARD: {
    MAIN: '/dashboard',
    /** Owner assistant: daily brief, suggested messages, and the activity log. */
    ASSISTANT: '/dashboard/assistant',
    /** Former teammate starts owner onboarding. */
    CREATE_OWN_SHOP: '/dashboard?createShop=1',
    BUSINESS_PROFILE: '/dashboard/business-profile',
    /** Edit booking tab and focus the shop address field. */
    BUSINESS_PROFILE_EDIT_SHOP_ADDRESS:
      '/dashboard/business-profile?mode=edit&tab=booking&focus=shop-address',
    SERVICES: '/dashboard/services',
    SERVICE_EDIT: '/dashboard/services/:serviceId',
    /** Owner: customer subscription plans offered on the booking link. */
    SUBSCRIPTIONS: '/dashboard/subscriptions',
    /** Owner: subscribers list (active, canceled, and the rest). */
    SUBSCRIPTIONS_SUBSCRIBERS: '/dashboard/subscriptions?tab=subscribers',
    /** Owner: create a subscription plan (wizard). */
    SUBSCRIPTIONS_NEW: '/dashboard/subscriptions/new',
    /** Owner: single subscription plan detail. */
    SUBSCRIPTIONS_DETAIL: (planId: string) =>
      `/dashboard/subscriptions/${encodeURIComponent(planId.trim())}`,
    /** Owner: subscribers for one plan. */
    SUBSCRIPTIONS_PLAN_SUBSCRIBERS: (planId: string) =>
      `/dashboard/subscriptions/${encodeURIComponent(planId.trim())}/subscribers`,
    /** Owner: edit a subscription plan (same wizard as create). */
    SUBSCRIPTIONS_EDIT: (planId: string) =>
      `/dashboard/subscriptions/${encodeURIComponent(planId.trim())}/edit`,
    /** Owner: single subscriber detail / support actions. */
    SUBSCRIPTIONS_SUBSCRIBER: (subscriberId: string) =>
      `/dashboard/subscriptions/subscribers/${encodeURIComponent(subscriberId.trim())}`,
    BOOKINGS: '/dashboard/bookings',
    /** Owner multi-job create appointment wizard. */
    BOOKINGS_NEW: '/dashboard/bookings/new',
    REVIEWS: '/dashboard/reviews',
    /** Owner: Google connect, review request destination, and related config. */
    REVIEWS_SETTINGS: '/dashboard/reviews/settings',
    /** Single review (owner dashboard). Pass UUID from your data layer. */
    REVIEW_DETAIL: (reviewId: string) =>
      `/dashboard/reviews/${encodeURIComponent(reviewId.trim())}`,
    QUOTES: '/dashboard/quotes',
    /** Pending customer quote requests (not full quotes until you create one). */
    QUOTES_REQUESTS: '/dashboard/quotes/requests',
    /** Single open request (same row as quotes DB; `customer_requested` + `requested`). */
    QUOTE_REQUEST_DETAIL: (requestId: string) =>
      `/dashboard/quotes/requests/${encodeURIComponent(requestId.trim())}`,
    QUOTES_NEW: '/dashboard/quotes/new',
    /** Single quote (owner dashboard). Pass UUID from your data layer. */
    QUOTE_DETAIL: (quoteId: string) =>
      `/dashboard/quotes/${encodeURIComponent(quoteId.trim())}`,
    QUOTE_EDIT: (quoteId: string) =>
      `/dashboard/quotes/${encodeURIComponent(quoteId.trim())}/edit`,
    INVOICES: '/dashboard/invoices',
    INVOICES_NEW: '/dashboard/invoices/new',
    /** New invoice already filled from an appointment. */
    INVOICES_NEW_FROM_BOOKING: (bookingId: string) =>
      `/dashboard/invoices/new?booking=${encodeURIComponent(bookingId.trim())}`,
    INVOICE: (invoiceId: string) =>
      `/dashboard/invoices/${encodeURIComponent(invoiceId.trim())}`,
    /** Owner: record and review shop expenses. */
    EXPENSES: '/dashboard/expenses',
    AVAILABILITY: '/dashboard/availability',
    CUSTOMERS: '/dashboard/customers',
    CUSTOMER: (customerId: string) =>
      `/dashboard/customers/${encodeURIComponent(customerId.trim())}`,
    /** Owner: add and manage teammates. */
    TEAM: '/dashboard/team',
    PAYMENTS: '/dashboard/payments',
    PAYMENTS_TRANSACTIONS: '/dashboard/payments/transactions',
    PAYMENTS_SETTINGS: '/dashboard/payments/settings',
    PAYMENTS_FEES: '/dashboard/payments/settings/fees',
    MARKETING: '/dashboard/marketing',
    MARKETING_PROMO_CODES_NEW: '/dashboard/marketing/promo-codes/new',
    MARKETING_PROMO_CODE_EDIT: (promoCodeId: string) =>
      `/dashboard/marketing/promo-codes/${encodeURIComponent(promoCodeId.trim())}/edit`,
    MARKETING_SALES_NEW: '/dashboard/marketing/sales/new',
    MARKETING_SALE_EDIT: (saleId: string) =>
      `/dashboard/marketing/sales/${encodeURIComponent(saleId.trim())}/edit`,
    SETTINGS: '/dashboard/settings',
    SETTINGS_ACCOUNT: '/dashboard/settings/account',
    SETTINGS_BOOKING: '/dashboard/settings/booking',
    SETTINGS_BILLING: '/dashboard/settings/billing',
    /** Install the booking page on the shop’s own website. */
    SETTINGS_WEBSITE: '/dashboard/settings/website',
    CONTACT: '/dashboard/contact',
    UPGRADE: '/dashboard/upgrade',
    /** Founder-only ad → paid conversion report. Not in dashboard nav. */
    INTERNAL_ACQUISITION: '/dashboard/internal/acquisition',
  },
} as const;

/**
 * Path prefixes that require a signed-in session (see `middleware.ts`).
 * - `/dashboard` covers every nested route (e.g. `/dashboard/quotes/requests/...`).
 * - Add another prefix only if you add a new authenticated area **outside** `/dashboard`.
 */
export const AUTH_REQUIRED_PATH_PREFIXES = ['/dashboard'] as const;

export const API_ROUTES = {
  /** Public: find marketplace businesses by city/state or ZIP. */
  MARKETPLACE_SEARCH: '/api/public/marketplace/search',
  /** Pro: Stripe Connect Express onboarding (Account Link); web cookies or Bearer (mobile). */
  STRIPE_CONNECT_ONBOARD: '/api/stripe/connect/onboard',
  /** Pro: refresh `payment_accounts` from Stripe (e.g. after Connect return on mobile). */
  STRIPE_CONNECT_SYNC: '/api/stripe/connect/sync',
  /** Pro: one-time URL to the connected account’s Stripe Express Dashboard. */
  STRIPE_CONNECT_EXPRESS_DASHBOARD: '/api/stripe/connect/express-dashboard',
  /**
   * Onboarding V2: mark onboarding complete + welcome-live email.
   * Web: cookies. Mobile: `Authorization: Bearer`. See `docs/contracts/mobile-onboarding-complete.md`.
   */
  ONBOARDING_V2_COMPLETE: '/api/onboarding-v2/complete',
  /** 2-step onboarding: save industry and trades. */
  ONBOARDING_V3_STEP1: '/api/onboarding-v3/step1',
  /** 2-step onboarding: name, link, phone, sample services, default hours. */
  ONBOARDING_V3_FINISH: '/api/onboarding-v3/finish',
  /** Owner closed the get-the-app pitch. */
  MARK_APP_PITCH_DISMISSED: '/api/profile/mark-app-pitch-dismissed',
  /** User skipped or finished the Assistant welcome modal. */
  ASSISTANT_WELCOME_SEEN: '/api/assistant/welcome-seen',
  /** Live booking-link availability check. */
  BUSINESS_SLUG_CHECK: '/api/business-profile/slug/check',
  /** Authenticated: Stripe Checkout session URL for Pro (web upgrade / billing). */
  STRIPE_CREATE_CHECKOUT_SESSION: '/api/stripe/create-checkout-session',
  /** Authenticated: Stripe Customer Portal session URL (manage subscription / payment method). */
  STRIPE_CREATE_PORTAL_SESSION: '/api/stripe/create-portal-session',
  /** Authenticated: charge the card on file for an open past-due bill. */
  STRIPE_REACTIVATE_SUBSCRIPTION: '/api/stripe/reactivate-subscription',
  /** Pro + Stripe connected: create/update `payment_settings` and turn on ServiceLink payments. */
  PAYMENTS_SERVICELINK_ENABLE: '/api/payments/servicelink/enable',
  /** Pro: PATCH checkout/deposits / turn ServiceLink payments off. */
  PAYMENTS_SERVICELINK_SETTINGS: '/api/payments/servicelink/settings',
  /**
   * Owner: create a one-time walk-up Stripe Checkout URL (amount + note).
   * Mobile: Home → Create payment → Payment link.
   */
  PAYMENTS_LINK: '/api/payments/link',
  /**
   * Owner: walk-up Tap to Pay PaymentIntent (amount + note, no booking).
   * Mobile: Home → Create payment → Tap to pay.
   */
  PAYMENTS_TAP_TO_PAY_INTENT: '/api/payments/tap-to-pay/intent',
  /**
   * Owner: merchant-scoped Stripe Terminal connection token (app warm-up).
   * Walk-up collection uses this, not the booking token.
   */
  PAYMENTS_TAP_TO_PAY_CONNECTION_TOKEN:
    '/api/payments/tap-to-pay/connection-token',
  /**
   * Owner: connected-account activity (balance + payments, refunds, payouts).
   * Mobile: Payments → Transactions.
   */
  PAYMENTS_TRANSACTIONS: '/api/payments/transactions',
  /**
   * Owner: completed-job earnings (same model as mobile Payments → Revenue).
   */
  PAYMENTS_REVENUE: '/api/payments/revenue',
  CUSTOMERS: '/api/customers',
  CUSTOMERS_IMPORT: '/api/customers/import',
  /** Completed visits for one customer, newest first. */
  customerVisits: (customerId: string) =>
    `/api/customers/${encodeURIComponent(customerId.trim())}/visits`,
  /** Saved vehicles for one customer. Vehicle shops only. */
  customerVehicles: (customerId: string) =>
    `/api/customers/${encodeURIComponent(customerId.trim())}/vehicles`,
  customerVehicle: (customerId: string, vehicleId: string) =>
    `/api/customers/${encodeURIComponent(customerId.trim())}/vehicles/${encodeURIComponent(vehicleId.trim())}`,
  /**
   * Owner/manager: Assistant action items for today (reviews + check-ins).
   * Auth: Bearer (mobile) or cookie (web). Requires customers.read.
   */
  ASSISTANT_TODAY: '/api/assistant/today',
  /** Owner/manager: monthly Assistant text usage (beta cap). */
  ASSISTANT_USAGE: '/api/assistant/usage',
  /** Owner/manager: log Skip decisions (no SMS). Requires customers.write. */
  ASSISTANT_SKIP: '/api/assistant/skip',
  /**
   * Owner/manager: accept Send — reserves quota + logs `sent` (SMS later).
   * Requires customers.write.
   */
  ASSISTANT_SEND: '/api/assistant/send',
  /**
   * Owner/manager: mint unique review invite URLs for Prepare drafts.
   * Requires customers.read.
   */
  ASSISTANT_REVIEW_LINKS: '/api/assistant/review-links',
  /** Shop bookings list (owner or active member). */
  AVAILABILITY_BOOKINGS: '/api/availability/bookings',
  availabilityBooking: (bookingId: string) =>
    `/api/availability/bookings/${encodeURIComponent(bookingId.trim())}`,
  /** Owner + active teammates who can be assigned to a booking. */
  AVAILABILITY_BOOKING_ASSIGNEES: '/api/availability/bookings/assignees',
  /** Set or clear the worker on a booking. */
  availabilityBookingAssignee: (bookingId: string) =>
    `/api/availability/bookings/${encodeURIComponent(bookingId.trim())}/assignee`,
  /** Owner: list teammates + pending invites. PATCH updates the invite name. */
  TEAM_MEMBERS: '/api/team/members',
  /** Owner: send or resend a team invite email. */
  TEAM_INVITES: '/api/team/invites',
  /** Signed-in invitee: accept a team invite token. */
  TEAM_INVITE_ACCEPT: '/api/team/invites/accept',
  /** Owner: revoke a pending invite or remove an active member. */
  TEAM_REMOVE: '/api/team/remove',
  /** Owner: memberships state (plans). */
  MEMBERSHIPS: '/api/memberships',
  /** Owner: create a membership plan. */
  MEMBERSHIPS_PLANS: '/api/memberships/plans',
  /** Owner: update a membership plan. */
  MEMBERSHIPS_PLAN: (planId: string) =>
    `/api/memberships/plans/${encodeURIComponent(planId.trim())}`,
  /** Owner: list customer memberships (subscribers). */
  MEMBERSHIPS_SUBSCRIBERS: '/api/memberships/subscribers',
  /** Owner: one subscriber — get, cancel, portal link. */
  MEMBERSHIPS_SUBSCRIBER: (subscriberId: string) =>
    `/api/memberships/subscribers/${encodeURIComponent(subscriberId.trim())}`,
  /** Public: signed token → Stripe Connect Customer Portal (manage / cancel). */
  PUBLIC_MEMBERSHIPS_PORTAL: '/api/public/memberships/portal',
  /** Public: email a manage/cancel link for an existing membership. */
  PUBLIC_MEMBERSHIPS_MANAGE_LINK: '/api/public/memberships/manage-link',
  /** Owner: toggle `accept_quote_req` on current business. */
  BUSINESS_PROFILE_ACCEPT_QUOTE_REQUESTS:
    '/api/business-profile/accept-quote-requests',
  /** Owner: upsert primary mobile service area (city + radius). */
  BUSINESS_PROFILE_SERVICE_AREA: '/api/business-profile/service-area',
  /** Public: customer submits “request quote” from profile. */
  PUBLIC_QUOTE_REQUEST: '/api/public/quote-request',
  /** Owner: list quotes or create and send a new quote. */
  QUOTES: '/api/quotes',
  /** Owner: list invoices or save a new draft. */
  INVOICES: '/api/invoices',
  /** Owner: list shop expenses or record one. */
  EXPENSES: '/api/expenses',
  /** Owner: update or remove one expense. */
  EXPENSE: (expenseId: string) =>
    `/api/expenses/${encodeURIComponent(expenseId.trim())}`,
  /** Owner: email an invoice and publish its short link. */
  INVOICES_SEND: '/api/invoices/send',
  /** Public: start Stripe Checkout for a sent invoice. */
  PUBLIC_INVOICE_CHECKOUT: '/api/public/invoices/checkout',
  /** Owner: update one draft, or delete the invoice in any status. */
  INVOICE: (invoiceId: string) =>
    `/api/invoices/${encodeURIComponent(invoiceId.trim())}`,
  /** Owner: mark a sent invoice paid after cash or another off-app payment. */
  INVOICE_MARK_PAID: (invoiceId: string) =>
    `/api/invoices/${encodeURIComponent(invoiceId.trim())}/paid`,
  /** Owner: void a sent invoice. The number and public link stay. */
  INVOICE_VOID: (invoiceId: string) =>
    `/api/invoices/${encodeURIComponent(invoiceId.trim())}/void`,
  /** Owner: download the sent, paid, or void bill as a PDF. */
  INVOICE_PDF: (invoiceId: string) =>
    `/api/invoices/${encodeURIComponent(invoiceId.trim())}/pdf`,
  QUOTE_SEND: '/api/quotes/send',
  /** Owner: read, edit, or delete one quote. */
  QUOTE_DETAIL: (quoteId: string) =>
    `/api/quotes/${encodeURIComponent(quoteId.trim())}`,
  /** Public: start Stripe Checkout for a booking payment (deposit or full). */
  PUBLIC_BOOKING_CHECKOUT: '/api/public/booking-checkout',
  /** Public: start Stripe Checkout (subscription) for a membership plan price. */
  PUBLIC_MEMBERSHIPS_CHECKOUT: '/api/public/memberships/checkout',
  /** Public: CRM address/vehicle lookup for membership subscribe / visit. */
  PUBLIC_MEMBERSHIPS_CUSTOMER_SNAPSHOT:
    '/api/public/memberships/customer-snapshot',
  /** Public: member books next period visit with signed token. */
  PUBLIC_MEMBERSHIPS_VISIT: '/api/public/memberships/visit',
  /** Public: fetch booking payment summary after successful checkout return. */
  PUBLIC_BOOKING_CHECKOUT_SUMMARY: '/api/public/booking-checkout-summary',
  /** Public: returning-customer saved vehicles/pets for the book flow. */
  PUBLIC_CUSTOMER_ASSETS: '/api/public/customer-assets',
  /** Public: fill booking contact from a phone that already booked here. */
  PUBLIC_BOOKING_RETURNING_CUSTOMER: '/api/public/bookings/returning-customer',
  /** Public: validate a promo code for booking checkout preview. */
  PUBLIC_PROMO_CODE_VALIDATE: '/api/public/promo-codes/validate',
  /** Public: submit a ServiceLink review from the appointment hub. */
  PUBLIC_APPOINTMENT_HUB_REVIEW: '/api/public/appointment-hub/review',
  /** Public: start Stripe Checkout for an appointment hub deposit. */
  PUBLIC_APPOINTMENT_HUB_CHECKOUT: '/api/public/appointment-hub/checkout',
  /** Public: subscribed ICS feed for a business (path includes signed token). */
  CALENDAR_FEED: (token: string) => `/api/calendar/feed/${token}`,
  /** Owner session: JSON with `httpsUrl` + `webcalUrl` for the ICS feed. */
  CALENDAR_FEED_LINK: '/api/calendar/feed/link',
  /** Owner: send an existing `requested` or `draft` quote (e.g. from customer request). */
  QUOTE_SEND_EXISTING: (quoteId: string) =>
    `/api/quotes/${encodeURIComponent(quoteId.trim())}/send`,
  /**
   * Authenticated: permanently delete the current user's account.
   * Method: DELETE. Body: `{ confirmEmail }`. Auth via cookie or
   * `Authorization: Bearer <supabase access token>` (mobile).
   */
  ACCOUNT: '/api/account',
  /** Public contact form (landing /contact page). */
  CONTACT: '/api/contact',
  /** Public: capture email for `/workshop` gate access. */
  WORKSHOP_REGISTER: '/api/workshop/register',
  /** Public: record funnel step for a workshop lead (video view, signup click). */
  WORKSHOP_TRACK: '/api/workshop/track',
  /** Public: mark workshop lead as signed up (matched by email). */
  WORKSHOP_CONVERTED: '/api/workshop/converted',
  /** Authenticated: write-once signup source attribution. */
  MARKETING_ATTRIBUTION_SIGNUP: '/api/attribution/signup',
  /** Internal: first-touch signup → paid Pro conversion report. */
  INTERNAL_ATTRIBUTION_PAID_CONVERSIONS:
    '/api/internal/attribution/paid-conversions',
  /** Vercel Cron: day-before owner appointment reminder. */
  INTERNAL_CRON_BOOKING_REMINDERS: '/api/internal/cron/booking-reminders',
  /** Vercel Cron: expire appointment requests whose day has passed. */
  INTERNAL_CRON_APPOINTMENT_REQUEST_EXPIRATIONS:
    '/api/internal/cron/appointment-request-expirations',
  /** Owner: start Google Business Profile OAuth (reviews connect). */
  REVIEWS_GOOGLE_CONNECT: '/api/reviews/google/connect',
  /** Google OAuth redirect target for Business Profile connect. */
  REVIEWS_GOOGLE_CALLBACK: '/api/reviews/google/callback',
  /** Owner: whether this business has a Google Business connection. */
  REVIEWS_GOOGLE_STATUS: '/api/reviews/google/status',
  /** Owner: find/save the Google listing on an existing connection. */
  REVIEWS_GOOGLE_SYNC: '/api/reviews/google/sync',
  /** Owner: import Google reviews for the connected listing. */
  REVIEWS_GOOGLE_PULL: '/api/reviews/google/pull',
  /** Owner: disconnect Google and clear imported Google reviews. */
  REVIEWS_GOOGLE_DISCONNECT: '/api/reviews/google/disconnect',
  /** Owner: review request destination (ServiceLink vs Google). */
  REVIEWS_SETTINGS: '/api/reviews/settings',
  /** Vercel Cron: unanswered quote requests in the 3-day follow-up window. */
  INTERNAL_CRON_QUOTE_REQUEST_FOLLOW_UPS:
    '/api/internal/cron/quote-request-follow-ups',
  /** Vercel Cron: unanswered sent quotes — one customer email + SMS after 2–3 days. */
  INTERNAL_CRON_QUOTE_CUSTOMER_REMINDERS:
    '/api/internal/cron/quote-customer-reminders',
  /** Vercel Cron: refresh Google reviews for connected businesses. */
  INTERNAL_CRON_GOOGLE_REVIEW_PULLS: '/api/internal/cron/google-review-pulls',
  /** Vercel Cron: setup emails for owners who have not finished onboarding. */
  INTERNAL_CRON_ONBOARDING_EMAILS: '/api/internal/cron/onboarding-emails',
} as const;

export const PUBLIC_ROUTES = [
  ROUTES.HOME,
  ROUTES.FEATURES,
  ROUTES.PRICING,
  ROUTES.ABOUT,
  ROUTES.CONTACT,
] as const;

export const AUTH_ROUTES = Object.values(ROUTES.AUTH) as readonly string[];
export const DASHBOARD_ROUTES = Object.values(
  ROUTES.DASHBOARD
) as readonly string[];

/** Query flag: business owner booking on a customer's behalf (dashboard → book flow). */
export const OWNER_MANUAL_BOOKING_FOR = 'owner' as const;

/** Query key for locale across `/[slug]/book` and `/[slug]/book/details` (funnel only). */
export const PUBLIC_BOOKING_FLOW_LANG_QUERY = 'lang' as const;

/**
 * Query key that tags which channel sent a visitor to a public profile
 * (`?ref=marketplace`). Middleware converts it to a cookie and strips it from
 * the URL; see `features/booking-attribution`.
 */
export const BOOKING_REFERRAL_QUERY = 'ref' as const;

/** Single source of truth: add a code here, then add catalog + BCP 47 + API overrides. */
export const PUBLIC_BOOKING_FLOW_LOCALES = ['en', 'es'] as const;

export type PublicBookingFlowLocale =
  (typeof PUBLIC_BOOKING_FLOW_LOCALES)[number];

/** Default funnel locale (clean URLs omit `?lang=` for this code). */
export const DEFAULT_PUBLIC_BOOKING_FLOW_LOCALE: PublicBookingFlowLocale =
  PUBLIC_BOOKING_FLOW_LOCALES[0];

/** Short labels for the public profile language toggle (extend when adding locales). */
export const PUBLIC_BOOKING_FLOW_LOCALE_SHORT_LABEL: Record<
  PublicBookingFlowLocale,
  string
> = {
  en: 'EN',
  es: 'ES',
};

export function isPublicBookingFlowLocale(
  value: string | null | undefined
): value is PublicBookingFlowLocale {
  return (
    typeof value === 'string' &&
    (PUBLIC_BOOKING_FLOW_LOCALES as readonly string[]).includes(value)
  );
}

function appendPublicBookingFlowLang(
  q: URLSearchParams,
  lang?: PublicBookingFlowLocale | null
) {
  if (!lang || lang === DEFAULT_PUBLIC_BOOKING_FLOW_LOCALE) return;
  if (!isPublicBookingFlowLocale(lang)) return;
  q.set(PUBLIC_BOOKING_FLOW_LANG_QUERY, lang);
}

/** Owner book picker sub-screen restored via `?entry=` after leaving service details. */
export type OwnerBookEntryQuery = 'services';

/** Public booking flow (V1 request or V2 availability), same path customers use. */
export function getBusinessBookPath(
  businessSlug: string,
  options?: {
    forOwner?: boolean;
    lang?: PublicBookingFlowLocale | null;
    /** Owner-only: open the saved-services list instead of the choice screen. */
    entry?: OwnerBookEntryQuery | null;
    /**
     * Public multi-job: customer is adding another service to the current visit.
     * Without this, a fresh book start clears the visit cart.
     */
    addJob?: boolean;
  }
): string {
  const s = businessSlug.trim();
  if (!s) return ROUTES.DASHBOARD.BOOKINGS;
  const base = `/${encodeURIComponent(s)}/book`;
  const q = new URLSearchParams();
  if (options?.forOwner) {
    q.set('for', OWNER_MANUAL_BOOKING_FOR);
  }
  if (options?.forOwner && options.entry === 'services') {
    q.set('entry', 'services');
  }
  if (options?.addJob) {
    q.set('addJob', '1');
  }
  appendPublicBookingFlowLang(q, options?.lang);
  const qs = q.toString();
  return qs ? `${base}?${qs}` : base;
}

export function getBusinessBookCustomScheduleUrl(
  businessSlug: string,
  params: {
    serviceName: string;
    priceCents?: number;
    durationMinutes: number;
    notes?: string;
    forOwner?: boolean;
    lang?: PublicBookingFlowLocale | null;
  }
): string {
  const slug = businessSlug.trim();
  const name = params.serviceName.trim();
  const duration = Math.max(1, Math.round(params.durationMinutes));
  if (!slug || !name || !Number.isFinite(duration)) {
    return ROUTES.DASHBOARD.BOOKINGS;
  }
  const q = new URLSearchParams();
  q.set('customJob', '1');
  q.set('customServiceName', name);
  q.set('customServiceDurationMinutes', String(duration));
  if (params.priceCents != null && Number.isFinite(params.priceCents)) {
    q.set('customServicePriceCents', String(Math.max(0, params.priceCents)));
  }
  if (params.notes?.trim()) {
    q.set('customJobNotes', params.notes.trim());
  }
  if (params.forOwner) {
    q.set('for', OWNER_MANUAL_BOOKING_FOR);
  }
  appendPublicBookingFlowLang(q, params.lang);
  return `/${encodeURIComponent(slug)}/book?${q.toString()}`;
}

/**
 * Service + optional add-ons step before the availability calendar.
 * Use `getBusinessBookDetailsUrl` when add-on IDs must be preserved (e.g. back navigation).
 */
export function getBusinessBookDetailsPath(
  businessSlug: string,
  serviceId: string,
  options?: {
    forOwner?: boolean;
    lang?: PublicBookingFlowLocale | null;
    /** Append to current public multi-job visit cart. */
    addJob?: boolean;
    /** Replace the sole visit job and keep contact/schedule draft. */
    editVisit?: boolean;
  }
): string {
  return getBusinessBookDetailsUrl(businessSlug, {
    serviceId,
    forOwner: options?.forOwner,
    lang: options?.lang,
    addJob: options?.addJob,
    editVisit: options?.editVisit,
  });
}

/**
 * Booking v2 service setup. Legacy `/book/details` stays in place.
 * Flip `PUBLIC_BOOKING_V2_ENABLED` to send customers back to the current flow.
 */
export function getBusinessBookV2SetupUrl(
  businessSlug: string,
  params: {
    serviceId: string;
    lang?: PublicBookingFlowLocale | null;
    /** Append this service to the current visit instead of starting a new one. */
    add?: boolean;
    /** Replace this cart item when saving. */
    editIndex?: number;
  }
): string {
  const slug = businessSlug.trim();
  const sid = params.serviceId.trim();
  if (!slug || !sid) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams({ serviceId: sid });
  if (params.add) q.set('add', '1');
  if (
    params.editIndex != null &&
    Number.isInteger(params.editIndex) &&
    params.editIndex >= 0
  ) {
    q.set('edit', String(params.editIndex));
  }
  appendPublicBookingFlowLang(q, params.lang);
  const qs = q.toString();
  return `/${encodeURIComponent(slug)}/book/v2?${qs}`;
}

/** Booking v2 services list for adding another service. Cancel returns to the cart. */
export function getBusinessBookV2ServicesUrl(
  businessSlug: string,
  params?: { lang?: PublicBookingFlowLocale | null }
): string {
  const slug = businessSlug.trim();
  if (!slug) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams({ add: '1' });
  appendPublicBookingFlowLang(q, params?.lang);
  return `/${encodeURIComponent(slug)}/book/v2?${q.toString()}`;
}

/** Booking v2 confirmation after review. */
export function getBusinessBookV2BookedUrl(
  businessSlug: string,
  params?: { lang?: PublicBookingFlowLocale | null }
): string {
  const slug = businessSlug.trim();
  if (!slug) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams();
  appendPublicBookingFlowLang(q, params?.lang);
  const qs = q.toString();
  return `/${encodeURIComponent(slug)}/book/v2/booked${qs ? `?${qs}` : ''}`;
}

/** Booking v2 review and pay step. */
export function getBusinessBookV2ReviewUrl(
  businessSlug: string,
  params?: { lang?: PublicBookingFlowLocale | null }
): string {
  const slug = businessSlug.trim();
  if (!slug) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams();
  appendPublicBookingFlowLang(q, params?.lang);
  const qs = q.toString();
  return `/${encodeURIComponent(slug)}/book/v2/review${qs ? `?${qs}` : ''}`;
}

/** Booking v2 customer details step. */
export function getBusinessBookV2DetailsUrl(
  businessSlug: string,
  params?: { lang?: PublicBookingFlowLocale | null }
): string {
  const slug = businessSlug.trim();
  if (!slug) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams();
  appendPublicBookingFlowLang(q, params?.lang);
  const qs = q.toString();
  return `/${encodeURIComponent(slug)}/book/v2/details${qs ? `?${qs}` : ''}`;
}

/** Booking v2 place step. Only used when the business offers shop and mobile. */
export function getBusinessBookV2PlaceUrl(
  businessSlug: string,
  params?: { lang?: PublicBookingFlowLocale | null }
): string {
  const slug = businessSlug.trim();
  if (!slug) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams();
  appendPublicBookingFlowLang(q, params?.lang);
  const qs = q.toString();
  return `/${encodeURIComponent(slug)}/book/v2/place${qs ? `?${qs}` : ''}`;
}

/** Booking v2 pick-a-time step. */
export function getBusinessBookV2TimeUrl(
  businessSlug: string,
  params?: { lang?: PublicBookingFlowLocale | null }
): string {
  const slug = businessSlug.trim();
  if (!slug) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams();
  appendPublicBookingFlowLang(q, params?.lang);
  const qs = q.toString();
  return `/${encodeURIComponent(slug)}/book/v2/time${qs ? `?${qs}` : ''}`;
}

/** Booking v2 cart. */
export function getBusinessBookV2CartUrl(
  businessSlug: string,
  params?: { lang?: PublicBookingFlowLocale | null }
): string {
  const slug = businessSlug.trim();
  if (!slug) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams();
  appendPublicBookingFlowLang(q, params?.lang);
  const qs = q.toString();
  return `/${encodeURIComponent(slug)}/book/v2/cart${qs ? `?${qs}` : ''}`;
}

export type BookDetailsStepQuery = 'price' | 'addons' | 'location';

export type BookServiceLocationTypeQuery = 'mobile' | 'shop';

export function parseBookServiceLocationTypeQuery(
  value: string | null | undefined
): BookServiceLocationTypeQuery | undefined {
  return value === 'mobile' || value === 'shop' ? value : undefined;
}

export function getBusinessBookDetailsUrl(
  businessSlug: string,
  params: {
    serviceId: string;
    addOnIds?: string;
    /** Restores chosen multi-price option when linking back from the calendar step. */
    priceOptionId?: string;
    /** Which details sub-step to open (`price` | `addons` | `location`). */
    detailsStep?: BookDetailsStepQuery;
    /** Mobile vs shop when business offers both (restored on back navigation). */
    serviceLocationType?: BookServiceLocationTypeQuery;
    forOwner?: boolean;
    lang?: PublicBookingFlowLocale | null;
    /** Append to current public multi-job visit cart (do not clear). */
    addJob?: boolean;
    /** Replace the sole visit job and keep contact/schedule draft. */
    editVisit?: boolean;
  }
): string {
  const slug = businessSlug.trim();
  const sid = params.serviceId.trim();
  if (!slug || !sid) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams({ serviceId: sid });
  if (params.addOnIds?.trim()) {
    q.set('addOnIds', params.addOnIds.trim());
  }
  if (params.priceOptionId?.trim()) {
    q.set('priceOptionId', params.priceOptionId.trim());
  }
  if (
    params.detailsStep === 'addons' ||
    params.detailsStep === 'price' ||
    params.detailsStep === 'location'
  ) {
    q.set('detailsStep', params.detailsStep);
  }
  if (
    params.serviceLocationType === 'mobile' ||
    params.serviceLocationType === 'shop'
  ) {
    q.set('serviceLocationType', params.serviceLocationType);
  }
  if (params.forOwner) {
    q.set('for', OWNER_MANUAL_BOOKING_FOR);
  }
  if (params.addJob) {
    q.set('addJob', '1');
  }
  if (params.editVisit) {
    q.set('editVisit', '1');
  }
  appendPublicBookingFlowLang(q, params.lang);
  return `/${encodeURIComponent(slug)}/book/details?${q.toString()}`;
}

/**
 * Multi-job public visit calendar (`/book?visit=1`). Jobs live in sessionStorage.
 */
export function getBusinessBookVisitUrl(
  businessSlug: string,
  params?: {
    serviceLocationType?: BookServiceLocationTypeQuery;
    lang?: PublicBookingFlowLocale | null;
    checkout?: string;
    session_id?: string;
  }
): string {
  const slug = businessSlug.trim();
  if (!slug) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams();
  q.set('visit', '1');
  if (
    params?.serviceLocationType === 'mobile' ||
    params?.serviceLocationType === 'shop'
  ) {
    q.set('serviceLocationType', params.serviceLocationType);
  }
  if (params?.checkout?.trim()) {
    q.set('checkout', params.checkout.trim());
  }
  if (params?.session_id?.trim()) {
    q.set('session_id', params.session_id.trim());
  }
  appendPublicBookingFlowLang(q, params?.lang);
  return `/${encodeURIComponent(slug)}/book?${q.toString()}`;
}

export function getBusinessBookScheduleUrl(
  businessSlug: string,
  params: {
    serviceId: string;
    priceOptionId?: string;
    addOnIds?: string;
    detailsStep?: BookDetailsStepQuery;
    /** Mobile vs shop when business offers both. */
    serviceLocationType?: BookServiceLocationTypeQuery;
    /** When set, calendar opens after skipping configure (server redirect). */
    skipDetails?: boolean;
    forOwner?: boolean;
    checkout?: string;
    session_id?: string;
    lang?: PublicBookingFlowLocale | null;
  }
): string {
  const slug = businessSlug.trim();
  const sid = params.serviceId.trim();
  if (!slug || !sid) return ROUTES.DASHBOARD.BOOKINGS;
  const q = new URLSearchParams();
  q.set('serviceId', sid);
  if (params.priceOptionId?.trim()) {
    q.set('priceOptionId', params.priceOptionId.trim());
  }
  if (params.addOnIds?.trim()) {
    q.set('addOnIds', params.addOnIds.trim());
  }
  if (
    params.detailsStep === 'addons' ||
    params.detailsStep === 'price' ||
    params.detailsStep === 'location'
  ) {
    q.set('detailsStep', params.detailsStep);
  }
  if (
    params.serviceLocationType === 'mobile' ||
    params.serviceLocationType === 'shop'
  ) {
    q.set('serviceLocationType', params.serviceLocationType);
  }
  if (params.skipDetails) {
    q.set('skipDetails', '1');
  }
  if (params.forOwner) {
    q.set('for', OWNER_MANUAL_BOOKING_FOR);
  }
  if (params.checkout?.trim()) {
    q.set('checkout', params.checkout.trim());
  }
  if (params.session_id?.trim()) {
    q.set('session_id', params.session_id.trim());
  }
  appendPublicBookingFlowLang(q, params.lang);
  return `/${encodeURIComponent(slug)}/book?${q.toString()}`;
}

/**
 * Public marketing profile `/{slug}` — adds `?lang=` for non-default funnel
 * locales and `?ref=` when the link comes from a tracked channel.
 */
export function getPublicBusinessProfilePath(
  businessSlug: string,
  options?: { lang?: PublicBookingFlowLocale | null; ref?: string | null }
): string {
  const s = businessSlug.trim();
  if (!s) return '/';
  const base = `/${encodeURIComponent(s)}`;
  const q = new URLSearchParams();
  appendPublicBookingFlowLang(q, options?.lang);
  const ref = options?.ref?.trim();
  if (ref) q.set(BOOKING_REFERRAL_QUERY, ref);
  const query = q.toString();
  return query ? `${base}?${query}` : base;
}

/** Marketplace city SEO page `/find-detailers/{city-slug}`. */
export function getFindDetailersCityPath(citySlug: string): string {
  const slug = citySlug.trim().toLowerCase();
  if (!slug) return ROUTES.FIND_DETAILERS;
  return ROUTES.FIND_DETAILERS_CITY(slug);
}

/** Public “request quote” wizard `/{slug}/quote` — adds `?lang=` for non-default locales. */
export function getPublicQuoteRequestPath(
  businessSlug: string,
  options?: { lang?: PublicBookingFlowLocale | null }
): string {
  const s = businessSlug.trim();
  if (!s) return '/';
  const base = `/${encodeURIComponent(s)}/quote`;
  const lang = options?.lang;
  if (!lang || lang === DEFAULT_PUBLIC_BOOKING_FLOW_LOCALE) return base;
  return `${base}?${PUBLIC_BOOKING_FLOW_LANG_QUERY}=${lang}`;
}

/**
 * Public membership subscribe step `/{slug}/subscribe?planId=`.
 * Price is chosen in the flow when the plan has more than one.
 */
export function getPublicMembershipSubscribePath(
  businessSlug: string,
  options: {
    planId: string;
    priceId?: string | null;
    lang?: PublicBookingFlowLocale | null;
  }
): string {
  const s = businessSlug.trim();
  const planId = options.planId.trim();
  const priceId = options.priceId?.trim() ?? '';
  if (!s || !planId) return '/';
  const q = new URLSearchParams();
  q.set('planId', planId);
  if (priceId) q.set('priceId', priceId);
  appendPublicBookingFlowLang(q, options.lang);
  return `/${encodeURIComponent(s)}/subscribe?${q.toString()}`;
}

/**
 * Public membership next-visit scheduler `/{slug}/membership/visit?token=`.
 * Token is the same HMAC shape as manage links (`membershipId.sig`).
 */
export function getPublicMembershipVisitPath(
  businessSlug: string,
  token: string,
  options?: { lang?: PublicBookingFlowLocale | null }
): string {
  const s = businessSlug.trim();
  const t = token.trim();
  if (!s || !t) return '/';
  const q = new URLSearchParams();
  q.set('token', t);
  appendPublicBookingFlowLang(q, options?.lang);
  return `/${encodeURIComponent(s)}/membership/visit?${q.toString()}`;
}

/**
 * Stripe Customer Portal `return_url` path after manage/cancel.
 * Lands on the public booking link Subscriptions tab.
 */
export function getPublicMembershipPortalReturnPath(
  businessSlug: string
): string {
  const base = getPublicBusinessProfilePath(businessSlug);
  if (base === '/') return '/';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}tab=subscriptions`;
}

/**
 * Customer-facing maintenance enrollment review link (raw URL-safe token in path).
 * Server resolves `customer_link_token_hash` = SHA-256 hex of the raw token.
 */
export function getPublicMaintenanceEnrollmentPath(token: string): string {
  const t = token.trim();
  if (!t) return '/maintenance/e';
  return `/maintenance/e/${encodeURIComponent(t)}`;
}

/**
 * Customer-facing review form (raw URL-safe token in path).
 * Server resolves `review_invites.link_token_hash` = SHA-256 hex of the raw token.
 */
export function getPublicReviewPath(token: string): string {
  const t = token.trim();
  if (!t) return '/review';
  return `/review/${encodeURIComponent(t)}`;
}

/** Team invite accept page (raw URL-safe token in path). */
export function getTeamInvitePath(token: string): string {
  const t = token.trim();
  if (!t) return '/team/invite';
  return `/team/invite/${encodeURIComponent(t)}`;
}

export function isTeamInvitePath(path: string): boolean {
  const pathname = path.split('?')[0] ?? '';
  return /^\/team\/invite\/[A-Za-z0-9_-]+$/.test(pathname);
}

/** Customer-facing booking invoice / receipt page (opaque public_token in path). */
export function getPublicInvoicePath(publicToken: string): string {
  const t = publicToken.trim();
  if (!t) return '/i';
  return `/i/${encodeURIComponent(t)}`;
}

/** Short customer bill link (`/b/{shortCode}`). Separate from receipt `/r/`. */
export function getPublicBillPath(shortCode: string): string {
  const c = shortCode.trim();
  if (!c) return '/b';
  return `/b/${encodeURIComponent(c)}`;
}

/** Short branded receipt link for SMS/email (`/r/{shortCode}`). */
export function getPublicInvoiceShortPath(shortCode: string): string {
  const c = shortCode.trim();
  if (!c) return '/r';
  return `/r/${encodeURIComponent(c)}`;
}

/** Short branded create-payment link (`/p/{shortCode}`). */
export function getPublicPaymentLinkPath(shortCode: string): string {
  const c = shortCode.trim();
  if (!c) return '/p';
  return ROUTES.PAY_LINK(c);
}

/**
 * Customer appointment hub (`/a/{code}`).
 * One live page per visit: status, payment, and post-job actions.
 */
export function getPublicAppointmentHubPath(code: string): string {
  const c = code.trim();
  if (!c) return '/a';
  return `/a/${encodeURIComponent(c)}`;
}

/** Owner New appointment wizard with membership visit prefill query params. */
export function getOwnerCreateAppointmentPath(args: {
  membershipId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  notes?: string | null;
  planName: string;
  visitDurationMinutes: number;
}): string {
  const q = new URLSearchParams();
  q.set('membershipId', args.membershipId.trim());
  q.set('name', args.name.trim());
  const email = args.email?.trim();
  if (email && email !== '—') q.set('email', email);
  const phone = args.phone?.trim();
  if (phone) {
    const normalized = normalizeUsPhoneDigits(phone);
    if (normalized) q.set('phone', normalized);
  }
  const notes = args.notes?.trim();
  if (notes) q.set('notes', notes);
  q.set('planName', args.planName.trim());
  q.set(
    'durationMinutes',
    String(Math.max(30, Math.round(args.visitDurationMinutes)))
  );
  return `${ROUTES.DASHBOARD.BOOKINGS_NEW}?${q.toString()}`;
}

/** Owner New booking wizard with a customer profile prefilled. */
export function getOwnerCreateAppointmentForCustomerPath(
  customerId: string
): string {
  const id = customerId.trim();
  if (!id) return ROUTES.DASHBOARD.BOOKINGS_NEW;
  const q = new URLSearchParams();
  q.set('customerId', id);
  return `${ROUTES.DASHBOARD.BOOKINGS_NEW}?${q.toString()}`;
}
