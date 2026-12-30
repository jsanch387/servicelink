'use client';

import { Button } from '@/components/shared';
import { API_ROUTES } from '@/constants/routes';
import { PublicReviewStarInput } from '@/features/reviews/public/components/PublicReviewStarInput';
import { useState } from 'react';

const CARD =
  'rounded-[10px] border border-[#e0ddd6] bg-white p-4 shadow-[0_2px_8px_rgba(15,15,15,0.04)]';
const PRIMARY_BUTTON =
  '!bg-[#141210] !text-white hover:!bg-black focus-visible:ring-[#141210]/30 focus-visible:ring-offset-[#f2f0eb]';

export function AppointmentHubReviewCard({
  businessName,
  reviewKind,
  reviewSubmitted,
  hubCode,
  previewOnly,
}: {
  businessName: string;
  reviewKind: 'servicelink' | 'google' | null;
  reviewSubmitted: boolean;
  hubCode: string;
  previewOnly: boolean;
}) {
  const [rating, setRating] = useState<number | null>(null);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(reviewSubmitted);

  if (reviewKind === 'google') {
    return (
      <section className={`mt-5 ${CARD}`}>
        <p className="text-center text-[15px] font-semibold">How did we do?</p>
        <p className="mt-1 text-center text-[13px] text-[#888480]">
          Your review helps {businessName} grow.
        </p>
      </section>
    );
  }

  if (submitted) {
    return (
      <section className={`mt-5 ${CARD}`}>
        <p className="text-center text-[15px] font-semibold">Thank you</p>
        <p className="mt-1 text-center text-[13px] text-[#888480]">
          We got your review. It really helps{' '}
          {businessName.trim() || 'the shop'}.
        </p>
      </section>
    );
  }

  const submit = async () => {
    setError(null);
    if (rating === null) {
      setError('Pick a star rating so we know how we did.');
      return;
    }

    if (previewOnly) {
      setSubmitted(true);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(API_ROUTES.PUBLIC_APPOINTMENT_HUB_REVIEW, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: hubCode, rating, body: message }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !json.success) {
        setError(json.error ?? 'Something went wrong. Please try again.');
        setSubmitting(false);
        return;
      }
      setSubmitted(true);
    } catch {
      setError('Something went wrong. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <section className={`mt-5 ${CARD}`}>
      <p className="text-center text-[15px] font-semibold">How did we do?</p>
      <p className="mt-1 text-center text-[13px] text-[#888480]">
        Your review helps {businessName} grow.
      </p>
      <div className="mt-3">
        <PublicReviewStarInput
          rating={rating}
          hoverRating={hoverRating}
          onSelect={setRating}
          onHover={setHoverRating}
          tone="light"
        />
      </div>
      <label className="mt-4 block">
        <span className="sr-only">Want to say more? (optional)</span>
        <textarea
          value={message}
          onChange={event => setMessage(event.target.value)}
          placeholder="Want to say more? (optional)"
          rows={3}
          maxLength={2000}
          className="w-full resize-none rounded-[10px] border border-[#e0ddd6] bg-[#f7f5f0] px-3 py-2 text-[14px] text-[#0f0f0f] placeholder:text-[#888480] focus:border-[#c8c4bc] focus:outline-none focus:ring-2 focus:ring-[#141210]/15"
        />
      </label>
      {error ? (
        <p className="mt-2 text-center text-[13px] text-[#8a3b32]" role="alert">
          {error}
        </p>
      ) : null}
      <Button
        type="button"
        variant="solid"
        size="lg"
        fullWidth
        className={`mt-3 ${PRIMARY_BUTTON}`}
        loading={submitting}
        onClick={() => {
          void submit();
        }}
      >
        Send review
      </Button>
    </section>
  );
}
