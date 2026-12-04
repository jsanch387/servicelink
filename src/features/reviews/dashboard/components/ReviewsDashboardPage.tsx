'use client';

import { Button } from '@/components/shared';
import type { PublicBookingFlowLocale } from '@/constants/routes';
import { useDashboardAccess } from '@/features/dashboard/context/DashboardAccessContext';
import { bcp47ForBookingLocale } from '@/libs/i18n/publicBookingUi';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDashboardReviews } from '../hooks/useDashboardReviews';
import { useGoogleBusinessConnection } from '../hooks/useGoogleBusinessConnection';
import type { DashboardReview, ReviewsDashboardFilterId } from '../types';
import {
  countReviewsNeedingReply,
  reviewMatchesFilter,
} from '../utils/reviewFilters';
import { ReviewsDashboardHeader } from './ReviewsDashboardHeader';
import { ReviewsDashboardShell } from './ReviewsDashboardShell';
import { ReviewsSummaryCard } from './cards/ReviewsSummaryCard';
import { ReviewListRow } from './list/ReviewListRow';
import { ReviewsDashboardSkeleton } from './list/ReviewsDashboardSkeleton';
import { ReviewsFilterPills } from './list/ReviewsFilterPills';
import { ReviewsListEmptyState } from './list/ReviewsListEmptyState';
import { ReviewsSetupEmptyState } from './list/ReviewsSetupEmptyState';

export interface ReviewsDashboardPageProps {
  bookingFlowLocale?: PublicBookingFlowLocale;
  /** Quiet Google refresh when a listing is connected. */
  enableGoogleRefresh?: boolean;
}

export const ReviewsDashboardPage: React.FC<ReviewsDashboardPageProps> = ({
  bookingFlowLocale = 'en',
  enableGoogleRefresh = false,
}) => {
  const locale = bcp47ForBookingLocale(bookingFlowLocale);
  const {
    reviews,
    summary,
    hasMore,
    loadingMore,
    loadMoreError,
    loadStatus,
    loadError,
    reloadReviews,
    loadMoreReviews,
    updateReview,
  } = useDashboardReviews();
  const { reviewReloadNonce } =
    useGoogleBusinessConnection(enableGoogleRefresh);
  const canWriteReviews = useDashboardAccess().can('reviews.write');
  const [filter, setFilter] = useState<ReviewsDashboardFilterId>('all');
  const [openReplyId, setOpenReplyId] = useState<string | null>(null);

  const filtered = useMemo(
    () => reviews.filter(r => reviewMatchesFilter(r, filter)),
    [reviews, filter]
  );

  const sorted = useMemo(
    () =>
      [...filtered].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    [filtered]
  );

  const handleSendReply = useCallback(
    async (reviewId: string, body: string) => {
      const response = await fetch(`/api/reviews/${reviewId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerReplyBody: body }),
      });
      const json = (await response.json().catch(() => null)) as {
        success?: boolean;
        review?: DashboardReview;
        error?: string;
      } | null;

      if (!response.ok || !json?.success || !json.review) {
        throw new Error(json?.error || 'Failed to send reply');
      }

      updateReview(reviewId, () => json.review!);
      setOpenReplyId(null);
    },
    [updateReview]
  );

  const handleToggleReply = useCallback((reviewId: string) => {
    setOpenReplyId(prev => (prev === reviewId ? null : reviewId));
  }, []);

  useEffect(() => {
    if (reviewReloadNonce === 0) return;
    void reloadReviews();
  }, [reviewReloadNonce, reloadReviews]);

  const hasAnyReviews = reviews.length > 0;
  /** Summary is ServiceLink-only — hide 0.0 when the inbox is Google-only. */
  const showServiceLinkSummary = summary.reviewCount > 0;
  const needsReplyCount = useMemo(
    () => countReviewsNeedingReply(reviews),
    [reviews]
  );
  /** Full skeleton only on first load — avoids flashing over existing data on retry. */
  const showLoadingSkeleton = loadStatus === 'loading' && !hasAnyReviews;

  return (
    <ReviewsDashboardShell>
      <ReviewsDashboardHeader />

      {showLoadingSkeleton ||
      (loadStatus !== 'error' && showServiceLinkSummary) ? (
        <div className="mb-6 max-w-md">
          {showLoadingSkeleton ? (
            <div
              className="h-40 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]"
              aria-hidden
            />
          ) : (
            <ReviewsSummaryCard
              summary={summary}
              bookingFlowLocale={bookingFlowLocale}
            />
          )}
        </div>
      ) : null}

      {showLoadingSkeleton ? (
        <ReviewsDashboardSkeleton />
      ) : loadStatus === 'error' ? (
        <div className="rounded-2xl border border-red-400/20 bg-red-400/10 p-4 sm:p-5">
          <p className="text-sm text-red-200">
            {loadError || 'Failed to load reviews.'}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void reloadReviews()}
            className="mt-3"
          >
            Try again
          </Button>
        </div>
      ) : (
        <>
          {hasAnyReviews ? (
            <div className="mb-4">
              <ReviewsFilterPills
                value={filter}
                onChange={setFilter}
                allCount={reviews.length}
                needsReplyCount={needsReplyCount}
              />
            </div>
          ) : null}

          {!hasAnyReviews ? (
            <ReviewsSetupEmptyState />
          ) : sorted.length === 0 ? (
            <ReviewsListEmptyState filter={filter} hasAnyReviews />
          ) : (
            <ul className="grid list-none grid-cols-1 gap-2 pb-8 sm:gap-3 lg:grid-cols-2 lg:gap-4 sm:pb-10">
              {sorted.map(review => {
                const canReply =
                  canWriteReviews &&
                  review.source !== 'google' &&
                  !review.ownerReply?.body?.trim();
                return (
                  <li
                    key={review.id}
                    className={
                      canReply && openReplyId === review.id
                        ? 'h-full lg:col-span-2'
                        : 'h-full'
                    }
                  >
                    <ReviewListRow
                      review={review}
                      locale={locale}
                      bookingFlowLocale={bookingFlowLocale}
                      isReplyOpen={canReply && openReplyId === review.id}
                      onToggleReply={
                        canReply
                          ? () => handleToggleReply(review.id)
                          : undefined
                      }
                      onSendReply={canReply ? handleSendReply : undefined}
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {hasMore ? (
            <div className="px-4 py-6 text-center">
              {loadMoreError ? (
                <p className="mb-3 text-sm text-zinc-500">{loadMoreError}</p>
              ) : null}
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadMoreReviews()}
                className="cursor-pointer text-sm font-medium text-white/80 underline-offset-2 hover:text-white hover:underline disabled:cursor-not-allowed disabled:text-zinc-500 disabled:no-underline"
              >
                Load more
              </button>
            </div>
          ) : null}
        </>
      )}
    </ReviewsDashboardShell>
  );
};
