'use client';

import { useState } from 'react';
import { PublicReviewForm } from './PublicReviewForm';
import { PublicReviewPageLayout } from './PublicReviewPageLayout';
import { PublicReviewSuccessCard } from './PublicReviewSuccessCard';

export type PublicReviewPageShellProps = {
  token: string;
  businessName: string;
  serviceName: string;
  visitLine?: string;
};

export function PublicReviewPageShell({
  token,
  businessName,
  serviceName,
  visitLine,
}: PublicReviewPageShellProps) {
  const [submitted, setSubmitted] = useState(false);

  return (
    <PublicReviewPageLayout
      businessName={businessName}
      hideHeader={submitted}
      centerContent={submitted}
    >
      {submitted ? (
        <PublicReviewSuccessCard businessName={businessName} />
      ) : (
        <PublicReviewForm
          token={token}
          businessName={businessName}
          serviceName={serviceName}
          visitLine={visitLine}
          onSubmitted={() => setSubmitted(true)}
        />
      )}
    </PublicReviewPageLayout>
  );
}
