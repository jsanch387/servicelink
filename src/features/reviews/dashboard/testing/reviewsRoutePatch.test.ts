import { PATCH } from '@/app/api/reviews/[id]/route';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  getAuthenticatedUserMock,
  requireBusinessPermissionMock,
  validateUpdateReviewBodyMock,
  updateDashboardReviewMock,
} = vi.hoisted(() => ({
  getAuthenticatedUserMock: vi.fn(),
  requireBusinessPermissionMock: vi.fn(),
  validateUpdateReviewBodyMock: vi.fn(),
  updateDashboardReviewMock: vi.fn(),
}));

vi.mock('@/libs/api/getAuthenticatedUser', () => ({
  getAuthenticatedUser: (...args: unknown[]) =>
    getAuthenticatedUserMock(...args),
}));

vi.mock('@/features/team/server/requireBusinessPermission', () => ({
  requireBusinessPermission: (...args: unknown[]) =>
    requireBusinessPermissionMock(...args),
}));

vi.mock('@/features/reviews/dashboard/server/validateUpdateReviewBody', () => ({
  validateUpdateReviewBody: validateUpdateReviewBodyMock,
}));

vi.mock('@/features/reviews/dashboard/server/updateDashboardReview', () => ({
  updateDashboardReview: updateDashboardReviewMock,
}));

const sessionClient = { kind: 'session' };

function patchRequest(body: string, headers?: HeadersInit): Request {
  return new Request('http://localhost/api/reviews/rev-1', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  });
}

function signedIn(
  supabase: object,
  authMethod: 'cookie' | 'bearer' = 'cookie'
) {
  return {
    user: { id: 'user-1' },
    supabase,
    authMethod,
  };
}

describe('PATCH /api/reviews/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAuthenticatedUserMock.mockResolvedValue(signedIn(sessionClient));
    requireBusinessPermissionMock.mockResolvedValue({
      ok: true,
      businessId: 'biz-1',
    });
  });

  it('returns 401 from the session check', async () => {
    getAuthenticatedUserMock.mockResolvedValue({
      error: 'Authentication required',
      status: 401,
      code: 'UNAUTHORIZED',
    });

    const res = await PATCH(patchRequest('{}'), {
      params: Promise.resolve({ id: 'rev-1' }),
    });
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.success).toBe(false);
    expect(json.error).toBe('Authentication required');
    expect(requireBusinessPermissionMock).not.toHaveBeenCalled();
  });

  it('returns 400 for missing review id', async () => {
    const res = await PATCH(patchRequest('{}'), {
      params: Promise.resolve({ id: '   ' }),
    });
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json).toEqual({ success: false, error: 'Review id is required' });
  });

  it('returns 400 for invalid JSON body', async () => {
    const res = await PATCH(patchRequest('{'), {
      params: Promise.resolve({ id: 'rev-1' }),
    });
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json).toEqual({ success: false, error: 'Invalid JSON body' });
    expect(validateUpdateReviewBodyMock).not.toHaveBeenCalled();
  });

  it('returns 400 when body validation fails', async () => {
    validateUpdateReviewBodyMock.mockReturnValue({
      ok: false,
      error: 'Reply cannot be empty',
    });

    const res = await PATCH(
      patchRequest(JSON.stringify({ ownerReplyBody: '' })),
      {
        params: Promise.resolve({ id: 'rev-1' }),
      }
    );
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json).toEqual({ success: false, error: 'Reply cannot be empty' });
  });

  it('returns helper errors from update', async () => {
    validateUpdateReviewBodyMock.mockReturnValue({
      ok: true,
      value: { ownerReplyBody: 'Thanks!' },
    });
    updateDashboardReviewMock.mockResolvedValue({
      ok: false,
      status: 404,
      error: 'Review not found',
    });

    const res = await PATCH(
      patchRequest(JSON.stringify({ ownerReplyBody: 'Thanks!' })),
      { params: Promise.resolve({ id: 'rev-1' }) }
    );
    const json = await res.json();

    expect(res.status).toBe(404);
    expect(json).toEqual({ success: false, error: 'Review not found' });
  });

  it('passes the authenticated supabase client into updateDashboardReview', async () => {
    validateUpdateReviewBodyMock.mockReturnValue({
      ok: true,
      value: { ownerReplyBody: 'Thanks!' },
    });
    updateDashboardReviewMock.mockResolvedValue({
      ok: true,
      review: {
        id: 'rev-1',
        ownerReply: { body: 'Thanks!', repliedAt: 'now' },
      },
    });

    getAuthenticatedUserMock.mockResolvedValue(
      signedIn(sessionClient, 'bearer')
    );

    const res = await PATCH(
      patchRequest(JSON.stringify({ ownerReplyBody: 'Thanks!' }), {
        Authorization: 'Bearer test-token',
      }),
      { params: Promise.resolve({ id: 'rev-1' }) }
    );
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.review.id).toBe('rev-1');
    expect(getAuthenticatedUserMock).toHaveBeenCalled();
    expect(requireBusinessPermissionMock).toHaveBeenCalledWith(
      sessionClient,
      'reviews.write'
    );
    expect(updateDashboardReviewMock).toHaveBeenCalledWith(
      sessionClient,
      'biz-1',
      'rev-1',
      { ownerReplyBody: 'Thanks!' }
    );
  });
});
