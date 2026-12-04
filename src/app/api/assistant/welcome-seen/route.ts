/**
 * POST /api/assistant/welcome-seen
 *
 * Mark Assistant first-run welcome as dismissed for the signed-in user.
 * Auth: Bearer (mobile) or cookie (web). Updates profiles for that user only.
 */

import { getAuthenticatedUser } from '@/libs/api/getAuthenticatedUser';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const auth = await getAuthenticatedUser(request);
    if ('error' in auth) {
      return NextResponse.json(
        {
          success: false,
          error: auth.error,
          code: auth.code,
        },
        { status: auth.status }
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (auth.supabase as any)
      .from('profiles')
      .update({
        assistant_welcome_seen: true,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', auth.user.id);

    if (error) {
      console.error('[assistant] welcome-seen update failed', error);
      return NextResponse.json(
        { success: false, error: 'Could not update profile' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[assistant] welcome-seen failed', error);
    return NextResponse.json(
      { success: false, error: 'Something went wrong' },
      { status: 500 }
    );
  }
}
