import { afterEach, describe, expect, it } from 'vitest';
import {
  readBookingV2Cart,
  saveBookingV2Schedule,
} from '../utils/bookingV2Cart';

afterEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('booking v2 cart storage', () => {
  it('keeps a website embed visit out of the booking link visit', () => {
    window.history.replaceState(
      null,
      '',
      '/shop/book/v2/time?embed=1&mode=inline'
    );
    saveBookingV2Schedule('shop', { date: '2026-12-18', time: '12:00' });

    window.history.replaceState(null, '', '/shop/book/v2/time');
    expect(readBookingV2Cart('shop').schedule).toBeNull();

    window.history.replaceState(
      null,
      '',
      '/shop/book/v2/booked?embed=1&mode=inline'
    );
    expect(readBookingV2Cart('shop').schedule).toEqual({
      date: '2026-12-18',
      time: '12:00',
    });
  });
});
