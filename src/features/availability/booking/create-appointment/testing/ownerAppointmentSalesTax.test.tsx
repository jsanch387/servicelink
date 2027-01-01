import { SelectionSummaryCard } from '@/features/availability/booking/create-appointment/components/SelectionSummaryCard';
import { ReviewStep } from '@/features/availability/booking/create-appointment/steps/ReviewStep';
import { createEmptyJobDraft } from '@/features/availability/booking/create-appointment/types';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

describe('owner appointment sales tax', () => {
  it('adds tax to the job summary while the owner is building the visit', () => {
    render(
      <SelectionSummaryCard
        draft={{
          ...createEmptyJobDraft('j1'),
          serviceName: 'Exterior Wash',
          servicePriceCents: 85_00,
        }}
        salesTaxEnabled
        salesTaxRateBps={225}
      />
    );

    expect(screen.getByText('$85')).toBeTruthy();
    expect(screen.getByText('Tax (2.25%)')).toBeTruthy();
    expect(screen.getByText('$1.91')).toBeTruthy();
    expect(screen.getByText('$86.91')).toBeTruthy();
  });

  it('adds tax once on the review total after the service price', () => {
    render(
      <ReviewStep
        jobs={[
          {
            localId: 'j1',
            isCustomJob: false,
            serviceId: 's1',
            serviceName: 'Exterior Wash',
            pricingOption: null,
            selectedAddOns: [],
            durationMinutes: 60,
            servicePriceCents: 85_00,
            vehicle: { year: '', make: '', model: '' },
          },
        ]}
        customer={{ fullName: 'Jane', phone: '', email: '' }}
        locationType="shop"
        address={{ street: '', unit: '', city: '', state: '', zip: '' }}
        scheduledDate="2026-10-27"
        startTime="09:00"
        applySale={false}
        onApplySaleChange={() => undefined}
        canAddAnotherJob={false}
        salesTaxEnabled
        salesTaxRateBps={225}
      />
    );

    expect(screen.getByText('Tax (2.25%)')).toBeTruthy();
    expect(screen.getByText('$1.91')).toBeTruthy();
    expect(screen.getByText('$86.91')).toBeTruthy();
  });

  it('leaves a membership visit untaxed', () => {
    render(
      <SelectionSummaryCard
        draft={{
          ...createEmptyJobDraft('j1'),
          serviceName: 'Membership visit',
          servicePriceCents: 0,
        }}
        membershipCovered
        salesTaxEnabled
        salesTaxRateBps={225}
      />
    );

    expect(screen.queryByText(/Tax/)).toBeNull();
    expect(screen.getAllByText('Membership').length).toBeGreaterThan(0);
  });

  it('shows a deposit switch on review and the due amounts when it is on', async () => {
    const user = userEvent.setup();
    const onRequireDepositChange = vi.fn();
    const { rerender } = render(
      <ReviewStep
        jobs={[
          {
            localId: 'j1',
            isCustomJob: false,
            serviceId: 's1',
            serviceName: 'Exterior Wash',
            pricingOption: null,
            selectedAddOns: [],
            durationMinutes: 60,
            servicePriceCents: 85_00,
            vehicle: { year: '', make: '', model: '' },
          },
        ]}
        customer={{ fullName: 'Jane', phone: '', email: '' }}
        locationType="shop"
        address={{ street: '', unit: '', city: '', state: '', zip: '' }}
        scheduledDate="2026-10-27"
        startTime="09:00"
        applySale={false}
        onApplySaleChange={() => undefined}
        canAddAnotherJob={false}
        depositType="fixed"
        depositValue={2500}
        requireDeposit={false}
        onRequireDepositChange={onRequireDepositChange}
      />
    );

    expect(
      screen.getByRole('switch', { name: 'Require deposit' })
    ).toBeTruthy();
    expect(screen.queryByText('Deposit due')).toBeNull();

    await user.click(screen.getByRole('switch', { name: 'Require deposit' }));
    expect(onRequireDepositChange).toHaveBeenCalledWith(true);

    rerender(
      <ReviewStep
        jobs={[
          {
            localId: 'j1',
            isCustomJob: false,
            serviceId: 's1',
            serviceName: 'Exterior Wash',
            pricingOption: null,
            selectedAddOns: [],
            durationMinutes: 60,
            servicePriceCents: 85_00,
            vehicle: { year: '', make: '', model: '' },
          },
        ]}
        customer={{ fullName: 'Jane', phone: '', email: '' }}
        locationType="shop"
        address={{ street: '', unit: '', city: '', state: '', zip: '' }}
        scheduledDate="2026-10-27"
        startTime="09:00"
        applySale={false}
        onApplySaleChange={() => undefined}
        canAddAnotherJob={false}
        depositType="fixed"
        depositValue={2500}
        requireDeposit
        onRequireDepositChange={onRequireDepositChange}
      />
    );

    expect(screen.getByText('Deposit due')).toBeTruthy();
    expect(screen.getByText('$25')).toBeTruthy();
    expect(screen.getByText('Due at visit')).toBeTruthy();
    expect(screen.getByText('$60')).toBeTruthy();
  });

  it('shows the vehicle under the service and hides the pricing option', () => {
    render(
      <ReviewStep
        jobs={[
          {
            localId: 'j1',
            isCustomJob: false,
            serviceId: 's1',
            serviceName: 'Exterior Wash',
            pricingOption: {
              id: 'opt-sedan',
              label: 'Sedan',
              priceCents: 85_00,
            },
            selectedAddOns: [
              {
                id: 'a1',
                name: 'Pet hair',
                priceCents: 15_00,
                durationMinutes: 15,
              },
            ],
            durationMinutes: 60,
            servicePriceCents: 85_00,
            vehicle: { year: '2018', make: 'Honda', model: 'Civic' },
          },
        ]}
        customer={{ fullName: 'Jane', phone: '', email: '' }}
        locationType="shop"
        address={{ street: '', unit: '', city: '', state: '', zip: '' }}
        scheduledDate="2026-10-27"
        startTime="09:00"
        applySale={false}
        onApplySaleChange={() => undefined}
        canAddAnotherJob={false}
      />
    );

    expect(screen.getByText('Exterior Wash')).toBeTruthy();
    expect(screen.getByText('2018 Honda Civic')).toBeTruthy();
    expect(screen.getByText('Pet hair')).toBeTruthy();
    expect(screen.queryByText('Sedan')).toBeNull();
  });

  it('locks the deposit card when payments are not ready', () => {
    render(
      <ReviewStep
        jobs={[
          {
            localId: 'j1',
            isCustomJob: false,
            serviceId: 's1',
            serviceName: 'Exterior Wash',
            pricingOption: null,
            selectedAddOns: [],
            durationMinutes: 60,
            servicePriceCents: 85_00,
            vehicle: { year: '', make: '', model: '' },
          },
        ]}
        customer={{ fullName: 'Jane', phone: '', email: '' }}
        locationType="shop"
        address={{ street: '', unit: '', city: '', state: '', zip: '' }}
        scheduledDate="2026-10-27"
        startTime="09:00"
        applySale={false}
        onApplySaleChange={() => undefined}
        canAddAnotherJob={false}
        depositType="fixed"
        depositValue={2500}
        depositLockedReason="payments"
        requireDeposit={false}
        onRequireDepositChange={() => undefined}
      />
    );

    expect(screen.getByText('Require deposit')).toBeTruthy();
    expect(
      screen.queryByRole('switch', { name: 'Require deposit' })
    ).toBeNull();
    expect(screen.getByText('Turn on card payments.')).toBeTruthy();
    expect(screen.queryByText('$25 due to hold this appointment.')).toBeNull();
    expect(screen.getByRole('link', { name: 'Payments' })).toBeTruthy();
  });
});
