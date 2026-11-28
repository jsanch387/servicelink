/**
 * True when the message already contains a customer review URL
 * (ServiceLink `/review/{token}` or a Google leave-a-review link).
 */
export function bodyAlreadyHasReviewUrl(body: string): boolean {
  if (!body.trim()) return false;
  if (/\/review\/[A-Za-z0-9_-]+/.test(body)) return true;
  if (/search\.google\.com\/local\/writereview/i.test(body)) return true;
  if (/g\.page\/r\//i.test(body)) return true;
  if (/maps\.app\.goo\.gl\//i.test(body)) return true;
  return false;
}
