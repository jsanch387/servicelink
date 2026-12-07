/* eslint-disable @typescript-eslint/no-explicit-any */
import { createBrowserClient } from '@supabase/ssr';

// Client-side Supabase client (for use in React components)
export const createClient = () => {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieEncoding: 'raw',
    }
  );
};

export type PaymentAccountOnboardingStatus =
  | 'not_started'
  | 'in_progress'
  | 'complete'
  | 'restricted';

/** JSON value for jsonb columns (Supabase-style). */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// Types for our database (we'll expand this as we build out our schema)
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          user_id: string;
          full_name: string | null;
          onboarding_step: number;
          onboarding_status: 'not_started' | 'in_progress' | 'completed';
          /** Set once, the first time setup is finished. */
          onboarding_completed_at: string | null;
          /** NULL and v2 are the 5-step flow. v3 is the 2-step flow. */
          onboarding_flow: 'v2' | 'v3' | null;
          /** Client the account was created on. */
          signup_platform: 'web' | 'ios' | 'android' | null;
          /** Set when the owner closes the get-the-app pitch. */
          app_pitch_dismissed_at: string | null;
          created_at: string;
          updated_at: string;
          subscription_tier: string;
          subscription_status: string | null;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          subscription_current_period_end: string | null;
          subscription_cancel_at_period_end: boolean;
          subscription_billing_interval: string | null;
          subscription_canceled_at: string | null;
          subscription_ended_at: string | null;
          last_payment_failed_at: string | null;
          payment_failed_email_sent_at: string | null;
          pro_welcome_email_sent_at: string | null;
          profile_welcome_modal_seen: boolean;
          /** True after Skip / Get started on the Assistant welcome modal. */
          assistant_welcome_seen: boolean;
          /** Live Stripe plan while access is granted: `pro` or `team`. */
          subscription_plan: string | null;
        };
        Insert: {
          user_id: string;
          full_name?: string | null;
          onboarding_step?: number;
          onboarding_status?: 'not_started' | 'in_progress' | 'completed';
          onboarding_completed_at?: string | null;
          onboarding_flow?: 'v2' | 'v3' | null;
          signup_platform?: 'web' | 'ios' | 'android' | null;
          app_pitch_dismissed_at?: string | null;
          created_at?: string;
          updated_at?: string;
          subscription_tier?: string;
          subscription_status?: string | null;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          subscription_current_period_end?: string | null;
          subscription_cancel_at_period_end?: boolean;
          subscription_billing_interval?: string | null;
          subscription_canceled_at?: string | null;
          subscription_ended_at?: string | null;
          last_payment_failed_at?: string | null;
          payment_failed_email_sent_at?: string | null;
          pro_welcome_email_sent_at?: string | null;
          profile_welcome_modal_seen?: boolean;
          assistant_welcome_seen?: boolean;
          subscription_plan?: string | null;
        };
        Update: {
          user_id?: string;
          full_name?: string | null;
          onboarding_step?: number;
          onboarding_status?: 'not_started' | 'in_progress' | 'completed';
          onboarding_completed_at?: string | null;
          onboarding_flow?: 'v2' | 'v3' | null;
          signup_platform?: 'web' | 'ios' | 'android' | null;
          app_pitch_dismissed_at?: string | null;
          created_at?: string;
          updated_at?: string;
          subscription_tier?: string;
          subscription_status?: string | null;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          subscription_current_period_end?: string | null;
          subscription_cancel_at_period_end?: boolean;
          subscription_billing_interval?: string | null;
          subscription_canceled_at?: string | null;
          subscription_ended_at?: string | null;
          last_payment_failed_at?: string | null;
          payment_failed_email_sent_at?: string | null;
          pro_welcome_email_sent_at?: string | null;
          profile_welcome_modal_seen?: boolean;
          assistant_welcome_seen?: boolean;
          subscription_plan?: string | null;
        };
        Relationships: [];
      };
      business_service_areas: {
        Row: {
          id: string;
          business_profile_id: string;
          label: string;
          city: string;
          state_code: string;
          postal_code: string | null;
          country_code: string;
          latitude: number;
          longitude: number;
          radius_miles: number;
          place_type: string | null;
          provider: string;
          provider_place_id: string | null;
          is_primary: boolean;
          is_active: boolean;
          verified_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_profile_id: string;
          label: string;
          city: string;
          state_code: string;
          postal_code?: string | null;
          country_code?: string;
          latitude: number;
          longitude: number;
          radius_miles: number;
          place_type?: string | null;
          provider?: string;
          provider_place_id?: string | null;
          is_primary?: boolean;
          is_active?: boolean;
          verified_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_profile_id?: string;
          label?: string;
          city?: string;
          state_code?: string;
          postal_code?: string | null;
          country_code?: string;
          latitude?: number;
          longitude?: number;
          radius_miles?: number;
          place_type?: string | null;
          provider?: string;
          provider_place_id?: string | null;
          is_primary?: boolean;
          is_active?: boolean;
          verified_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      business_profiles: {
        Row: {
          id: string;
          profile_id: string;
          public_id: string;
          business_name: string;
          business_type: string | null;
          /** Explicit marketplace tags. Null/empty = derive from business_type. */
          specialties: string[] | null;
          service_area: string | null;
          business_zip: string | null;
          service_location_mode: string;
          shop_street_address: string | null;
          shop_unit: string | null;
          shop_city: string | null;
          shop_state: string | null;
          shop_zip: string | null;
          bio: string | null;
          phone_number_call: string | null;
          phone_number_text: string | null;
          logo_path: string | null;
          banner_path: string | null;
          services: any; // JSON array of services
          portfolio: any; // JSON array of portfolio items
          email: string | null;
          website: string | null;
          /** Normalized handles by platform, e.g. `{ instagram, tiktok }`. */
          social_media: {
            instagram?: string;
            tiktok?: string;
          } | null;
          // NEW FIELDS FOR SLUG SYSTEM:
          business_slug: string | null; // Custom URL slug
          business_link: string | null; // Full public URL
          profile_views: number; // Analytics counter
          last_viewed_at: string | null; // Last view timestamp
          last_edited: string;
          created_at: string;
          updated_at: string;
          free_bookings_month: string | null;
          free_bookings_count: number;
          /** When true and owner is Pro, public profile shows Request quote. */
          accept_quote_req: boolean;
          /** Locales offered on the public booking flow link (always includes `en`). */
          public_booking_locales: string[];
          /** Visitor default when opening the booking link (must be in `public_booking_locales`). */
          public_booking_default_locale: string;
          /** When true and text is set, customers must agree before booking. */
          booking_policy_enabled: boolean;
          booking_policy_text: string | null;
          /** Where review requests send customers: servicelink or google. */
          review_request_destination: 'servicelink' | 'google';
          /** True when this shop used Team before the Team price existed. */
          team_included: boolean;
        };
        Insert: {
          id?: string;
          profile_id: string;
          public_id: string;
          business_name: string;
          business_type?: string | null;
          specialties?: string[] | null;
          free_bookings_month?: string | null;
          free_bookings_count?: number;
          service_area?: string | null;
          business_zip?: string | null;
          service_location_mode?: string;
          shop_street_address?: string | null;
          shop_unit?: string | null;
          shop_city?: string | null;
          shop_state?: string | null;
          shop_zip?: string | null;
          bio?: string | null;
          phone_number_call?: string | null;
          phone_number_text?: string | null;
          logo_path?: string | null;
          banner_path?: string | null;
          services?: any;
          portfolio?: any;
          email?: string | null;
          website?: string | null;
          social_media?: {
            instagram?: string;
            tiktok?: string;
          } | null;
          // NEW FIELDS FOR SLUG SYSTEM:
          business_slug?: string | null;
          business_link?: string | null;
          profile_views?: number;
          last_viewed_at?: string | null;
          last_edited?: string;
          created_at?: string;
          updated_at?: string;
          accept_quote_req?: boolean;
          public_booking_locales?: string[];
          public_booking_default_locale?: string;
          booking_policy_enabled?: boolean;
          booking_policy_text?: string | null;
          review_request_destination?: 'servicelink' | 'google';
          team_included?: boolean;
        };
        Update: {
          id?: string;
          profile_id?: string;
          public_id?: string;
          business_name?: string;
          business_type?: string | null;
          specialties?: string[] | null;
          service_area?: string | null;
          business_zip?: string | null;
          service_location_mode?: string;
          shop_street_address?: string | null;
          shop_unit?: string | null;
          shop_city?: string | null;
          shop_state?: string | null;
          shop_zip?: string | null;
          bio?: string | null;
          phone_number_call?: string | null;
          phone_number_text?: string | null;
          logo_path?: string | null;
          banner_path?: string | null;
          services?: any;
          portfolio?: any;
          email?: string | null;
          website?: string | null;
          social_media?: {
            instagram?: string;
            tiktok?: string;
          } | null;
          // NEW FIELDS FOR SLUG SYSTEM:
          business_slug?: string | null;
          business_link?: string | null;
          profile_views?: number;
          last_viewed_at?: string | null;
          last_edited?: string;
          created_at?: string;
          updated_at?: string;
          free_bookings_month?: string | null;
          free_bookings_count?: number;
          accept_quote_req?: boolean;
          public_booking_locales?: string[];
          public_booking_default_locale?: string;
          booking_policy_enabled?: boolean;
          booking_policy_text?: string | null;
          review_request_destination?: 'servicelink' | 'google';
          team_included?: boolean;
        };
      };
      business_members: {
        Row: {
          id: string;
          business_id: string;
          user_id: string;
          role: string;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          user_id: string;
          role: string;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          user_id?: string;
          role?: string;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      team_invites: {
        Row: {
          id: string;
          business_id: string;
          email: string;
          name: string | null;
          role: string;
          link_token_hash: string;
          status: string;
          invited_by: string;
          accepted_user_id: string | null;
          expires_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          email: string;
          name?: string | null;
          role?: string;
          link_token_hash: string;
          status?: string;
          invited_by: string;
          accepted_user_id?: string | null;
          expires_at: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          email?: string;
          name?: string | null;
          role?: string;
          link_token_hash?: string;
          status?: string;
          invited_by?: string;
          accepted_user_id?: string | null;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      service_addons: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          description: string | null;
          price_cents: number;
          /** Optional duration (minutes); null = not specified. Use 30-step grid in app. */
          duration_minutes: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          description?: string | null;
          price_cents?: number;
          duration_minutes?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          description?: string | null;
          price_cents?: number;
          duration_minutes?: number | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      service_addon_assignments: {
        Row: {
          service_id: string;
          addon_id: string;
          created_at: string;
        };
        Insert: {
          service_id: string;
          addon_id: string;
          created_at?: string;
        };
        Update: {
          service_id?: string;
          addon_id?: string;
          created_at?: string;
        };
      };
      service_categories: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
      };
      service_price_options: {
        Row: {
          id: string;
          service_id: string;
          business_id: string;
          label: string;
          price_cents: number;
          duration_minutes: number;
          sort_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          service_id: string;
          business_id?: string;
          label: string;
          price_cents?: number;
          duration_minutes: number;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          service_id?: string;
          business_id?: string;
          label?: string;
          price_cents?: number;
          duration_minutes?: number;
          sort_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      business_services: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          description: string | null;
          name_es: string | null;
          description_es: string | null;
          price_cents: number | null;
          hours_to_complete: number | null;
          duration_minutes: number | null;
          price_options_enabled: boolean;
          is_active: boolean;
          sort_order: number | null;
          category_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          description?: string | null;
          name_es?: string | null;
          description_es?: string | null;
          price_cents?: number | null;
          hours_to_complete?: number | null;
          duration_minutes?: number | null;
          price_options_enabled?: boolean;
          is_active?: boolean;
          sort_order?: number | null;
          category_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          description?: string | null;
          name_es?: string | null;
          description_es?: string | null;
          price_cents?: number | null;
          hours_to_complete?: number | null;
          duration_minutes?: number | null;
          price_options_enabled?: boolean;
          is_active?: boolean;
          sort_order?: number | null;
          category_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      business_images: {
        Row: {
          id: string;
          business_id: string;
          storage_path: string;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          storage_path: string;
          position: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          storage_path?: string;
          position?: number;
          created_at?: string;
        };
      };
      users: {
        Row: {
          id: string;
          email: string;
          name: string | null;
          has_completed_onboarding: boolean;
          profile_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          name?: string | null;
          has_completed_onboarding?: boolean;
          profile_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          name?: string | null;
          has_completed_onboarding?: boolean;
          profile_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      waitlist: {
        Row: {
          id: string;
          email: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          created_at?: string;
        };
      };
      booking_requests: {
        Row: {
          id: string;
          business_id: string;
          business_slug: string | null;
          service_id: string | null;
          service_name: string;
          service_price_cents: number | null;
          customer_name: string;
          customer_phone: string;
          preferred_date: string;
          preferred_time_window: 'morning' | 'afternoon' | 'evening';
          message: string | null;
          status: 'pending' | 'approved' | 'declined' | 'cancelled';
          status_updated_at: string | null;
          status_notes: string | null;
          submitted_at: string;
          ip_address: string | null;
          user_agent: string | null;
          referrer_url: string | null;
          referral_source: string | null;
          notification_sent: boolean;
          notification_sent_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          business_slug?: string | null;
          service_id?: string | null;
          service_name: string;
          service_price_cents?: number | null;
          customer_name: string;
          customer_phone: string;
          preferred_date: string;
          preferred_time_window: 'morning' | 'afternoon' | 'evening';
          message?: string | null;
          status?: 'pending' | 'approved' | 'declined' | 'cancelled';
          status_updated_at?: string | null;
          status_notes?: string | null;
          submitted_at?: string;
          ip_address?: string | null;
          user_agent?: string | null;
          referrer_url?: string | null;
          referral_source?: string | null;
          notification_sent?: boolean;
          notification_sent_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          business_slug?: string | null;
          service_id?: string | null;
          service_name?: string;
          service_price_cents?: number | null;
          customer_name?: string;
          customer_phone?: string;
          preferred_date?: string;
          preferred_time_window?: 'morning' | 'afternoon' | 'evening';
          message?: string | null;
          status?: 'pending' | 'approved' | 'declined' | 'cancelled';
          status_updated_at?: string | null;
          status_notes?: string | null;
          submitted_at?: string;
          ip_address?: string | null;
          user_agent?: string | null;
          referrer_url?: string | null;
          notification_sent?: boolean;
          notification_sent_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      customers: {
        Row: {
          id: string;
          business_id: string;
          full_name: string;
          phone: string | null;
          email: string | null;
          phone_normalized: string | null;
          email_normalized: string | null;
          street_address: string | null;
          unit: string | null;
          city: string | null;
          state: string | null;
          zip: string | null;
          notes: string | null;
          /** Transactional SMS opt-in (appointments / membership updates). */
          sms_opt_in: boolean;
          maintenance_visits_completed: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          full_name: string;
          phone?: string | null;
          email?: string | null;
          phone_normalized?: string | null;
          email_normalized?: string | null;
          street_address?: string | null;
          unit?: string | null;
          city?: string | null;
          state?: string | null;
          zip?: string | null;
          notes?: string | null;
          sms_opt_in?: boolean;
          maintenance_visits_completed?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          full_name?: string;
          phone?: string | null;
          email?: string | null;
          phone_normalized?: string | null;
          email_normalized?: string | null;
          street_address?: string | null;
          unit?: string | null;
          city?: string | null;
          state?: string | null;
          zip?: string | null;
          notes?: string | null;
          sms_opt_in?: boolean;
          maintenance_visits_completed?: number;
          created_at?: string;
          updated_at?: string;
        };
      };
      /**
       * Flexible customer items (vehicles now; pets/boats later).
       * `asset_type` + JSON `attributes` avoids one table per industry.
       */
      customer_assets: {
        Row: {
          id: string;
          business_id: string;
          customer_id: string;
          asset_type: string;
          label: string;
          attributes: Record<string, unknown>;
          fingerprint: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          customer_id: string;
          asset_type: string;
          label: string;
          attributes?: Record<string, unknown>;
          fingerprint: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          customer_id?: string;
          asset_type?: string;
          label?: string;
          attributes?: Record<string, unknown>;
          fingerprint?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      /** Customer memberships (booking-link plans) — not Pro SaaS on profiles. */
      membership_plans: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          description: string;
          is_published: boolean;
          is_popular: boolean;
          sort_order: number;
          visit_duration_minutes: number;
          stripe_product_id: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          description?: string;
          is_published?: boolean;
          is_popular?: boolean;
          sort_order?: number;
          visit_duration_minutes?: number;
          stripe_product_id?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          description?: string;
          is_published?: boolean;
          is_popular?: boolean;
          sort_order?: number;
          visit_duration_minutes?: number;
          stripe_product_id?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      membership_plan_prices: {
        Row: {
          id: string;
          plan_id: string;
          business_id: string;
          interval_unit: string;
          interval_count: number;
          price_cents: number;
          tax_rate_bps: number;
          tax_cents: number;
          currency: string;
          is_default: boolean;
          price_option_id: string | null;
          stripe_price_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          plan_id: string;
          business_id: string;
          interval_unit: string;
          interval_count: number;
          price_cents: number;
          tax_rate_bps?: number;
          tax_cents?: number;
          currency?: string;
          is_default?: boolean;
          price_option_id?: string | null;
          stripe_price_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          plan_id?: string;
          business_id?: string;
          interval_unit?: string;
          interval_count?: number;
          price_cents?: number;
          tax_rate_bps?: number;
          tax_cents?: number;
          currency?: string;
          is_default?: boolean;
          price_option_id?: string | null;
          stripe_price_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      /** Named prices on a plan (Truck, Sedan). Absent for one-price plans. */
      membership_plan_price_options: {
        Row: {
          id: string;
          plan_id: string;
          business_id: string;
          name: string;
          visit_duration_minutes: number;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          plan_id: string;
          business_id: string;
          name: string;
          visit_duration_minutes: number;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          plan_id?: string;
          business_id?: string;
          name?: string;
          visit_duration_minutes?: number;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
      };
      customer_memberships: {
        Row: {
          id: string;
          business_id: string;
          plan_id: string | null;
          plan_price_id: string | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_email: string | null;
          customer_phone: string | null;
          customer_email_normalized: string | null;
          customer_phone_normalized: string | null;
          stripe_account_id: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string;
          stripe_checkout_session_id: string | null;
          status: string;
          currency: string;
          amount_cents: number;
          interval_unit: string | null;
          interval_count: number | null;
          current_period_start: string | null;
          current_period_end: string | null;
          cancel_at_period_end: boolean;
          cancel_at: string | null;
          canceled_at: string | null;
          ended_at: string | null;
          trial_end: string | null;
          last_invoice_status: string | null;
          last_payment_failed_at: string | null;
          latest_invoice_id: string | null;
          payment_method_brand: string | null;
          payment_method_last4: string | null;
          cancel_reason: string | null;
          notes: string | null;
          metadata: Json;
          initial_booking_id: string | null;
          period_visit_booking_id: string | null;
          period_visit_period_start: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          plan_id?: string | null;
          plan_price_id?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          customer_email?: string | null;
          customer_phone?: string | null;
          customer_email_normalized?: string | null;
          customer_phone_normalized?: string | null;
          stripe_account_id: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id: string;
          stripe_checkout_session_id?: string | null;
          status?: string;
          currency?: string;
          amount_cents?: number;
          interval_unit?: string | null;
          interval_count?: number | null;
          current_period_start?: string | null;
          current_period_end?: string | null;
          cancel_at_period_end?: boolean;
          cancel_at?: string | null;
          canceled_at?: string | null;
          ended_at?: string | null;
          trial_end?: string | null;
          last_invoice_status?: string | null;
          last_payment_failed_at?: string | null;
          latest_invoice_id?: string | null;
          payment_method_brand?: string | null;
          payment_method_last4?: string | null;
          cancel_reason?: string | null;
          notes?: string | null;
          metadata?: Json;
          initial_booking_id?: string | null;
          period_visit_booking_id?: string | null;
          period_visit_period_start?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          plan_id?: string | null;
          plan_price_id?: string | null;
          customer_id?: string | null;
          customer_name?: string | null;
          customer_email?: string | null;
          customer_phone?: string | null;
          customer_email_normalized?: string | null;
          customer_phone_normalized?: string | null;
          stripe_account_id?: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string;
          stripe_checkout_session_id?: string | null;
          status?: string;
          currency?: string;
          amount_cents?: number;
          interval_unit?: string | null;
          interval_count?: number | null;
          current_period_start?: string | null;
          current_period_end?: string | null;
          cancel_at_period_end?: boolean;
          cancel_at?: string | null;
          canceled_at?: string | null;
          ended_at?: string | null;
          trial_end?: string | null;
          last_invoice_status?: string | null;
          last_payment_failed_at?: string | null;
          latest_invoice_id?: string | null;
          payment_method_brand?: string | null;
          payment_method_last4?: string | null;
          cancel_reason?: string | null;
          notes?: string | null;
          metadata?: Json;
          initial_booking_id?: string | null;
          period_visit_booking_id?: string | null;
          period_visit_period_start?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      membership_events: {
        Row: {
          id: string;
          business_id: string;
          membership_id: string | null;
          event_type: string;
          occurred_at: string;
          stripe_event_id: string | null;
          stripe_account_id: string | null;
          summary: string | null;
          payload: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          membership_id?: string | null;
          event_type: string;
          occurred_at?: string;
          stripe_event_id?: string | null;
          stripe_account_id?: string | null;
          summary?: string | null;
          payload?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          membership_id?: string | null;
          event_type?: string;
          occurred_at?: string;
          stripe_event_id?: string | null;
          stripe_account_id?: string | null;
          summary?: string | null;
          payload?: Json;
          created_at?: string;
        };
      };
      membership_invoices: {
        Row: {
          id: string;
          business_id: string;
          membership_id: string | null;
          stripe_account_id: string;
          stripe_invoice_id: string;
          stripe_subscription_id: string | null;
          stripe_payment_intent_id: string | null;
          stripe_charge_id: string | null;
          stripe_customer_id: string | null;
          status: string;
          billing_reason: string | null;
          currency: string;
          amount_due_cents: number;
          amount_paid_cents: number;
          amount_remaining_cents: number;
          attempt_count: number;
          period_start: string | null;
          period_end: string | null;
          paid_at: string | null;
          voided_at: string | null;
          finalized_at: string | null;
          hosted_invoice_url: string | null;
          invoice_pdf: string | null;
          last_payment_error_code: string | null;
          last_payment_error_message: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          membership_id?: string | null;
          stripe_account_id: string;
          stripe_invoice_id: string;
          stripe_subscription_id?: string | null;
          stripe_payment_intent_id?: string | null;
          stripe_charge_id?: string | null;
          stripe_customer_id?: string | null;
          status: string;
          billing_reason?: string | null;
          currency?: string;
          amount_due_cents?: number;
          amount_paid_cents?: number;
          amount_remaining_cents?: number;
          attempt_count?: number;
          period_start?: string | null;
          period_end?: string | null;
          paid_at?: string | null;
          voided_at?: string | null;
          finalized_at?: string | null;
          hosted_invoice_url?: string | null;
          invoice_pdf?: string | null;
          last_payment_error_code?: string | null;
          last_payment_error_message?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          membership_id?: string | null;
          stripe_account_id?: string;
          stripe_invoice_id?: string;
          stripe_subscription_id?: string | null;
          stripe_payment_intent_id?: string | null;
          stripe_charge_id?: string | null;
          stripe_customer_id?: string | null;
          status?: string;
          billing_reason?: string | null;
          currency?: string;
          amount_due_cents?: number;
          amount_paid_cents?: number;
          amount_remaining_cents?: number;
          attempt_count?: number;
          period_start?: string | null;
          period_end?: string | null;
          paid_at?: string | null;
          voided_at?: string | null;
          finalized_at?: string | null;
          hosted_invoice_url?: string | null;
          invoice_pdf?: string | null;
          last_payment_error_code?: string | null;
          last_payment_error_message?: string | null;
          metadata?: Json;
          created_at?: string;
          updated_at?: string;
        };
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: string;
          reference_type: string;
          reference_id: string;
          title: string;
          body: string | null;
          read: boolean;
          read_at: string | null;
          created_at: string;
          metadata: Json | null;
          dedupe_key: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: string;
          reference_type: string;
          reference_id: string;
          title: string;
          body?: string | null;
          read?: boolean;
          read_at?: string | null;
          created_at?: string;
          metadata?: Json | null;
          dedupe_key?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: string;
          reference_type?: string;
          reference_id?: string;
          title?: string;
          body?: string | null;
          read?: boolean;
          read_at?: string | null;
          created_at?: string;
          metadata?: Json | null;
          dedupe_key?: string | null;
        };
      };
      user_push_tokens: {
        Row: {
          user_id: string;
          expo_push_token: string;
          platform: 'ios' | 'android';
          updated_at: string;
        };
        Insert: {
          user_id: string;
          expo_push_token: string;
          platform: 'ios' | 'android';
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          expo_push_token?: string;
          platform?: 'ios' | 'android';
          updated_at?: string;
        };
      };
      google_reviews: {
        Row: {
          id: string;
          business_id: string;
          provider_review_id: string;
          rating: number;
          body: string;
          author_display_name: string;
          author_photo_url: string | null;
          is_anonymous: boolean;
          provider_create_time: string;
          provider_update_time: string | null;
          owner_reply_body: string | null;
          owner_replied_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          provider_review_id: string;
          rating: number;
          body?: string;
          author_display_name: string;
          author_photo_url?: string | null;
          is_anonymous?: boolean;
          provider_create_time: string;
          provider_update_time?: string | null;
          owner_reply_body?: string | null;
          owner_replied_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          provider_review_id?: string;
          rating?: number;
          body?: string;
          author_display_name?: string;
          author_photo_url?: string | null;
          is_anonymous?: boolean;
          provider_create_time?: string;
          provider_update_time?: string | null;
          owner_reply_body?: string | null;
          owner_replied_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      google_business_connections: {
        Row: {
          id: string;
          business_id: string;
          google_account_name: string | null;
          google_location_name: string | null;
          google_location_title: string | null;
          refresh_token: string;
          access_token: string | null;
          access_token_expires_at: string | null;
          scopes: string;
          connected_at: string;
          last_synced_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          google_account_name?: string | null;
          google_location_name?: string | null;
          google_location_title?: string | null;
          refresh_token: string;
          access_token?: string | null;
          access_token_expires_at?: string | null;
          scopes?: string;
          connected_at?: string;
          last_synced_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          google_account_name?: string | null;
          google_location_name?: string | null;
          google_location_title?: string | null;
          refresh_token?: string;
          access_token?: string | null;
          access_token_expires_at?: string | null;
          scopes?: string;
          connected_at?: string;
          last_synced_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      payment_accounts: {
        Row: {
          id: string;
          business_id: string;
          provider: string;
          stripe_account_id: string;
          onboarding_status: PaymentAccountOnboardingStatus;
          charges_enabled: boolean;
          payouts_enabled: boolean;
          details_submitted: boolean;
          requirements_status: string | null;
          connected_at: string | null;
          last_synced_at: string | null;
          stripe_terminal_location_id: string | null;
          tap_to_pay_ready: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          provider?: string;
          stripe_account_id: string;
          onboarding_status?: PaymentAccountOnboardingStatus;
          charges_enabled?: boolean;
          payouts_enabled?: boolean;
          details_submitted?: boolean;
          requirements_status?: string | null;
          connected_at?: string | null;
          last_synced_at?: string | null;
          stripe_terminal_location_id?: string | null;
          tap_to_pay_ready?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          provider?: string;
          stripe_account_id?: string;
          onboarding_status?: PaymentAccountOnboardingStatus;
          charges_enabled?: boolean;
          payouts_enabled?: boolean;
          details_submitted?: boolean;
          requirements_status?: string | null;
          connected_at?: string | null;
          last_synced_at?: string | null;
          stripe_terminal_location_id?: string | null;
          tap_to_pay_ready?: boolean;
          created_at?: string;
          updated_at?: string;
        };
      };
      payment_settings: {
        /** Column order matches Supabase `payment_settings` (see `src/features/payments/docs/DATABASE.md`). */
        Row: {
          id: string;
          business_id: string;
          payment_account_id: string | null;
          checkout_mode: string | null;
          deposits_enabled: boolean;
          deposit_type: string;
          deposit_value: number;
          collect_remaining_balance: boolean;
          currency: string;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          /** When false, ServiceLink checkout is off; Stripe may still be connected. */
          payments_enabled: boolean;
          tax_enabled: boolean;
          /** Hundredths of a percent. `825` is 8.25%. */
          tax_rate_bps: number;
        };
        Insert: {
          id?: string;
          business_id: string;
          payment_account_id?: string | null;
          checkout_mode?: string | null;
          deposits_enabled?: boolean;
          deposit_type?: string;
          deposit_value?: number;
          collect_remaining_balance?: boolean;
          currency?: string;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          payments_enabled?: boolean;
          tax_enabled?: boolean;
          tax_rate_bps?: number;
        };
        Update: {
          id?: string;
          business_id?: string;
          payment_account_id?: string | null;
          checkout_mode?: string | null;
          deposits_enabled?: boolean;
          deposit_type?: string;
          deposit_value?: number;
          collect_remaining_balance?: boolean;
          currency?: string;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          payments_enabled?: boolean;
          tax_enabled?: boolean;
          tax_rate_bps?: number;
        };
      };
      payment_requests: {
        Row: {
          id: string;
          business_id: string;
          created_by: string | null;
          collection_method: 'checkout_link' | 'tap_to_pay';
          status: 'open' | 'paid' | 'expired' | 'canceled' | 'failed';
          amount_cents: number;
          currency: string;
          note: string;
          short_code: string | null;
          stripe_checkout_session_id: string | null;
          stripe_checkout_url: string | null;
          stripe_payment_intent_id: string | null;
          paid_amount_cents: number | null;
          paid_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          created_by?: string | null;
          collection_method: 'checkout_link' | 'tap_to_pay';
          status?: 'open' | 'paid' | 'expired' | 'canceled' | 'failed';
          amount_cents: number;
          currency?: string;
          note: string;
          short_code?: string | null;
          stripe_checkout_session_id?: string | null;
          stripe_checkout_url?: string | null;
          stripe_payment_intent_id?: string | null;
          paid_amount_cents?: number | null;
          paid_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          created_by?: string | null;
          collection_method?: 'checkout_link' | 'tap_to_pay';
          status?: 'open' | 'paid' | 'expired' | 'canceled' | 'failed';
          amount_cents?: number;
          currency?: string;
          note?: string;
          short_code?: string | null;
          stripe_checkout_session_id?: string | null;
          stripe_checkout_url?: string | null;
          stripe_payment_intent_id?: string | null;
          paid_amount_cents?: number | null;
          paid_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      business_expenses: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          amount_cents: number;
          charged_on: string;
          category: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          amount_cents: number;
          charged_on: string;
          category?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          amount_cents?: number;
          charged_on?: string;
          category?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      signup_attribution: {
        Row: {
          user_id: string;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_term: string | null;
          fbclid: string | null;
          gclid: string | null;
          landing_path: string | null;
          referrer: string | null;
          channel: string | null;
          signed_up_at: string;
          first_paid_at: string | null;
        };
        Insert: {
          user_id: string;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_term?: string | null;
          fbclid?: string | null;
          gclid?: string | null;
          landing_path?: string | null;
          referrer?: string | null;
          channel?: string | null;
          signed_up_at?: string;
          first_paid_at?: string | null;
        };
        Update: {
          user_id?: string;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_term?: string | null;
          fbclid?: string | null;
          gclid?: string | null;
          landing_path?: string | null;
          referrer?: string | null;
          channel?: string | null;
          signed_up_at?: string;
          first_paid_at?: string | null;
        };
        Relationships: [];
      };
      owner_lifecycle_emails: {
        Row: {
          user_id: string;
          email_key: string;
          sent_at: string;
        };
        Insert: {
          user_id: string;
          email_key: string;
          sent_at?: string;
        };
        Update: {
          user_id?: string;
          email_key?: string;
          sent_at?: string;
        };
        Relationships: [];
      };
    };
  };
};
