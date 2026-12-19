'use client';

import {
  getBusinessBookDetailsPath,
  getBusinessBookPath,
  getPublicBusinessProfilePath,
  type PublicBookingFlowLocale,
} from '@/constants/routes';
import type { PublicBookingPaymentSettings } from '../types';
import type { WeeklySchedule } from '../../types/availability';
import { DEFAULT_SCHEDULE } from '../../types/availability';
import type { TimeOffInterval } from '../types';
import type { PublicBookingServiceLocation } from '@/features/business-profile/utils/publicServiceLocation';
import type { PublicActiveSale } from '@/features/marketing/types/publicActiveSale';
import { publicBookingUi } from '@/libs/i18n/publicBookingUi';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  isBookingEmbedParam,
  withBookingEmbedPath,
} from '@/features/website-embed/bookingEmbedQuery';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AvailabilityBookingPage } from './AvailabilityBookingPage';
import { BookFlowLoadingState } from './BookFlowLoadingState';
import {
  clearPublicBookingJobsCart,
  loadPublicBookingJobsCart,
  publicVisitJobOpenedServiceDetails,
  publicBookingVisitServiceNameSummary,
  removePublicBookingJob,
  sumPublicBookingJobsDurationMinutes,
  type PublicBookingJobDraft,
} from '../utils/publicBookingJobsCart';
import { PUBLIC_BOOKING_MAX_JOBS } from '../constants/publicBookingJobs';

type PublicVisitBookingClientProps = {
  businessName: string;
  businessId: string;
  businessSlug: string;
  showVehicleFields?: boolean;
  showPetFields?: boolean;
  weeklySchedule?: WeeklySchedule | null;
  timeOffBlocks?: TimeOffInterval[];
  minimumNotice?: string;
  bufferTime?: string;
  paymentSettings?: PublicBookingPaymentSettings | null;
  bookingFlowLocale?: PublicBookingFlowLocale;
  serviceLocation: PublicBookingServiceLocation;
  initialCustomerServiceChoice?: 'mobile' | 'shop' | null;
  activeSale?: PublicActiveSale | null;
  stripeCheckoutSessionId?: string | null;
  exitCalendarFlowHref: string;
  exitCalendarFlowLabel: string;
  bookingPolicy?: { text: string } | null;
  requireBookingApproval?: boolean;
};

/**
 * Client bridge for `/book?visit=1` — loads the multi-job cart and drives
 * {@link AvailabilityBookingPage} with summed duration/price.
 */
export function PublicVisitBookingClient({
  businessName,
  businessId,
  businessSlug,
  showVehicleFields = false,
  showPetFields = false,
  weeklySchedule,
  timeOffBlocks,
  minimumNotice,
  bufferTime,
  paymentSettings,
  bookingFlowLocale = 'en',
  serviceLocation,
  initialCustomerServiceChoice,
  activeSale,
  stripeCheckoutSessionId,
  exitCalendarFlowHref,
  exitCalendarFlowLabel,
  bookingPolicy = null,
  requireBookingApproval = false,
}: PublicVisitBookingClientProps) {
  const router = useRouter();
  const embedBooking = isBookingEmbedParam(useSearchParams().get('embed'));
  const ui = publicBookingUi(bookingFlowLocale);
  const [jobs, setJobs] = useState<PublicBookingJobDraft[] | null>(null);
  const [locationChoice, setLocationChoice] = useState<
    'mobile' | 'shop' | null
  >(initialCustomerServiceChoice ?? null);

  useEffect(() => {
    const cart = loadPublicBookingJobsCart(businessSlug);
    if (!cart || cart.jobs.length < 1) {
      // Paid return can render confirmation from the Stripe session alone.
      // Bouncing to the service list here is what drops the customer on
      // `/book/details` when the business has a single service.
      if (stripeCheckoutSessionId) {
        setJobs([]);
        return;
      }
      router.replace(
        withBookingEmbedPath(
          getBusinessBookPath(businessSlug, { lang: bookingFlowLocale }),
          embedBooking
        )
      );
      return;
    }
    setJobs(cart.jobs);
    if (cart.serviceLocationType) {
      setLocationChoice(cart.serviceLocationType);
    } else if (initialCustomerServiceChoice) {
      setLocationChoice(initialCustomerServiceChoice);
    }
  }, [
    businessSlug,
    bookingFlowLocale,
    initialCustomerServiceChoice,
    router,
    stripeCheckoutSessionId,
    embedBooking,
  ]);

  const addAnotherHref = useMemo(() => {
    if (!jobs || jobs.length >= PUBLIC_BOOKING_MAX_JOBS) return undefined;
    return withBookingEmbedPath(
      getBusinessBookPath(businessSlug, {
        lang: bookingFlowLocale,
        addJob: true,
      }),
      embedBooking
    );
  }, [jobs, businessSlug, bookingFlowLocale, embedBooking]);

  /** Calendar back: edit the one service, or manage services without wiping the cart. */
  const resolvedExit = useMemo(() => {
    if (!jobs || jobs.length < 1) {
      return { href: exitCalendarFlowHref, label: exitCalendarFlowLabel };
    }
    if (jobs.length === 1) {
      const job = jobs[0];
      const openedServiceDetails = publicVisitJobOpenedServiceDetails(
        job,
        locationChoice ?? undefined
      );
      if (!openedServiceDetails) {
        if (embedBooking) {
          return {
            href: withBookingEmbedPath(
              getBusinessBookPath(businessSlug, { lang: bookingFlowLocale }),
              true
            ),
            label: ui.nav.backToServices,
          };
        }
        return {
          href: getPublicBusinessProfilePath(businessSlug, {
            lang: bookingFlowLocale,
          }),
          label: ui.nav.backToProfile,
        };
      }
      return {
        href: withBookingEmbedPath(
          getBusinessBookDetailsPath(businessSlug, job.serviceId, {
            lang: bookingFlowLocale,
            // Explicit edit — keep contact/schedule; do not treat as a fresh start.
            editVisit: true,
          }),
          embedBooking
        ),
        label: ui.nav.backToService,
      };
    }
    return {
      href: withBookingEmbedPath(
        getBusinessBookPath(businessSlug, {
          lang: bookingFlowLocale,
          addJob: true,
        }),
        embedBooking
      ),
      label: ui.nav.backToServices,
    };
  }, [
    jobs,
    businessSlug,
    bookingFlowLocale,
    exitCalendarFlowHref,
    exitCalendarFlowLabel,
    embedBooking,
    locationChoice,
    ui.nav.backToProfile,
    ui.nav.backToService,
    ui.nav.backToServices,
  ]);

  const handleRemoveJob = (localId: string) => {
    const next = removePublicBookingJob(businessSlug, localId);
    if (!next) {
      router.replace(
        withBookingEmbedPath(
          getBusinessBookPath(businessSlug, { lang: bookingFlowLocale }),
          embedBooking
        )
      );
      return;
    }
    setJobs(next.jobs);
  };

  const handleBookingCreated = useCallback(() => {
    clearPublicBookingJobsCart(businessSlug);
  }, [businessSlug]);

  if (!jobs) {
    return <BookFlowLoadingState />;
  }

  const serviceName = publicBookingVisitServiceNameSummary(jobs);
  const durationMinutes = sumPublicBookingJobsDurationMinutes(jobs);
  const servicePriceOnly = jobs.reduce((s, j) => s + j.servicePriceCents, 0);
  const flatAddOns = jobs.flatMap(j => j.selectedAddOns);

  return (
    <AvailabilityBookingPage
      businessName={businessName}
      businessId={businessId}
      businessSlug={businessSlug}
      showVehicleFields={showVehicleFields}
      showPetFields={showPetFields}
      serviceName={serviceName}
      serviceDurationMinutes={durationMinutes}
      servicePriceCents={servicePriceOnly}
      selectedAddOns={flatAddOns.map(a => ({
        id: a.id,
        name: a.name,
        priceCents: a.priceCents,
        durationMinutes: a.durationMinutes,
      }))}
      weeklySchedule={weeklySchedule ?? DEFAULT_SCHEDULE}
      timeOffBlocks={timeOffBlocks}
      minimumNotice={minimumNotice}
      bufferTime={bufferTime}
      paymentSettings={paymentSettings}
      bookingFlowLocale={bookingFlowLocale}
      exitCalendarFlowHref={resolvedExit.href}
      exitCalendarFlowLabel={resolvedExit.label}
      stripeCheckoutSessionId={stripeCheckoutSessionId}
      serviceLocation={serviceLocation}
      initialCustomerServiceChoice={locationChoice}
      activeSale={activeSale}
      bookingJobs={jobs}
      addAnotherJobHref={addAnotherHref}
      onRemoveBookingJob={handleRemoveJob}
      onBookingJobsChange={setJobs}
      onPublicMultiJobBookingCreated={handleBookingCreated}
      bookingPolicy={bookingPolicy}
      requireBookingApproval={requireBookingApproval}
    />
  );
}
