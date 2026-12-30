import type { SupabaseClient } from '@supabase/supabase-js';
import { generateAppointmentHubCode } from '../utils/appointmentHubCode';

const INSERT_ATTEMPTS = 8;

export async function ensureAppointmentHubLink(
  admin: SupabaseClient,
  input: { visitId: string; businessId: string }
): Promise<string | null> {
  const visitId = input.visitId.trim();
  const businessId = input.businessId.trim();
  if (!visitId || !businessId) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = admin as any;
  const { data: existing } = await db
    .from('appointment_hub_links')
    .select('code')
    .eq('visit_id', visitId)
    .maybeSingle();
  const existingCode =
    typeof existing?.code === 'string' ? existing.code.trim() : '';
  if (existingCode) return existingCode;

  for (let attempt = 0; attempt < INSERT_ATTEMPTS; attempt++) {
    const code = generateAppointmentHubCode();
    const { error } = await db.from('appointment_hub_links').insert({
      visit_id: visitId,
      business_id: businessId,
      code,
    });
    if (!error) return code;

    const { data: raced } = await db
      .from('appointment_hub_links')
      .select('code')
      .eq('visit_id', visitId)
      .maybeSingle();
    const racedCode = typeof raced?.code === 'string' ? raced.code.trim() : '';
    if (racedCode) return racedCode;
  }

  return null;
}
