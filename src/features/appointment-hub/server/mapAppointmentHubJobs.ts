import {
  formatJobVehicleLine,
  parseStoredBookingJobDetails,
} from '@/features/availability/booking/utils/parseStoredBookingJobDetails';
import { resolveBookingLineSubtotalCents } from '@/features/availability/booking/utils/resolveBookingLineSubtotalCents';
import type { AppointmentHubAddOn, AppointmentHubJob } from '../types';

export interface AppointmentHubJobSource {
  service_name: string;
  service_price_cents: number | null;
  addon_details: unknown;
  job_details: unknown;
  customer_vehicle_year: string | null;
  customer_vehicle_make: string | null;
  customer_vehicle_model: string | null;
}

function vehicleLineFromRow(row: AppointmentHubJobSource): string | null {
  const line = [
    row.customer_vehicle_year,
    row.customer_vehicle_make,
    row.customer_vehicle_model,
  ]
    .map(part => part?.trim())
    .filter(Boolean)
    .join(' ');
  return line || null;
}

function parseAddOns(raw: unknown): AppointmentHubAddOn[] {
  const list = Array.isArray(raw)
    ? raw
    : raw &&
        typeof raw === 'object' &&
        Array.isArray((raw as { addons?: unknown }).addons)
      ? (raw as { addons: unknown[] }).addons
      : [];

  return list.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const name =
      typeof (item as { name?: unknown }).name === 'string'
        ? (item as { name: string }).name.trim()
        : '';
    const priceCents = (item as { priceCents?: unknown }).priceCents;
    if (!name) return [];
    return [
      {
        name,
        priceCents:
          typeof priceCents === 'number' && Number.isFinite(priceCents)
            ? Math.max(0, Math.round(priceCents))
            : 0,
      },
    ];
  });
}

export function mapAppointmentHubJobs(
  row: AppointmentHubJobSource
): AppointmentHubJob[] {
  const bookingVehicle = vehicleLineFromRow(row);
  const storedJobs = parseStoredBookingJobDetails(row.job_details);

  if (storedJobs.length > 0) {
    const storedHaveAddOns = storedJobs.some(
      job => job.selectedAddOns.length > 0
    );
    const fallbackAddOns = storedHaveAddOns
      ? []
      : parseAddOns(row.addon_details);

    return storedJobs.map((job, index) => ({
      name: job.serviceName,
      detail: job.servicePriceOptionLabel ?? '',
      priceCents: job.servicePriceCents,
      vehicleLine: formatJobVehicleLine(job.vehicle) || bookingVehicle,
      addOns:
        job.selectedAddOns.length > 0
          ? job.selectedAddOns.map(addOn => ({
              name: addOn.name,
              priceCents: addOn.priceCents,
            }))
          : index === 0
            ? fallbackAddOns
            : [],
    }));
  }

  const line = resolveBookingLineSubtotalCents({
    servicePriceCents: row.service_price_cents,
    addonDetails: row.addon_details,
    jobDetails: row.job_details,
  });

  return [
    {
      name: row.service_name?.trim() || 'Service',
      detail: '',
      priceCents: line.serviceCents,
      vehicleLine: bookingVehicle,
      addOns: parseAddOns(row.addon_details),
    },
  ];
}

export function appointmentHubJobsSubtotalCents(
  jobs: AppointmentHubJob[]
): number {
  return jobs.reduce(
    (sum, job) =>
      sum +
      job.priceCents +
      job.addOns.reduce((addOnSum, addOn) => addOnSum + addOn.priceCents, 0),
    0
  );
}
