'use client';

import {
  Button,
  DropdownSelect,
  IconButton,
  Input,
  Modal,
  PriceInput,
  TimeSelect,
} from '@/components/shared';
import {
  formatServiceDurationSelectLabel,
  isValidServiceDurationHHmm,
} from '@/features/availability/utils/timeOptions';
import { PlusIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import React, { useMemo, useState } from 'react';
import { quotePublicBookingSalesTax } from '@/features/availability/booking/utils/publicBookingSalesTax';
import type { SubscriptionCadenceOption } from '../types/customerSubscriptionPlan';
import {
  OWNER_CADENCE_PRESETS,
  type OwnerCadencePreset,
  type OwnerCadencePresetId,
} from '../types/ownerSubscriptionPlan';
import {
  formatCadenceOptionLabel,
  formatCadencePriceSuffix,
  formatSubscriptionPriceCents,
} from '../utils/formatSubscriptionPrice';
import { MembershipTaxCaption } from './MembershipTaxCaption';

export type PlanPricingMode = 'single' | 'options';

export interface SubscriptionPriceOptionDraft {
  id: string;
  name: string;
  visitDurationHHmm: string;
  /** Dollar strings keyed by schedule preset. */
  pricesDollars: Partial<Record<OwnerCadencePresetId, string>>;
}

interface EditorDraft {
  id: string | null;
  scheduleId: OwnerCadencePresetId;
  name: string;
  visitDurationHHmm: string;
  priceDollars: string;
}

interface SubscriptionPlanPricingStepProps {
  mode: PlanPricingMode;
  onModeChange: (mode: PlanPricingMode) => void;
  visitDurationHHmm: string;
  onVisitDurationChange: (value: string) => void;
  cadences: SubscriptionCadenceOption[];
  onCadencesChange: (next: SubscriptionCadenceOption[]) => void;
  schedules: OwnerCadencePresetId[];
  onSchedulesChange: (next: OwnerCadencePresetId[]) => void;
  drafts: SubscriptionPriceOptionDraft[];
  onDraftsChange: (next: SubscriptionPriceOptionDraft[]) => void;
  defaultDurationHHmm: string;
  salesTaxEnabled?: boolean;
  salesTaxRateBps?: number;
  onBack: () => void;
  onContinue: () => void;
}

function positiveDollars(value: string | undefined): boolean {
  const dollars = Number.parseInt(value ?? '', 10);
  return Number.isFinite(dollars) && dollars > 0;
}

function presetForCadence(
  cadence: SubscriptionCadenceOption
): OwnerCadencePreset | undefined {
  return OWNER_CADENCE_PRESETS.find(
    preset =>
      preset.intervalUnit === cadence.intervalUnit &&
      preset.intervalCount === cadence.intervalCount
  );
}

export const SubscriptionPlanPricingStep: React.FC<
  SubscriptionPlanPricingStepProps
> = ({
  mode,
  onModeChange,
  visitDurationHHmm,
  onVisitDurationChange,
  cadences,
  onCadencesChange,
  schedules: _schedules,
  onSchedulesChange: _onSchedulesChange,
  drafts,
  onDraftsChange,
  defaultDurationHHmm,
  salesTaxEnabled = false,
  salesTaxRateBps = 0,
  onBack,
  onContinue,
}) => {
  const [selectedPreset, setSelectedPreset] =
    useState<OwnerCadencePresetId | null>('monthly');
  const [priceDollars, setPriceDollars] = useState('');
  const [cadenceError, setCadenceError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorDraft | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);
  const [activeSchedule, setActiveSchedule] =
    useState<OwnerCadencePresetId>('monthly');

  const usedPresetIds = useMemo(() => {
    const ids = new Set<OwnerCadencePresetId>();
    for (const cadence of cadences) {
      const match = presetForCadence(cadence);
      if (match) ids.add(match.id);
    }
    return ids;
  }, [cadences]);

  const availablePresets = OWNER_CADENCE_PRESETS.filter(
    preset => !usedPresetIds.has(preset.id)
  );
  const scheduleId =
    selectedPreset &&
    availablePresets.some(preset => preset.id === selectedPreset)
      ? selectedPreset
      : (availablePresets[0]?.id ?? null);

  const activePreset =
    OWNER_CADENCE_PRESETS.find(preset => preset.id === activeSchedule) ??
    OWNER_CADENCE_PRESETS[2];
  const visibleDrafts = drafts.filter(draft =>
    positiveDollars(draft.pricesDollars[activeSchedule])
  );

  const optionsReady = drafts.some(draft =>
    OWNER_CADENCE_PRESETS.some(
      preset =>
        draft.name.trim().length > 0 &&
        isValidServiceDurationHHmm(draft.visitDurationHHmm) &&
        positiveDollars(draft.pricesDollars[preset.id])
    )
  );

  const singleReady =
    isValidServiceDurationHHmm(visitDurationHHmm) && cadences.length > 0;

  const canContinue = mode === 'single' ? singleReady : optionsReady;
  const editorReady =
    editor != null &&
    editor.name.trim().length > 0 &&
    isValidServiceDurationHHmm(editor.visitDurationHHmm) &&
    positiveDollars(editor.priceDollars);

  const handleAddCadence = () => {
    setCadenceError(null);
    if (!scheduleId) {
      setCadenceError('Pick how often first.');
      return;
    }
    const dollars = Number.parseInt(priceDollars, 10);
    if (!Number.isFinite(dollars) || dollars <= 0) {
      setCadenceError('Enter a price.');
      return;
    }
    if (usedPresetIds.has(scheduleId)) {
      setCadenceError('That schedule is already added.');
      return;
    }
    const preset = OWNER_CADENCE_PRESETS.find(item => item.id === scheduleId);
    if (!preset) return;

    onCadencesChange([
      ...cadences,
      {
        id: `opt-${preset.id}-${Date.now()}`,
        intervalUnit: preset.intervalUnit,
        intervalCount: preset.intervalCount,
        priceCents: dollars * 100,
      },
    ]);
    setPriceDollars('');
  };

  const openNew = () => {
    setEditor({
      id: null,
      scheduleId: activeSchedule,
      name: '',
      visitDurationHHmm: defaultDurationHHmm,
      priceDollars: '',
    });
  };

  const saveEditor = () => {
    if (!editor || !editorReady) return;
    const priceDollars = editor.priceDollars;
    if (editor.id) {
      onDraftsChange(
        drafts.map(draft =>
          draft.id === editor.id
            ? {
                ...draft,
                name: editor.name.trim(),
                visitDurationHHmm: editor.visitDurationHHmm,
                pricesDollars: {
                  ...draft.pricesDollars,
                  [editor.scheduleId]: priceDollars,
                },
              }
            : draft
        )
      );
    } else {
      onDraftsChange([
        ...drafts,
        {
          id: crypto.randomUUID(),
          name: editor.name.trim(),
          visitDurationHHmm: editor.visitDurationHHmm,
          pricesDollars: { [editor.scheduleId]: priceDollars },
        },
      ]);
    }
    setEditor(null);
  };

  return (
    <div className="space-y-5">
      <div
        className="grid grid-cols-2 gap-1 rounded-[14px] bg-white/[0.06] p-1"
        role="group"
        aria-label="How this plan is priced"
      >
        {(
          [
            ['single', 'One price'],
            ['options', 'Multiple prices'],
          ] as const
        ).map(([value, label]) => {
          const active = mode === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => onModeChange(value)}
              className={`cursor-pointer rounded-[10px] px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-white text-black'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {mode === 'single' ? (
        <>
          <div>
            <p className="mb-2 text-sm font-medium text-gray-200">Duration</p>
            <TimeSelect
              variant="duration"
              value={visitDurationHHmm}
              onChange={onVisitDurationChange}
              durationPlaceholder="Select duration"
              aria-label="Duration"
            />
          </div>

          <DropdownSelect
            label="How often"
            value={scheduleId ?? ''}
            disabled={availablePresets.length === 0}
            placeholder="All schedules added"
            onChange={value => setSelectedPreset(value as OwnerCadencePresetId)}
            options={availablePresets.map(preset => ({
              value: preset.id,
              label: preset.label,
            }))}
          />

          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <PriceInput
                label="Price"
                placeholder="0"
                value={priceDollars}
                onChange={setPriceDollars}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="shrink-0"
              icon={<PlusIcon className="h-4 w-4" aria-hidden />}
              onClick={handleAddCadence}
            >
              Add
            </Button>
          </div>

          {cadenceError ? (
            <p className="text-sm text-red-300" role="alert">
              {cadenceError}
            </p>
          ) : null}

          <div>
            <p className="mb-3 text-sm font-medium text-gray-200">Prices</p>
            {cadences.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-gray-500">
                Add at least one schedule.
              </p>
            ) : (
              <ul className="space-y-3">
                {cadences.map(cadence => {
                  const taxCents = quotePublicBookingSalesTax({
                    priceAfterDiscountCents: cadence.priceCents,
                    taxEnabled: salesTaxEnabled,
                    taxRateBps: salesTaxRateBps,
                  }).taxCents;
                  return (
                    <li
                      key={cadence.id}
                      className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <p className="min-w-0 text-base font-medium tracking-tight text-white">
                          {formatCadenceOptionLabel(cadence)}
                        </p>
                        <p className="shrink-0 text-sm font-medium tabular-nums text-white">
                          {formatSubscriptionPriceCents(cadence.priceCents)}
                          <span className="ml-1 font-normal text-white/50">
                            {formatCadencePriceSuffix(cadence)}
                          </span>
                        </p>
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {taxCents > 0 ? (
                            <MembershipTaxCaption
                              priceCents={cadence.priceCents}
                              taxCents={taxCents}
                              taxRateBps={salesTaxRateBps}
                              align="start"
                            />
                          ) : null}
                        </div>
                        <IconButton
                          variant="ghost"
                          size="md"
                          className="-mb-2 -mr-2 shrink-0"
                          aria-label={`Remove ${formatCadenceOptionLabel(cadence)}`}
                          icon={<TrashIcon className="h-5 w-5" aria-hidden />}
                          onClick={() =>
                            onCadencesChange(
                              cadences.filter(item => item.id !== cadence.id)
                            )
                          }
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      ) : (
        <>
          <DropdownSelect
            label="How often"
            value={activeSchedule}
            onChange={value => setActiveSchedule(value as OwnerCadencePresetId)}
            options={OWNER_CADENCE_PRESETS.map(preset => ({
              value: preset.id,
              label: preset.label,
            }))}
          />

          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-gray-200">Price options</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-mr-2"
                icon={<PlusIcon className="h-4 w-4" aria-hidden />}
                onClick={openNew}
              >
                Add a price
              </Button>
            </div>
            {visibleDrafts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-sm text-gray-500">
                No {activePreset.label.toLowerCase()} prices yet.
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-3">
                {visibleDrafts.map(draft => {
                  const dollars = draft.pricesDollars[activeSchedule] ?? '';
                  const duration = isValidServiceDurationHHmm(
                    draft.visitDurationHHmm
                  )
                    ? formatServiceDurationSelectLabel(draft.visitDurationHHmm)
                    : '';
                  const detail = [duration, activePreset.label]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <li
                      key={draft.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3"
                    >
                      <button
                        type="button"
                        className="col-start-1 row-start-1 row-span-2 min-w-0 cursor-pointer text-left"
                        onClick={() =>
                          setEditor({
                            id: draft.id,
                            scheduleId: activeSchedule,
                            name: draft.name,
                            visitDurationHHmm: draft.visitDurationHHmm,
                            priceDollars: dollars,
                          })
                        }
                      >
                        <span className="block truncate text-sm font-medium text-white">
                          {draft.name}
                        </span>
                        <span className="mt-1 block truncate text-sm text-white/50">
                          {detail}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="col-start-2 row-start-1 cursor-pointer justify-self-end rounded-md p-0.5 text-white/40 transition-colors hover:text-white"
                        aria-label={`Remove ${draft.name}`}
                        onClick={() => setPendingRemoveId(draft.id)}
                      >
                        <XMarkIcon className="h-4 w-4" aria-hidden />
                      </button>
                      <span className="col-start-2 row-start-2 justify-self-end text-sm font-medium tabular-nums text-white">
                        ${dollars}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="secondary"
          className="sm:flex-1"
          onClick={onBack}
        >
          Back
        </Button>
        <Button
          type="button"
          variant="inverse"
          className="sm:flex-1"
          disabled={!canContinue}
          onClick={onContinue}
        >
          Continue
        </Button>
      </div>

      <Modal
        isOpen={editor != null}
        onClose={() => setEditor(null)}
        title={
          editor
            ? `${editor.id ? 'Edit' : 'Add'} ${
                OWNER_CADENCE_PRESETS.find(
                  preset => preset.id === editor.scheduleId
                )?.label.toLowerCase() ?? 'price'
              } price`
            : 'Add a price'
        }
        maxWidth="sm"
        fitKeyboard
        uniformHorizontalPadding16
        panelMaxHeightClass="h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] max-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] sm:h-auto sm:max-h-[90vh]"
        contentClassName="flex flex-col max-sm:min-h-0 max-sm:flex-1"
      >
        {editor ? (
          <div className="flex flex-1 flex-col gap-4 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:flex-none sm:pb-0">
            <Input
              label="Name"
              placeholder="e.g. Truck"
              value={editor.name}
              onChange={name => setEditor({ ...editor, name })}
              required
            />
            <div>
              <p className="mb-2 text-sm font-medium text-white">Duration</p>
              <TimeSelect
                variant="duration"
                value={editor.visitDurationHHmm}
                onChange={visitDurationHHmm =>
                  setEditor({ ...editor, visitDurationHHmm })
                }
                durationPlaceholder="Select duration"
                aria-label="Duration"
              />
            </div>
            <PriceInput
              label="Price"
              placeholder="0"
              value={editor.priceDollars}
              onChange={priceDollars => setEditor({ ...editor, priceDollars })}
            />
            <div className="mt-auto flex flex-col gap-2 sm:mt-0 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                className="sm:flex-1"
                onClick={() => setEditor(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="inverse"
                className="sm:flex-1"
                disabled={!editorReady}
                onClick={saveEditor}
              >
                {editor.id ? 'Save' : 'Add'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={pendingRemoveId != null}
        onClose={() => setPendingRemoveId(null)}
        title="Remove price"
        maxWidth="sm"
        uniformHorizontalPadding16
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-300">
            Remove{' '}
            <span className="font-medium text-white">
              {drafts.find(draft => draft.id === pendingRemoveId)?.name ||
                'this price'}
            </span>
            ?
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              className="sm:flex-1"
              onClick={() => setPendingRemoveId(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              className="sm:flex-1"
              onClick={() => {
                onDraftsChange(
                  drafts.filter(draft => draft.id !== pendingRemoveId)
                );
                setPendingRemoveId(null);
              }}
            >
              Remove
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
