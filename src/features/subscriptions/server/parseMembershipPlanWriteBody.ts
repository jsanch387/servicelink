import {
  SERVICE_DURATION_MAX_MINUTES,
  SERVICE_DURATION_MIN_MINUTES,
} from '@/features/availability/utils/timeOptions';
import { MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT } from '../constants/membershipVisitDuration';
import type { SubscriptionCadenceUnit } from '../types/customerSubscriptionPlan';
import { OWNER_CADENCE_PRESETS } from '../types/ownerSubscriptionPlan';

const CADENCE_UNITS = new Set<SubscriptionCadenceUnit>([
  'week',
  'month',
  'year',
]);

function isOfferedCadence(unit: string, count: number): boolean {
  return OWNER_CADENCE_PRESETS.some(
    preset => preset.intervalUnit === unit && preset.intervalCount === count
  );
}

type BodyCadence = {
  intervalUnit?: unknown;
  intervalCount?: unknown;
  priceCents?: unknown;
};

export type MembershipPlanCadenceWrite = {
  intervalUnit: SubscriptionCadenceUnit;
  intervalCount: number;
  priceCents: number;
};

export type MembershipPlanPriceOptionWrite = {
  id?: string;
  name: string;
  visitDurationMinutes: number;
  prices: MembershipPlanCadenceWrite[];
};

export type MembershipPlanWriteBody = {
  name: string;
  description: string;
  visitDurationMinutes: number;
  cadenceOptions: MembershipPlanCadenceWrite[];
  priceOptions: MembershipPlanPriceOptionWrite[];
};

const OPTION_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseCadence(
  item: BodyCadence,
  seen: Set<string>
):
  | { ok: true; value: MembershipPlanCadenceWrite }
  | { ok: false; error: string } {
  const unit = item.intervalUnit;
  const count = item.intervalCount;
  const cents = item.priceCents;

  if (
    typeof unit !== 'string' ||
    !CADENCE_UNITS.has(unit as SubscriptionCadenceUnit)
  ) {
    return { ok: false, error: 'Invalid schedule option.' };
  }
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) {
    return { ok: false, error: 'Invalid schedule option.' };
  }
  if (!isOfferedCadence(unit, count)) {
    return { ok: false, error: 'That schedule is not available.' };
  }
  if (typeof cents !== 'number' || !Number.isInteger(cents) || cents <= 0) {
    return { ok: false, error: 'Invalid price.' };
  }

  const key = `${unit}:${count}`;
  if (seen.has(key)) {
    return {
      ok: false,
      error: 'Duplicate schedule options are not allowed.',
    };
  }
  seen.add(key);

  return {
    ok: true,
    value: {
      intervalUnit: unit as SubscriptionCadenceUnit,
      intervalCount: count,
      priceCents: cents,
    },
  };
}

function parseVisitDurationMinutes(raw: unknown): number | null {
  if (raw === undefined || raw === null) {
    return MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT;
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return null;
  if (
    raw < SERVICE_DURATION_MIN_MINUTES ||
    raw > SERVICE_DURATION_MAX_MINUTES ||
    raw % 30 !== 0
  ) {
    return null;
  }
  return raw;
}

export function parseMembershipPlanWriteBody(
  raw: unknown
): { ok: true; value: MembershipPlanWriteBody } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid body' };
  }

  const body = raw as {
    name?: unknown;
    description?: unknown;
    visitDurationMinutes?: unknown;
    cadenceOptions?: unknown;
    priceOptions?: unknown;
  };

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) {
    return { ok: false, error: 'Plan name is required.' };
  }

  const description =
    typeof body.description === 'string' ? body.description : '';

  const priceOptionsResult = parsePriceOptions(body.priceOptions);
  if (!priceOptionsResult.ok) return priceOptionsResult;
  const priceOptions = priceOptionsResult.value;

  const visitDurationFromBody = parseVisitDurationMinutes(
    body.visitDurationMinutes
  );
  const visitDurationMinutes =
    priceOptions.length > 0
      ? priceOptions[0]!.visitDurationMinutes
      : visitDurationFromBody;
  if (visitDurationMinutes == null) {
    return { ok: false, error: 'Enter a valid visit duration.' };
  }

  if (priceOptions.length === 0) {
    if (
      !Array.isArray(body.cadenceOptions) ||
      body.cadenceOptions.length === 0
    ) {
      return { ok: false, error: 'Add at least one pricing option.' };
    }
  }

  const cadenceOptions: MembershipPlanCadenceWrite[] = [];
  if (priceOptions.length === 0) {
    const seen = new Set<string>();
    for (const item of body.cadenceOptions as BodyCadence[]) {
      const parsed = parseCadence(item, seen);
      if (!parsed.ok) return parsed;
      cadenceOptions.push(parsed.value);
    }
  }

  return {
    ok: true,
    value: {
      name,
      description,
      visitDurationMinutes,
      cadenceOptions,
      priceOptions,
    },
  };
}

function parsePriceOptions(
  raw: unknown
):
  | { ok: true; value: MembershipPlanPriceOptionWrite[] }
  | { ok: false; error: string } {
  if (raw == null) return { ok: true, value: [] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'Invalid price options.' };
  }
  if (raw.length === 0) return { ok: true, value: [] };

  const priceOptions: MembershipPlanPriceOptionWrite[] = [];
  const names = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Invalid price options.' };
    }
    const row = item as {
      id?: unknown;
      name?: unknown;
      visitDurationMinutes?: unknown;
      prices?: unknown;
    };
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (!name) return { ok: false, error: 'Each price needs a name.' };
    const nameKey = name.toLowerCase();
    if (names.has(nameKey)) {
      return { ok: false, error: `${name} is listed more than once.` };
    }
    names.add(nameKey);

    const visitDurationMinutes = parseVisitDurationMinutes(
      row.visitDurationMinutes
    );
    if (visitDurationMinutes == null || row.visitDurationMinutes == null) {
      return { ok: false, error: `Enter a valid duration for ${name}.` };
    }

    if (!Array.isArray(row.prices) || row.prices.length === 0) {
      return { ok: false, error: `Add a price for ${name}.` };
    }

    const prices: MembershipPlanCadenceWrite[] = [];
    const seen = new Set<string>();
    for (const price of row.prices as BodyCadence[]) {
      const parsed = parseCadence(price, seen);
      if (!parsed.ok) return parsed;
      prices.push(parsed.value);
    }

    const id =
      typeof row.id === 'string' && OPTION_ID.test(row.id) ? row.id : undefined;
    priceOptions.push({ id, name, visitDurationMinutes, prices });
  }

  return { ok: true, value: priceOptions };
}
