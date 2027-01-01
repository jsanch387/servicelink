'use client';

import { StarIcon, StarOutlineIcon, reviewStarFilledClass } from '@/icons';

const STAR_SIZE = 'h-11 w-11 sm:h-12 sm:w-12';

export type PublicReviewStarInputProps = {
  rating: number | null;
  hoverRating: number | null;
  onSelect: (value: number) => void;
  onHover: (value: number | null) => void;
  tone?: 'dark' | 'light';
};

export function PublicReviewStarInput({
  rating,
  hoverRating,
  onSelect,
  onHover,
  tone = 'dark',
}: PublicReviewStarInputProps) {
  const displayRating = hoverRating ?? rating;
  const light = tone === 'light';
  const starSize = light ? 'h-9 w-9' : STAR_SIZE;

  return (
    <div
      className="flex justify-center gap-1.5 sm:gap-2"
      role="radiogroup"
      aria-label="Star rating"
    >
      {[1, 2, 3, 4, 5].map(value => {
        const filled = displayRating !== null && value <= displayRating;
        return (
          <button
            key={value}
            type="button"
            className={`cursor-pointer rounded-lg p-1 transition hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
              light
                ? 'focus-visible:ring-[#141210]/30 focus-visible:ring-offset-white'
                : 'focus-visible:ring-white/30 focus-visible:ring-offset-[var(--dashboard-bg)]'
            }`}
            onClick={() => onSelect(value)}
            onMouseEnter={() => onHover(value)}
            onMouseLeave={() => onHover(null)}
            aria-label={`${value} star${value === 1 ? '' : 's'}`}
            aria-checked={rating === value}
            role="radio"
          >
            {filled ? (
              <StarIcon
                className={`${starSize} shrink-0 ${reviewStarFilledClass}`}
                aria-hidden
              />
            ) : (
              <StarOutlineIcon
                className={`${starSize} shrink-0 ${
                  light ? 'text-[#c8c4bc]' : 'text-zinc-600'
                }`}
                aria-hidden
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
