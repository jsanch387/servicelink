import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SettingsHubList } from '../components/SettingsHubList';

describe('SettingsHubList', () => {
  it('lists the settings destinations', () => {
    render(<SettingsHubList />);

    expect(
      screen.getByRole('link', { name: /Account/ }).getAttribute('href')
    ).toBe('/dashboard/settings/account');
    expect(
      screen.getByRole('link', { name: /Booking page/ }).getAttribute('href')
    ).toBe('/dashboard/settings/booking');
    expect(
      screen
        .getByRole('link', { name: /Plan and billing/ })
        .getAttribute('href')
    ).toBe('/dashboard/settings/billing');
    expect(screen.getByRole('link', { name: 'Earn with us' })).toBeTruthy();
    expect(screen.queryByText('Your sign-in and account details')).toBeNull();
    expect(screen.queryByText('Refer others and get paid')).toBeNull();
  });
});
