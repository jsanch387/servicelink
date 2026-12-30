import { getPublicAppointmentHubPath } from '@/constants/routes';
import { getEmailLinkBaseUrl } from '@/libs/stripe/appBaseUrl';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureAppointmentHubLink } from './ensureAppointmentHubLink';

/** Public appointment hub URL for customer texts and emails. */
export async function resolveAppointmentHubUrl(
  admin: SupabaseClient,
  input: { visitId: string; businessId: string }
): Promise<string | null> {
  try {
    const code = await ensureAppointmentHubLink(admin, input);
    if (!code) return null;
    return `${getEmailLinkBaseUrl()}${getPublicAppointmentHubPath(code)}`;
  } catch (error) {
    console.warn('[appointment-hub] could not build hub URL', {
      visitId: input.visitId,
      message:
        error instanceof Error ? error.message.slice(0, 200) : String(error),
    });
    return null;
  }
}
