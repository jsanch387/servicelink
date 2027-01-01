/**
 * HTML for availability booking emails — owner notification and customer confirmation (V2).
 */

import { formatPhoneUsDisplay } from '@/lib/formatPhoneUs';
import { escapeHtml } from '../utils/escapeHtml';
import { buildEmailJobsReceiptCardHtml } from '../utils/emailJobsReceiptCard';
import { formatDurationForEmail } from '../utils/formatDurationForEmail';
import { formatJobCountLabel } from '../utils/formatJobCountLabel';
import {
  serviceLinkEmailCta,
  serviceLinkEmailDetailRow,
  serviceLinkEmailDiscountLineRow,
  serviceLinkEmailFootnote,
  serviceLinkEmailPriceLineRow,
  serviceLinkEmailPriceTotalRow,
  serviceLinkEmailSection,
  serviceLinkEmailServiceAndPricingContent,
  serviceLinkEmailStatementBlock,
  SERVICE_LINK_EMAIL_FONT,
  wrapServiceLinkEmail,
} from '../utils/serviceLinkEmailLayout';
import type { AvailabilityBookingNotificationPayload } from './types';

export type AvailabilityBookingEmailOptions =
  | { audience: 'owner'; dashboardBookingsUrl: string }
  | { audience: 'customer'; businessName: string };

function formatTimeHHmm(hhmm: string): string {
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return hhmm;
  const hour = parseInt(match[1], 10);
  const min = match[2];
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${h12}:${min} ${ampm}`;
}

/** Format YYYY-MM-DD as "February 26, 2026". */
function formatDateLong(dateStr: string): string {
  const date = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatPriceCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function paymentSummaryFootnoteHtml(
  block: NonNullable<AvailabilityBookingNotificationPayload['paymentSummary']>,
  options: AvailabilityBookingEmailOptions
): string {
  if (block.stripeCardPayment) {
    if (options.audience === 'owner') {
      const text =
        'The customer paid by card through ServiceLink. They may receive a receipt from Stripe—that email is for this payment only, not a duplicate charge. Collect any remaining balance according to your agreement with the customer.';
      return serviceLinkEmailFootnote(text);
    }
    return '';
  }
  if (block.note?.trim()) {
    return serviceLinkEmailFootnote(block.note.trim());
  }
  return '';
}

function buildPaymentSummarySection(
  payload: AvailabilityBookingNotificationPayload,
  options: AvailabilityBookingEmailOptions,
  addSection: (title: string, rowsHtml: string) => void
): string {
  const block = payload.paymentSummary;
  if (!block) return '';
  const statementHeading = block.statement?.heading.trim() ?? '';
  const hasRows = Boolean(block.rows?.length);
  if (!statementHeading && !hasRows) return '';

  const title = (block.title ?? 'Payment').trim();
  if (statementHeading) {
    addSection(
      title,
      serviceLinkEmailStatementBlock(statementHeading, block.statement?.detail)
    );
    return '';
  }

  const rows = block.rows.map((r, i) =>
    serviceLinkEmailDetailRow(r.label, r.value, {
      isLast:
        i === block.rows.length - 1 &&
        !paymentSummaryFootnoteHtml(block, options),
    })
  );
  addSection(title, rows.join(''));
  return paymentSummaryFootnoteHtml(block, options);
}

function formatVehicleLineFromParts(
  year?: string,
  make?: string,
  model?: string
): string | null {
  const parts = [year?.trim(), make?.trim(), model?.trim()].filter(Boolean);
  if (parts.length === 0) return null;
  return parts.join(' ');
}

function formatVehicleLine(
  payload: AvailabilityBookingNotificationPayload
): string | null {
  return formatVehicleLineFromParts(
    payload.customerVehicleYear,
    payload.customerVehicleMake,
    payload.customerVehicleModel
  );
}

function formatPetLineFromParts(
  name?: string,
  species?: string,
  breed?: string,
  size?: string
): string | null {
  const identity = [name?.trim(), breed?.trim()].filter(Boolean).join(' · ');
  const extras = [species?.trim(), size?.trim()].filter(Boolean).join(' · ');
  if (identity && extras) return `${identity} · ${extras}`;
  return identity || extras || null;
}

function formatPetLine(
  payload: AvailabilityBookingNotificationPayload
): string | null {
  return formatPetLineFromParts(
    payload.customerPetName,
    payload.customerPetSpecies,
    payload.customerPetBreed,
    payload.customerPetSize
  );
}

function buildMultiJobPricingRowsHtml(
  payload: AvailabilityBookingNotificationPayload
): string {
  const jobs = payload.jobs ?? [];
  let visitGross = 0;
  for (const job of jobs) {
    const serviceCents =
      job.servicePriceCents != null && Number.isFinite(job.servicePriceCents)
        ? job.servicePriceCents
        : 0;
    const addOns = job.selectedAddOns ?? [];
    const gross =
      job.totalPriceCents != null && Number.isFinite(job.totalPriceCents)
        ? job.totalPriceCents
        : serviceCents + addOns.reduce((s, a) => s + a.priceCents, 0);
    visitGross += gross;
  }

  const grossForDisplay =
    payload.totalPriceCents != null && Number.isFinite(payload.totalPriceCents)
      ? payload.totalPriceCents
      : visitGross;

  const appointmentDiscount =
    payload.discount != null && payload.discount.discountCents > 0
      ? payload.discount
      : null;

  const salesTax =
    payload.salesTax != null && payload.salesTax.taxCents > 0
      ? payload.salesTax
      : null;

  if (appointmentDiscount) {
    const visitEstimated =
      appointmentDiscount.estimatedTotalCents >= 0
        ? appointmentDiscount.estimatedTotalCents
        : Math.max(0, grossForDisplay - appointmentDiscount.discountCents);
    const totalCents = visitEstimated + (salesTax?.taxCents ?? 0);
    return [
      serviceLinkEmailPriceLineRow(
        'Subtotal',
        formatPriceCents(grossForDisplay)
      ),
      serviceLinkEmailDiscountLineRow(
        appointmentDiscount.label,
        `-${formatPriceCents(appointmentDiscount.discountCents)}`
      ),
      ...(salesTax
        ? [
            serviceLinkEmailPriceLineRow(
              salesTax.label,
              formatPriceCents(salesTax.taxCents)
            ),
          ]
        : []),
      serviceLinkEmailPriceTotalRow('Total', formatPriceCents(totalCents)),
    ].join('');
  }

  const totalCents = grossForDisplay + (salesTax?.taxCents ?? 0);
  return [
    serviceLinkEmailPriceLineRow('Subtotal', formatPriceCents(grossForDisplay)),
    ...(salesTax
      ? [
          serviceLinkEmailPriceLineRow(
            salesTax.label,
            formatPriceCents(salesTax.taxCents)
          ),
        ]
      : []),
    serviceLinkEmailPriceTotalRow('Total', formatPriceCents(totalCents)),
  ].join('');
}

function buildWhenAndWhereRowsHtml(
  payload: AvailabilityBookingNotificationPayload,
  options: AvailabilityBookingEmailOptions
): string {
  const timeLabel = formatTimeHHmm(payload.startTime);
  const dateLabel = formatDateLong(payload.scheduledDate);
  const durationLabel = formatDurationForEmail(payload.durationMinutes);
  const loc = payload.serviceLocation;

  const rows: Array<{ label: string; value: string }> = [
    { label: 'Date', value: dateLabel },
    { label: 'Time', value: `${timeLabel} · ${durationLabel}` },
  ];

  if (loc?.formattedAddress) {
    const addressLabel =
      options.audience === 'customer' && loc.type === 'shop'
        ? 'Shop'
        : 'Address';
    rows.push({ label: addressLabel, value: loc.formattedAddress });
  }

  return buildDetailRows(rows);
}

function buildOwnerCustomerRowsHtml(
  payload: AvailabilityBookingNotificationPayload
): string {
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Name', value: payload.customerName },
  ];
  const email = payload.customerEmail?.trim();
  if (email) rows.push({ label: 'Email', value: email });
  const phone = payload.customerPhone?.trim();
  if (phone) {
    rows.push({ label: 'Phone', value: formatPhoneUsDisplay(phone) });
  }
  return buildDetailRows(rows);
}

function buildLocationSection(
  payload: AvailabilityBookingNotificationPayload,
  options: AvailabilityBookingEmailOptions,
  addSection: (title: string, rowsHtml: string) => void
): void {
  const loc = payload.serviceLocation;
  if (!loc?.formattedAddress) return;

  if (options.audience === 'owner') {
    if (loc.type === 'mobile') {
      addSection(
        'Service address',
        serviceLinkEmailDetailRow('Address', loc.formattedAddress, {
          isLast: true,
        })
      );
      return;
    }
    addSection(
      'Service location',
      [
        serviceLinkEmailDetailRow('Type', 'Shop visit'),
        serviceLinkEmailDetailRow('Your shop', loc.formattedAddress, {
          isLast: true,
        }),
      ].join('')
    );
    return;
  }

  if (loc.type === 'shop') {
    addSection(
      'Visit us at',
      serviceLinkEmailDetailRow('Shop address', loc.formattedAddress, {
        isLast: true,
      })
    );
    return;
  }

  addSection(
    'Service address',
    serviceLinkEmailDetailRow('Address', loc.formattedAddress, { isLast: true })
  );
}

function buildDetailRows(
  rows: Array<{ label: string; value: string }>
): string {
  return rows
    .map((row, i) =>
      serviceLinkEmailDetailRow(row.label, row.value, {
        isLast: i === rows.length - 1,
      })
    )
    .join('');
}

function formatMultilineForEmail(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, '<br />');
}

function buildNotesSection(
  notes: string,
  addSection: (title: string, rowsHtml: string) => void
): void {
  const trimmed = notes.trim();
  if (!trimmed) return;
  addSection(
    'Notes',
    `
      <tr>
        <td colspan="2" style="padding:0;font-family:${SERVICE_LINK_EMAIL_FONT};font-size:14px;line-height:22px;font-weight:500;color:#fafafa;word-break:break-word;overflow-wrap:break-word;">
          ${formatMultilineForEmail(trimmed)}
        </td>
      </tr>
    `.trim()
  );
}

export function buildAvailabilityBookingEmailHtml(
  payload: AvailabilityBookingNotificationPayload,
  options: AvailabilityBookingEmailOptions
): string {
  const timeLabel = formatTimeHHmm(payload.startTime);
  const dateLabel = formatDateLong(payload.scheduledDate);
  const durationLabel = formatDurationForEmail(payload.durationMinutes);

  const vehicleLine = formatVehicleLine(payload);
  const petLine = formatPetLine(payload);
  const addOns = payload.selectedAddOns ?? [];
  const optionLabel = payload.servicePriceOptionLabel?.trim();

  const hasBasePrice =
    payload.servicePriceCents != null &&
    Number.isFinite(payload.servicePriceCents);
  const basePriceLabel = hasBasePrice
    ? formatPriceCents(payload.servicePriceCents!)
    : null;

  const salesTax =
    payload.salesTax != null && payload.salesTax.taxCents > 0
      ? payload.salesTax
      : null;
  const priceBeforeTaxCents =
    payload.discount != null && payload.discount.estimatedTotalCents >= 0
      ? payload.discount.estimatedTotalCents
      : payload.totalPriceCents != null &&
          Number.isFinite(payload.totalPriceCents)
        ? payload.totalPriceCents
        : null;
  const totalLabel =
    priceBeforeTaxCents != null
      ? formatPriceCents(priceBeforeTaxCents + (salesTax?.taxCents ?? 0))
      : null;

  const discountForEmail =
    payload.discount != null && payload.discount.discountCents > 0
      ? {
          label: payload.discount.label,
          // ASCII hyphen — unicode minus can render poorly in some clients.
          amountLabel: `-${formatPriceCents(payload.discount.discountCents)}`,
        }
      : null;

  const serviceLineItems: Array<{
    label: string;
    price: string;
    isAddOn?: boolean;
  }> = [];
  if (hasBasePrice && basePriceLabel) {
    serviceLineItems.push({
      label: payload.serviceName,
      price: basePriceLabel,
    });
  }
  for (const addOn of addOns) {
    serviceLineItems.push({
      label: addOn.name,
      price: formatPriceCents(addOn.priceCents),
      isAddOn: true,
    });
  }

  const showServiceSection =
    Boolean(payload.serviceName?.trim()) ||
    serviceLineItems.length > 0 ||
    addOns.length > 0 ||
    discountForEmail != null;

  const appointmentRows: Array<{ label: string; value: string }> = [];
  if (options.audience === 'customer') {
    appointmentRows.push({
      label: 'Business',
      value: options.businessName,
    });
  }
  appointmentRows.push(
    { label: 'Date', value: dateLabel },
    {
      label: 'Time',
      value: `${timeLabel} (${durationLabel})`,
    }
  );

  const customerEmail = payload.customerEmail?.trim();
  const ownerCustomerRows: Array<{ label: string; value: string }> = [
    { label: 'Name', value: payload.customerName },
  ];
  if (customerEmail)
    ownerCustomerRows.push({ label: 'Email', value: customerEmail });
  if (vehicleLine)
    ownerCustomerRows.push({ label: 'Vehicle', value: vehicleLine });
  if (petLine) ownerCustomerRows.push({ label: 'Pet', value: petLine });
  ownerCustomerRows.push(
    { label: 'Date', value: dateLabel },
    { label: 'Time', value: `${timeLabel} (${durationLabel})` }
  );

  const isMultiJob = (payload.jobs?.length ?? 0) > 0;

  const sectionHtmlParts: string[] = [];
  let sectionCount = 0;
  const addSection = (title: string, rowsHtml: string) => {
    sectionHtmlParts.push(
      serviceLinkEmailSection(title, rowsHtml, {
        isFirst: sectionCount === 0,
      })
    );
    sectionCount += 1;
  };

  if (options.audience === 'owner') {
    if (isMultiJob) {
      addSection('Customer', buildOwnerCustomerRowsHtml(payload));
      addSection('When & where', buildWhenAndWhereRowsHtml(payload, options));
    } else {
      addSection('Customer info', buildDetailRows(ownerCustomerRows));
      buildLocationSection(payload, options, addSection);
    }
  } else {
    // Customer emails: skip self contact card (they already know who they are).
    if (isMultiJob) {
      addSection('When & where', buildWhenAndWhereRowsHtml(payload, options));
    } else {
      addSection('Your appointment', buildDetailRows(appointmentRows));
      buildLocationSection(payload, options, addSection);
    }
  }

  if (isMultiJob) {
    addSection('Jobs', buildEmailJobsReceiptCardHtml(payload.jobs));
    addSection('Pricing', buildMultiJobPricingRowsHtml(payload));
  } else if (showServiceSection) {
    addSection(
      'Service details',
      serviceLinkEmailServiceAndPricingContent({
        serviceName: payload.serviceName,
        optionLabel: optionLabel || undefined,
        lineItems: serviceLineItems,
        totalLabel:
          serviceLineItems.length > 0 || discountForEmail || salesTax
            ? totalLabel
            : null,
        discount: discountForEmail,
        salesTax: salesTax
          ? {
              label: salesTax.label,
              amountLabel: formatPriceCents(salesTax.taxCents),
            }
          : null,
      })
    );
  }

  buildNotesSection(payload.customerNotes ?? '', addSection);

  const paymentFootnote = buildPaymentSummarySection(
    payload,
    options,
    addSection
  );

  const customerHubUrl = payload.hubUrl?.trim() || '';
  const ctaHtml =
    options.audience === 'owner'
      ? serviceLinkEmailCta(options.dashboardBookingsUrl, 'View in dashboard')
      : customerHubUrl
        ? serviceLinkEmailCta(
            customerHubUrl,
            payload.depositRequired ? 'Pay deposit' : 'View appointment',
            { fullWidth: true }
          )
        : '';

  const sectionsHtml = [...sectionHtmlParts, paymentFootnote, ctaHtml]
    .filter(Boolean)
    .join('');

  const createdByOwner = payload.createdByOwner === true;
  const appointmentRequest =
    payload.appointmentRequest === true && !createdByOwner;
  const jobCount = payload.jobs?.length ?? 0;

  const heading =
    options.audience === 'owner'
      ? appointmentRequest
        ? 'New appointment request'
        : createdByOwner
          ? 'Appointment created'
          : 'New appointment'
      : payload.depositRequired
        ? 'Deposit requested to confirm'
        : 'Your appointment is confirmed';

  const depositAmountLabel =
    typeof payload.depositAmountCents === 'number' &&
    payload.depositAmountCents > 0
      ? formatPriceCents(payload.depositAmountCents)
      : null;

  const subtitle =
    options.audience === 'owner'
      ? appointmentRequest
        ? `${payload.customerName} requested an appointment. Here are the details:`
        : createdByOwner
          ? isMultiJob
            ? formatJobCountLabel(jobCount)
            : `You scheduled this appointment for ${payload.customerName}. Here are the details:`
          : 'You have a new appointment. Here are the details:'
      : payload.depositRequired
        ? depositAmountLabel
          ? `A ${depositAmountLabel} deposit is requested to confirm.`
          : 'A deposit is requested to confirm.'
        : isMultiJob
          ? `${options.businessName} · ${formatJobCountLabel(jobCount)}`
          : `Here are the details for your visit with ${options.businessName}:`;

  const footerHtml =
    options.audience === 'owner'
      ? appointmentRequest
        ? `This email was sent because someone requested an appointment with your business.<br>&copy; ${new Date().getFullYear()} ServiceLink.`
        : createdByOwner
          ? `You received this email because an appointment was created from your dashboard.<br>&copy; ${new Date().getFullYear()} ServiceLink.`
          : `This email was sent because someone booked an appointment with your business.<br>&copy; ${new Date().getFullYear()} ServiceLink.`
      : `You received this email because an appointment was scheduled using this address.<br>&copy; ${new Date().getFullYear()} ServiceLink.`;

  return wrapServiceLinkEmail({
    title: 'Appointment',
    heading,
    subtitle,
    bodyHtml: sectionsHtml,
    footerHtml,
  });
}

export function getAvailabilityBookingNotificationSubject(
  customerName: string,
  options?: { createdByOwner?: boolean; appointmentRequest?: boolean }
): string {
  if (options?.appointmentRequest && !options.createdByOwner) {
    return `New appointment request from ${customerName}`;
  }
  if (options?.createdByOwner) {
    return `Appointment created for ${customerName}`;
  }
  return `New appointment from ${customerName}`;
}

export function getAvailabilityBookingCustomerSubject(
  businessName: string,
  options?: { depositRequired?: boolean }
): string {
  if (options?.depositRequired) {
    return 'A deposit is required';
  }
  return `Your appointment with ${businessName}`;
}
