'use client';

import {
  Button,
  DropdownSelect,
  Input,
  Modal,
  PriceInput,
  TimeSelect,
  toast,
} from '@/components/shared';
import { API_ROUTES } from '@/constants/routes';
import {
  isValidServiceDurationHHmm,
  minutesToServiceDurationHHmm,
  serviceDurationHHmmToMinutes,
} from '@/features/availability/utils/timeOptions';
import { useRouter } from 'next/navigation';
import React, { useMemo, useState } from 'react';
import {
  OWNER_CADENCE_PRESETS,
  type OwnerCadencePresetId,
  type OwnerSubscriptionPlan,
} from '../types/ownerSubscriptionPlan';
import {
  planUpdateWithAddedPrice,
  planUpdateWithEditedPrice,
  type PlanDetailPriceRow,
} from '../utils/planDetailPrices';

interface AddPlanPriceModalProps {
  plan: OwnerSubscriptionPlan;
  /** When set, the modal edits this price instead of adding one. */
  price?: PlanDetailPriceRow | null;
  /** People already billed on the price being edited. */
  hasSubscribers?: boolean;
  isOpen: boolean;
  onClose: () => void;
}

function positiveDollars(value: string): boolean {
  const dollars = Number.parseInt(value, 10);
  return Number.isFinite(dollars) && dollars > 0;
}

export const AddPlanPriceModal: React.FC<AddPlanPriceModalProps> = ({
  plan,
  price = null,
  hasSubscribers = false,
  isOpen,
  onClose,
}) => {
  const router = useRouter();
  const named = (plan.priceOptions?.length ?? 0) > 0;
  const defaultDuration = minutesToServiceDurationHHmm(
    named
      ? (plan.priceOptions?.[0]?.visitDurationMinutes ??
          plan.visitDurationMinutes)
      : plan.visitDurationMinutes
  );
  const [scheduleId, setScheduleId] = useState<OwnerCadencePresetId>('monthly');
  const [name, setName] = useState('');
  const [visitDurationHHmm, setVisitDurationHHmm] = useState(defaultDuration);
  const [priceDollars, setPriceDollars] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const editing = price != null;

  React.useEffect(() => {
    if (!isOpen) return;
    if (price) {
      const preset = OWNER_CADENCE_PRESETS.find(
        item =>
          item.intervalUnit === price.intervalUnit &&
          item.intervalCount === price.intervalCount
      );
      setScheduleId(preset?.id ?? 'monthly');
      setName(price.optionName ?? '');
      setVisitDurationHHmm(
        minutesToServiceDurationHHmm(price.visitDurationMinutes)
      );
      setPriceDollars(String(Math.round(price.priceCents / 100)));
    } else {
      setScheduleId('monthly');
      setName('');
      setVisitDurationHHmm(defaultDuration);
      setPriceDollars('');
    }
    setError(null);
  }, [isOpen, price, defaultDuration]);

  const ready = useMemo(() => {
    if (!positiveDollars(priceDollars)) return false;
    if (!named) return true;
    return (
      name.trim().length > 0 && isValidServiceDurationHHmm(visitDurationHHmm)
    );
  }, [named, name, visitDurationHHmm, priceDollars]);

  const resetAndClose = () => {
    if (isSaving) return;
    setName('');
    setPriceDollars('');
    setVisitDurationHHmm(defaultDuration);
    setScheduleId('monthly');
    setError(null);
    onClose();
  };

  const save = async () => {
    if (!ready) return;
    const preset = OWNER_CADENCE_PRESETS.find(item => item.id === scheduleId);
    if (!preset) return;
    const change = {
      name: named ? name : undefined,
      visitDurationMinutes: named
        ? serviceDurationHHmmToMinutes(visitDurationHHmm)
        : undefined,
      intervalUnit: preset.intervalUnit,
      intervalCount: preset.intervalCount,
      priceCents: Number.parseInt(priceDollars, 10) * 100,
    };
    const result = price
      ? planUpdateWithEditedPrice(plan, price.id, change)
      : planUpdateWithAddedPrice(plan, change);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch(API_ROUTES.MEMBERSHIPS_PLAN(plan.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result.value),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        setError(
          json?.error ??
            (editing
              ? 'Could not save this price. Try again.'
              : 'Could not add this price. Try again.')
        );
        setIsSaving(false);
        return;
      }
      toast.success(editing ? 'Price updated.' : 'Price added.');
      setIsSaving(false);
      setName('');
      setPriceDollars('');
      setError(null);
      onClose();
      router.refresh();
    } catch {
      setError(
        editing
          ? 'Could not save this price. Try again.'
          : 'Could not add this price. Try again.'
      );
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={resetAndClose}
      title={editing ? 'Edit price' : 'Add a price'}
      maxWidth="sm"
      fitKeyboard
      preventClose={isSaving}
      uniformHorizontalPadding16
      panelMaxHeightClass="h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] max-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] sm:h-auto sm:max-h-[90vh]"
      contentClassName="flex flex-col max-sm:min-h-0 max-sm:flex-1"
    >
      <div className="flex flex-1 flex-col gap-4 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:flex-none sm:pb-0">
        {named ? (
          <Input
            label="Name"
            placeholder="e.g. Truck"
            value={name}
            onChange={setName}
            required
          />
        ) : null}
        {named ? (
          <div>
            <p className="mb-2 text-sm font-medium text-white">Duration</p>
            <TimeSelect
              variant="duration"
              value={visitDurationHHmm}
              onChange={setVisitDurationHHmm}
              durationPlaceholder="Select duration"
              aria-label="Duration"
            />
          </div>
        ) : null}
        <DropdownSelect
          label="How often"
          value={scheduleId}
          onChange={value => setScheduleId(value as OwnerCadencePresetId)}
          options={OWNER_CADENCE_PRESETS.map(preset => ({
            value: preset.id,
            label: preset.label,
          }))}
        />
        <PriceInput
          label="Price"
          placeholder="0"
          value={priceDollars}
          onChange={setPriceDollars}
        />
        {editing && hasSubscribers ? (
          <p className="text-sm text-zinc-500">
            People already subscribed keep the price they pay now. This changes
            it for new customers.
          </p>
        ) : null}
        {error ? (
          <div className="rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
            {error}
          </div>
        ) : null}
        <div className="mt-auto flex flex-col gap-2 sm:mt-0 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            className="sm:flex-1"
            onClick={resetAndClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="inverse"
            className="sm:flex-1"
            disabled={!ready || isSaving}
            loading={isSaving}
            onClick={() => void save()}
          >
            {editing ? 'Save' : 'Add'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
