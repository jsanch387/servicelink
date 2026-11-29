import { CompleteAppointmentModal } from '@/features/availability/booking/dashboard/CompleteAppointmentModal';
import type { AvailabilityBookingDisplay } from '@/features/availability/booking/dashboard/types';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

function baseBooking(
  override: Partial<AvailabilityBookingDisplay> = {}
): AvailabilityBookingDisplay {
  return {
    id: 'booking-1',
    customerName: 'Jane Customer',
    customerPhone: '5551234567',
    customerEmail: 'jane@example.com',
    serviceName: 'Full detail',
    serviceDurationMinutes: 60,
    servicePriceCents: 150_00,
    addonDetails: [],
    jobs: [],
    date: '2026-06-15',
    time: '2:00 PM',
    startTimeHHmm: '14:00',
    status: 'confirmed',
    address: {
      street: '100 Main St',
      city: 'Austin',
      state: 'TX',
      zip: '78701',
    },
    notes: '',
    createdAt: '2026-01-10T12:00:00Z',
    payment: {
      paymentStatus: 'awaiting_payment',
      paymentMethodSelected: 'none',
      currency: 'usd',
      totalAmountCents: 150_00,
      paidOnlineAmountCents: 0,
      remainingAmountCents: 150_00,
    },
    ...override,
  };
}

describe('CompleteAppointmentModal', () => {
  it('requires a payment method before complete when amount is due', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <CompleteAppointmentModal
        isOpen
        booking={baseBooking()}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    expect(screen.getByText('Total due')).toBeTruthy();
    expect(screen.getByText('$150.00')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^add$/i })).toBeNull();
    expect(screen.queryByRole('textbox', { name: /^name$/i })).toBeNull();
    expect(screen.getByRole('tab', { name: /^cash$/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^payment app$/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^other$/i })).toBeTruthy();

    const completeBtn = screen.getByRole('button', {
      name: /mark as complete/i,
    });
    expect(completeBtn).toHaveProperty('disabled', true);

    await user.click(screen.getByRole('tab', { name: /^cash$/i }));
    expect(completeBtn).toHaveProperty('disabled', false);

    await user.click(completeBtn);
    expect(onConfirm).toHaveBeenCalledWith({
      sessionPayment: { method: 'cash', amountCents: 150_00 },
    });
  });

  it('subtracts a discount, adds a fee, and collects a tip on top', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <CompleteAppointmentModal
        isOpen
        booking={baseBooking()}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    await user.click(screen.getByRole('tab', { name: /^discount$/i }));
    await user.type(
      screen.getByRole('textbox', { name: /^name$/i }),
      'Loyalty'
    );
    await user.type(screen.getByRole('textbox', { name: /^amount$/i }), '10');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    expect(screen.getByText('$140.00')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /^fee$/i }));
    await user.type(
      screen.getByRole('textbox', { name: /^name$/i }),
      'Pet hair'
    );
    await user.type(screen.getByRole('textbox', { name: /^amount$/i }), '20');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    expect(screen.getByText('$160.00')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /^tip$/i }));
    await user.type(screen.getByRole('textbox', { name: /^amount$/i }), '5');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    expect(screen.getByText('$160.00')).toBeTruthy();
    expect(screen.queryByText('$165.00')).toBeNull();
    expect(screen.getByRole('button', { name: /remove tip/i })).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /^cash$/i }));
    await user.click(screen.getByRole('button', { name: /mark as complete/i }));

    expect(onConfirm).toHaveBeenCalledWith({
      sessionFees: [
        { kind: 'discount', label: 'Loyalty', amountCents: 10_00 },
        { kind: 'fee', label: 'Pet hair', amountCents: 20_00 },
      ],
      tipCents: 5_00,
      sessionPayment: { method: 'cash', amountCents: 165_00 },
    });
  });

  it('does not complete when the discount is larger than the balance', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <CompleteAppointmentModal
        isOpen
        booking={baseBooking()}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    await user.click(screen.getByRole('tab', { name: /^discount$/i }));
    await user.type(
      screen.getByRole('textbox', { name: /^name$/i }),
      'Too much'
    );
    await user.type(screen.getByRole('textbox', { name: /^amount$/i }), '200');
    await user.click(screen.getByRole('button', { name: /^add$/i }));

    expect(screen.getByRole('alert').textContent).toMatch(
      /discount can't be more than the balance/i
    );
    expect(
      screen.queryByRole('button', { name: /remove too much/i })
    ).toBeNull();
    expect(screen.getByText('$150.00')).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('removes a fee and puts the total back', async () => {
    const user = userEvent.setup();

    render(
      <CompleteAppointmentModal
        isOpen
        booking={baseBooking()}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    await user.click(screen.getByRole('tab', { name: /^fee$/i }));
    await user.type(
      screen.getByRole('textbox', { name: /^name$/i }),
      'Pet hair'
    );
    await user.type(screen.getByRole('textbox', { name: /^amount$/i }), '20');
    await user.click(screen.getByRole('button', { name: /^add$/i }));
    expect(screen.getByText('$170.00')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /remove pet hair/i }));
    expect(screen.getByText('$150.00')).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: /remove pet hair/i })
    ).toBeNull();
  });

  it('skips method tabs when already paid and completes without sessionPayment', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <CompleteAppointmentModal
        isOpen
        booking={baseBooking({
          payment: {
            paymentStatus: 'paid_full',
            paymentMethodSelected: 'pay_now',
            currency: 'usd',
            totalAmountCents: 150_00,
            paidOnlineAmountCents: 150_00,
            remainingAmountCents: 0,
          },
        })}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    expect(screen.getByText('Already paid')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /^cash$/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: /mark as complete/i }));
    expect(onConfirm).toHaveBeenCalledWith({});
  });
});
