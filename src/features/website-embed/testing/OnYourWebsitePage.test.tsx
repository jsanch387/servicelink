import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OnYourWebsitePage } from '../components/OnYourWebsitePage';

afterEach(() => {
  cleanup();
});

describe('OnYourWebsitePage', () => {
  it('switches install code and opens the booking window for pop-up preview', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <OnYourWebsitePage businessName="Sunday Auto Care" slug="sunday-auto" />
    );

    expect(screen.getByRole('radio', { name: /Inline/ })).toHaveProperty(
      'ariaChecked',
      'true'
    );
    expect(
      screen.getByText(/data-servicelink-inline="sunday-auto"/)
    ).toBeTruthy();

    await user.click(screen.getByRole('radio', { name: /Pop-up button/ }));
    expect(screen.getByText(/data-servicelink-button/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(
      screen.getByRole('dialog', { name: 'Sunday Auto Care' })
    ).toBeTruthy();
    expect(open).not.toHaveBeenCalled();

    await user.click(screen.getByRole('radio', { name: /^Link/ }));
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(open).toHaveBeenCalledWith(
      '/sunday-auto',
      '_blank',
      'noopener,noreferrer'
    );

    expect(screen.queryByText(/Shopify/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'How to add it' }));
    expect(screen.getByText(/Shopify/)).toBeTruthy();
    expect(
      screen.getAllByText(
        /myservicelink\.app\/sunday-auto\/book\/v2\?embed=1&mode=inline/
      )
    ).toHaveLength(2);
  });

  it('asks for a booking link when the shop does not have one', () => {
    render(<OnYourWebsitePage businessName="Sunday Auto Care" slug={null} />);
    expect(screen.getByText(/Create your booking link first/)).toBeTruthy();
  });
});
