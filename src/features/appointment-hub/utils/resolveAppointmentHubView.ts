import {
  formatAppointmentHubConfirmedHeadline,
  formatAppointmentHubDayTime,
  formatAppointmentHubDuration,
  formatAppointmentHubMoney,
} from './formatAppointmentHubDisplay';
import type {
  AppointmentHubAction,
  AppointmentHubModel,
  AppointmentHubView,
} from '../types';

function receiptAction(model: AppointmentHubModel): AppointmentHubAction {
  return {
    kind: 'receipt',
    label: 'View receipt',
    href: model.receiptPath,
  };
}

function cancelledDepositCopy(model: AppointmentHubModel): string {
  if (model.payment.depositResolution === 'kept') {
    return 'This visit is no longer scheduled. The deposit was kept.';
  }
  if (model.payment.depositResolution === 'refunded') {
    if (model.payment.refundStatus === 'failed') {
      return 'This visit is no longer scheduled. The deposit refund did not go through.';
    }
    if (model.payment.refundStatus === 'pending') {
      return 'This visit is no longer scheduled. Your deposit refund is on the way.';
    }
    return 'This visit is no longer scheduled. Your deposit was refunded.';
  }
  return 'This visit is no longer scheduled.';
}

function depositDueCents(model: AppointmentHubModel): number {
  if (model.payment.depositCents <= 0) return 0;
  return Math.max(
    0,
    Math.min(
      model.payment.remainingCents,
      model.payment.depositCents - model.payment.paidCents
    )
  );
}

function depositAction(): AppointmentHubAction {
  return {
    kind: 'pay',
    label: 'Pay deposit',
    href: null,
  };
}

function calendarAction(): AppointmentHubAction {
  return {
    kind: 'calendar',
    label: 'Add to calendar',
    href: null,
  };
}

function invoiceAction(model: AppointmentHubModel): AppointmentHubAction {
  return {
    kind: 'invoice',
    label: 'Pay invoice',
    href: model.invoicePath,
  };
}

function reviewAction(model: AppointmentHubModel): AppointmentHubAction {
  return {
    kind: 'review',
    label: 'Leave a review',
    href: model.reviewKind === 'google' ? model.googleReviewUrl : null,
  };
}

function visitWhen(model: AppointmentHubModel): string {
  return `${formatAppointmentHubDayTime(model.scheduledDate, model.startTime)}`;
}

type AppointmentHubStepId = 'booked' | 'on_the_way' | 'started' | 'done';

function stepsFor(model: AppointmentHubModel): AppointmentHubView['steps'] {
  const shopVisit = model.locationKind === 'shop';
  const order: AppointmentHubStepId[] = shopVisit
    ? ['booked', 'started', 'done']
    : ['booked', 'on_the_way', 'started', 'done'];
  let current: AppointmentHubStepId = 'booked';

  if (model.bookingStatus === 'completed' || model.jobStatus === 'completed') {
    current = 'done';
  } else if (model.workFinished || model.jobStatus === 'in_progress') {
    current = 'started';
  } else if (!shopVisit && model.jobStatus === 'on_the_way') {
    current = 'on_the_way';
  }

  const currentIndex = order.indexOf(current);
  const labels: Record<AppointmentHubStepId, string> = {
    booked: model.bookingStatus === 'requested' ? 'Requested' : 'Booked',
    on_the_way: 'On the way',
    started: 'Started',
    done: 'Done',
  };

  return order.map((id, index) => ({
    id,
    label: labels[id],
    state:
      model.bookingStatus === 'requested'
        ? index === 0
          ? 'current'
          : 'todo'
        : index < currentIndex
          ? 'done'
          : index === currentIndex
            ? 'current'
            : 'todo',
  }));
}

function baseView(
  model: AppointmentHubModel,
  patch: Partial<AppointmentHubView> &
    Pick<AppointmentHubView, 'statusLabel' | 'headline' | 'supporting'>
): AppointmentHubView {
  return {
    statusTone: 'info',
    steps: stepsFor(model),
    showSteps: true,
    showCalendar: false,
    showAmountDue: false,
    dueLabel: 'Amount due',
    dueCents: 0,
    showReview: false,
    reviewKind: null,
    showCancel: false,
    primaryAction: null,
    secondaryAction: null,
    footerAction: null,
    ...patch,
  };
}

export function resolveAppointmentHubView(
  model: AppointmentHubModel
): AppointmentHubView {
  const remaining = model.payment.remainingCents > 0;
  const unpaidInvoice = model.invoiceDue && Boolean(model.invoicePath);
  const when = visitWhen(model);

  if (model.bookingStatus === 'cancelled') {
    return baseView(model, {
      statusLabel: 'Cancelled',
      statusTone: 'muted',
      headline: 'Appointment cancelled',
      supporting: cancelledDepositCopy(model),
      showSteps: false,
      steps: [],
    });
  }

  if (model.bookingStatus === 'expired') {
    return baseView(model, {
      statusLabel: 'Expired',
      statusTone: 'muted',
      headline: 'Request expired',
      supporting: 'This appointment request was not confirmed.',
      showSteps: false,
      steps: [],
    });
  }

  if (model.bookingStatus === 'requested') {
    return baseView(model, {
      statusLabel: 'Requested',
      statusTone: 'warning',
      headline: 'Waiting for confirmation',
      supporting: `${when} · We’ll text you when this is confirmed.`,
    });
  }

  if (model.bookingStatus === 'completed' || model.jobStatus === 'completed') {
    if (unpaidInvoice) {
      return baseView(model, {
        statusLabel: 'Complete',
        statusTone: 'success',
        headline: 'Your appointment is ready',
        supporting: when,
        showAmountDue: true,
        dueLabel: 'Amount due',
        dueCents: model.payment.remainingCents,
        primaryAction: invoiceAction(model),
        footerAction: model.receiptPath ? receiptAction(model) : null,
      });
    }

    if (remaining) {
      return baseView(model, {
        statusLabel: 'Complete',
        statusTone: 'success',
        headline: 'Your appointment is complete',
        supporting: when,
        showAmountDue: true,
        dueLabel: 'Amount due',
        dueCents: model.payment.remainingCents,
        footerAction: model.receiptPath ? receiptAction(model) : null,
      });
    }

    const reviewKind = model.reviewSubmitted ? null : model.reviewKind;
    return baseView(model, {
      statusLabel: 'Paid',
      statusTone: 'success',
      headline: 'All done. Thank you!',
      supporting: `Paid ${formatAppointmentHubMoney(model.payment.paidCents + model.payment.tipCents)}`,
      showReview: Boolean(reviewKind) || model.reviewSubmitted,
      reviewKind: model.reviewSubmitted ? 'servicelink' : reviewKind,
      primaryAction: reviewKind === 'google' ? reviewAction(model) : null,
      footerAction: receiptAction(model),
    });
  }

  if (model.workFinished) {
    return baseView(model, {
      statusLabel: 'Finished',
      statusTone: 'info',
      headline: 'Your service is finished',
      supporting: when,
      showAmountDue: remaining,
      dueLabel: 'Amount due',
      dueCents: model.payment.remainingCents,
    });
  }

  if (model.jobStatus === 'in_progress') {
    return baseView(model, {
      statusLabel: 'In progress',
      statusTone: 'info',
      headline: 'Your service is underway',
      supporting: when,
    });
  }

  if (model.jobStatus === 'on_the_way' && model.locationKind !== 'shop') {
    return baseView(model, {
      statusLabel: 'On the way',
      statusTone: 'info',
      headline: 'We’re on our way',
      supporting: 'Heading to your address',
    });
  }

  const depositDue = depositDueCents(model);
  if (depositDue > 0) {
    return baseView(model, {
      statusLabel: 'Confirmed',
      statusTone: 'warning',
      headline: formatAppointmentHubConfirmedHeadline(model.scheduledDate),
      supporting: `${when} · About ${formatAppointmentHubDuration(model.durationMinutes)}`,
      showAmountDue: true,
      dueLabel: 'Deposit due',
      dueCents: depositDue,
      primaryAction: depositAction(),
      secondaryAction: calendarAction(),
    });
  }

  return baseView(model, {
    statusLabel: 'Confirmed',
    statusTone: 'success',
    headline: formatAppointmentHubConfirmedHeadline(model.scheduledDate),
    supporting: `${when} · About ${formatAppointmentHubDuration(model.durationMinutes)}`,
    showCalendar: true,
  });
}
