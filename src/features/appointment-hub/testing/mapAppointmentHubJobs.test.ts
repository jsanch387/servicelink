import { describe, expect, it } from 'vitest';
import { mapAppointmentHubJobs } from '../server/mapAppointmentHubJobs';

describe('mapAppointmentHubJobs', () => {
  it('keeps add-ons as their own priced lines', () => {
    const jobs = mapAppointmentHubJobs({
      service_name: 'Standard Interior — Sedan/Coupe',
      service_price_cents: 11500,
      addon_details: [
        { name: 'Seat Stain Removal', priceCents: 10000 },
        { name: 'Carpet Shampoo and Stain Removal', priceCents: 10000 },
      ],
      job_details: null,
      customer_vehicle_year: '2018',
      customer_vehicle_make: 'Honda',
      customer_vehicle_model: 'Civic',
    });

    expect(jobs).toEqual([
      {
        name: 'Standard Interior — Sedan/Coupe',
        detail: '',
        priceCents: 11500,
        vehicleLine: '2018 Honda Civic',
        addOns: [
          { name: 'Seat Stain Removal', priceCents: 10000 },
          { name: 'Carpet Shampoo and Stain Removal', priceCents: 10000 },
        ],
      },
    ]);
  });

  it('expands stored job details into separate services', () => {
    const jobs = mapAppointmentHubJobs({
      service_name: 'Visit',
      service_price_cents: 0,
      addon_details: [],
      job_details: [
        {
          serviceName: 'Signature Shine',
          servicePriceCents: 21000,
          servicePriceOptionLabel: 'SUV',
          selectedAddOns: [
            { id: '1', name: 'Rain repellent', priceCents: 7500 },
          ],
          vehicle: { year: '2017', make: 'Toyota', model: 'Camry' },
        },
        {
          serviceName: 'Interior Reset',
          servicePriceCents: 12000,
          selectedAddOns: [],
          vehicle: { year: '2019', make: 'Honda', model: 'CR-V' },
        },
      ],
      customer_vehicle_year: null,
      customer_vehicle_make: null,
      customer_vehicle_model: null,
    });

    expect(jobs).toHaveLength(2);
    expect(jobs[0]?.addOns).toEqual([
      { name: 'Rain repellent', priceCents: 7500 },
    ]);
    expect(jobs[0]?.vehicleLine).toBe('2017 Toyota Camry');
    expect(jobs[1]?.vehicleLine).toBe('2019 Honda CR-V');
  });
});
