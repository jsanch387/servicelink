/** Customer-facing review page copy — first-person, owner/detailer voice. */

export function reviewPageTitle(): string {
  return 'How did we do?';
}

export function reviewPageSubtitle(businessName: string): string {
  const name = businessName.trim() || 'us';
  return `${name} would love to hear about your visit — it only takes a minute.`;
}

export function reviewFormIntro({
  businessName,
}: {
  businessName: string;
}): string {
  const shop = businessName.trim() || 'us';
  return `Thanks for choosing ${shop}. We'd love to hear how it went.`;
}

export function reviewFormVisitSectionTitle(): string {
  return 'Your visit';
}

export function reviewFormRatingPrompt(): string {
  return 'Tap a star — it really helps us out';
}

export function reviewFormCommentLabel(): string {
  return 'Want to say more? (optional)';
}

export function reviewFormCommentPlaceholder(): string {
  return 'What you loved, what we nailed, or anything we can do better next time…';
}

export function reviewFormSubmitLabel(): string {
  return 'Send my feedback';
}

export function reviewSuccessHeadline(): string {
  return 'Thank you';
}

export function reviewSuccessBody(businessName: string): string {
  const name = businessName.trim() || 'We';
  return `We got your review — it really means a lot to the whole team at ${name}. Thanks for taking a minute to share how we did.`;
}

export function reviewSuccessSignOff(businessName: string): string {
  const name = businessName.trim();
  return name ? `— ${name}` : '';
}
