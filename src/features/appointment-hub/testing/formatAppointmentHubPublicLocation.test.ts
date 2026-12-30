import { describe, expect, it } from 'vitest';
import { formatAppointmentHubPublicLocation } from '../utils/formatAppointmentHubDisplay';
import { mockAppointmentHubModel } from '../server/appointmentHubPreview';
import { resolveAppointmentHubView } from '../utils/resolveAppointmentHubView';

describe('formatAppointmentHubPublicLocation', () => {
  it('keeps the full shop address for a shop visit', () => {
    expect(
      formatAppointmentHubPublicLocation({
        locationType: 'shop',
        shop: {
          street: '1010 N Eighth Street',
          city: 'Carlsbad',
          state: 'NM',
          zip: '88220',
        },
        customerCity: 'Candler',
        customerState: 'NC',
      })
    ).toEqual({
      kind: 'shop',
      title: '1010 N Eighth Street',
      detail: 'Carlsbad, NM 88220',
    });
  });

  it('hides the street on a mobile visit', () => {
    expect(
      formatAppointmentHubPublicLocation({
        locationType: 'mobile',
        shop: {
          street: '1010 N Eighth Street',
          city: 'Carlsbad',
          state: 'NM',
          zip: '88220',
        },
        customerCity: 'Candler',
        customerState: 'NC',
      })
    ).toEqual({
      kind: 'mobile',
      title: 'At your address',
      detail: 'Candler, NC',
    });
  });

  it('treats a missing location type as mobile', () => {
    expect(
      formatAppointmentHubPublicLocation({
        locationType: null,
        shop: {},
        customerCity: 'Candler',
        customerState: 'NC',
      }).title
    ).toBe('At your address');
  });
});

describe('on the way location copy', () => {
  it('does not repeat a street for a mobile visit', () => {
    const view = resolveAppointmentHubView({
      ...mockAppointmentHubModel(),
      jobStatus: 'on_the_way',
    });
    expect(view.supporting).toBe('Heading to your address');
  });
});
