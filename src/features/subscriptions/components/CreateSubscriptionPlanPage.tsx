'use client';

import {
  Button,
  GlassCard,
  IconButton,
  Input,
  TextArea,
  toast,
} from '@/components/shared';
import { API_ROUTES, ROUTES } from '@/constants/routes';
import {
  insertServiceDescriptionBullet,
  SERVICE_DESCRIPTION_MAX_LENGTH,
} from '@/features/business-profile/utils/serviceDescriptionDisplay';
import {
  minutesToServiceDurationHHmm,
  serviceDurationHHmmToMinutes,
} from '@/features/availability/utils/timeOptions';
import { ChevronLeftIcon, ListBulletIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useRef, useState } from 'react';
import { MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT } from '../constants/membershipVisitDuration';
import type { SubscriptionCadenceOption } from '../types/customerSubscriptionPlan';
import {
  OWNER_CADENCE_PRESETS,
  type CreatePlanWizardStep,
  type OwnerCadencePresetId,
  type OwnerSubscriptionPlan,
} from '../types/ownerSubscriptionPlan';
import { planDescriptionForDisplay } from '../utils/planDescription';
import {
  SubscriptionPlanPricingStep,
  type PlanPricingMode,
  type SubscriptionPriceOptionDraft,
} from './SubscriptionPlanPricingStep';
import { SubscriptionPlanReadySuccess } from './SubscriptionPlanReadySuccess';

const WIZARD_STEPS = ['name', 'pricing', 'description'] as const;

const CREATE_STEP_META: Record<
  CreatePlanWizardStep,
  { title: string; lead: string }
> = {
  name: {
    title: 'Name your plan',
    lead: 'This is what customers see on your booking link.',
  },
  pricing: {
    title: 'Pricing',
    lead: 'One price for everyone, or a price for each option.',
  },
  description: {
    title: 'Description',
    lead: 'Add a short description. Customers will see this on your booking link.',
  },
};

const EDIT_STEP_META: Record<
  CreatePlanWizardStep,
  { title: string; lead: string }
> = {
  name: {
    title: 'Edit plan name',
    lead: 'Update the name customers see.',
  },
  pricing: {
    title: 'Edit pricing',
    lead: 'One price for everyone, or a price for each option.',
  },
  description: {
    title: 'Edit description',
    lead: 'Update what customers read before they subscribe.',
  },
};

function hydrateOptions(
  plan: OwnerSubscriptionPlan
): SubscriptionCadenceOption[] {
  return plan.cadenceOptions.map(option => ({
    id: option.id,
    intervalUnit: option.intervalUnit,
    intervalCount: option.intervalCount,
    priceCents: option.priceCents,
    isDefault: option.isDefault,
  }));
}

function draftsFromPlan(
  plan: OwnerSubscriptionPlan
): SubscriptionPriceOptionDraft[] {
  return (plan.priceOptions ?? []).map(option => {
    const pricesDollars: SubscriptionPriceOptionDraft['pricesDollars'] = {};
    for (const price of option.prices) {
      const preset = OWNER_CADENCE_PRESETS.find(
        item =>
          item.intervalUnit === price.intervalUnit &&
          item.intervalCount === price.intervalCount
      );
      if (!preset) continue;
      pricesDollars[preset.id] = String(Math.round(price.priceCents / 100));
    }
    return {
      id: option.id,
      name: option.name,
      visitDurationHHmm: minutesToServiceDurationHHmm(
        option.visitDurationMinutes
      ),
      pricesDollars,
    };
  });
}

function priceOptionsFromDrafts(drafts: SubscriptionPriceOptionDraft[]):
  | {
      ok: true;
      priceOptions: Array<{
        id: string;
        name: string;
        visitDurationMinutes: number;
        prices: Array<{
          intervalUnit: SubscriptionCadenceOption['intervalUnit'];
          intervalCount: number;
          priceCents: number;
        }>;
      }>;
    }
  | { ok: false; error: string } {
  const merged = new Map<
    string,
    {
      id: string;
      name: string;
      visitDurationMinutes: number;
      prices: Array<{
        intervalUnit: SubscriptionCadenceOption['intervalUnit'];
        intervalCount: number;
        priceCents: number;
      }>;
    }
  >();

  for (const draft of drafts) {
    const name = draft.name.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const visitDurationMinutes = serviceDurationHHmmToMinutes(
      draft.visitDurationHHmm
    );
    let entry = merged.get(key);
    if (!entry) {
      entry = { id: draft.id, name, visitDurationMinutes, prices: [] };
      merged.set(key, entry);
    } else if (entry.visitDurationMinutes !== visitDurationMinutes) {
      return {
        ok: false,
        error: `${name} has two different visit lengths.`,
      };
    }

    for (const preset of OWNER_CADENCE_PRESETS) {
      const raw = draft.pricesDollars[preset.id];
      if (!raw) continue;
      const dollars = Number.parseInt(raw, 10);
      if (!Number.isFinite(dollars) || dollars <= 0) continue;
      const duplicate = entry.prices.some(
        price =>
          price.intervalUnit === preset.intervalUnit &&
          price.intervalCount === preset.intervalCount
      );
      if (duplicate) {
        return {
          ok: false,
          error: `${name} already has a ${preset.label.toLowerCase()} price.`,
        };
      }
      entry.prices.push({
        intervalUnit: preset.intervalUnit,
        intervalCount: preset.intervalCount,
        priceCents: dollars * 100,
      });
    }
  }

  const priceOptions = [...merged.values()].filter(
    option => option.prices.length > 0
  );
  if (priceOptions.length === 0) {
    return { ok: false, error: 'Add at least one price.' };
  }
  return { ok: true, priceOptions };
}

interface CreateSubscriptionPlanPageProps {
  mode?: 'create' | 'edit';
  initialPlan?: OwnerSubscriptionPlan;
  /** Edit only. Opens pricing or description instead of the name step. */
  initialStep?: CreatePlanWizardStep;
  /** Live shop rate so the preview updates as the price is typed. Save recomputes. */
  salesTaxEnabled?: boolean;
  salesTaxRateBps?: number;
}

export const CreateSubscriptionPlanPage: React.FC<
  CreateSubscriptionPlanPageProps
> = ({
  mode = 'create',
  initialPlan,
  initialStep,
  salesTaxEnabled = false,
  salesTaxRateBps = 0,
}) => {
  const router = useRouter();
  const isEdit = mode === 'edit' && Boolean(initialPlan);
  const backHref = isEdit
    ? ROUTES.DASHBOARD.SUBSCRIPTIONS_DETAIL(initialPlan!.id)
    : ROUTES.DASHBOARD.SUBSCRIPTIONS;
  const stepMeta = isEdit ? EDIT_STEP_META : CREATE_STEP_META;
  const defaultDurationHHmm = minutesToServiceDurationHHmm(
    initialPlan?.visitDurationMinutes ??
      MEMBERSHIP_VISIT_DURATION_MINUTES_DEFAULT
  );

  const descriptionTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [step, setStep] = useState<CreatePlanWizardStep>(
    isEdit && initialStep ? initialStep : 'name'
  );
  const [name, setName] = useState(initialPlan?.name ?? '');
  const [visitDurationHHmm, setVisitDurationHHmm] =
    useState(defaultDurationHHmm);
  const [description, setDescription] = useState(
    initialPlan ? planDescriptionForDisplay(initialPlan.description) : ''
  );
  const [pricingMode, setPricingMode] = useState<PlanPricingMode>(
    initialPlan && (initialPlan.priceOptions?.length ?? 0) > 0
      ? 'options'
      : 'single'
  );
  const [cadences, setCadences] = useState<SubscriptionCadenceOption[]>(() =>
    initialPlan ? hydrateOptions(initialPlan) : []
  );
  const [schedules, setSchedules] = useState<OwnerCadencePresetId[]>([]);
  const [priceOptionDrafts, setPriceOptionDrafts] = useState<
    SubscriptionPriceOptionDraft[]
  >(() => (initialPlan ? draftsFromPlan(initialPlan) : []));
  const [createdPlan, setCreatedPlan] = useState<OwnerSubscriptionPlan | null>(
    null
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleInsertDescriptionBullet = useCallback(() => {
    const el = descriptionTextareaRef.current;
    const start = el?.selectionStart ?? description.length;
    const end = el?.selectionEnd ?? description.length;
    const { value: next, caret } = insertServiceDescriptionBullet(
      description,
      start,
      end
    );
    setDescription(next);
    setTimeout(() => {
      const node = descriptionTextareaRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(caret, caret);
    }, 0);
  }, [description]);

  const canContinueName = name.trim().length > 0;
  const stepIndex = WIZARD_STEPS.indexOf(step);

  const handleSave = async () => {
    const namedPrices =
      pricingMode === 'options'
        ? priceOptionsFromDrafts(priceOptionDrafts)
        : null;
    if (namedPrices && !namedPrices.ok) {
      toast.error(namedPrices.error);
      return;
    }

    setIsSaving(true);
    try {
      const visitDurationMinutes =
        namedPrices?.ok === true
          ? namedPrices.priceOptions[0]!.visitDurationMinutes
          : serviceDurationHHmmToMinutes(visitDurationHHmm);

      const payload = {
        name: name.trim(),
        description: description.trim(),
        visitDurationMinutes,
        cadenceOptions:
          namedPrices?.ok === true
            ? []
            : cadences.map(option => ({
                intervalUnit: option.intervalUnit,
                intervalCount: option.intervalCount,
                priceCents: option.priceCents,
              })),
        priceOptions: namedPrices?.ok === true ? namedPrices.priceOptions : [],
      };

      const res = await fetch(
        isEdit
          ? API_ROUTES.MEMBERSHIPS_PLAN(initialPlan!.id)
          : API_ROUTES.MEMBERSHIPS_PLANS,
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        plan?: OwnerSubscriptionPlan;
        error?: string;
      } | null;

      if (!res.ok || !json?.success || !json.plan) {
        toast.error(
          json?.error ??
            (isEdit
              ? 'Could not save plan. Try again.'
              : 'Could not create plan. Try again.')
        );
        return;
      }

      if (isEdit) {
        toast.success('Plan updated.');
        router.push(ROUTES.DASHBOARD.SUBSCRIPTIONS_DETAIL(json.plan.id));
        router.refresh();
        return;
      }

      setCreatedPlan(json.plan);
    } catch {
      toast.error(
        isEdit
          ? 'Could not save plan. Try again.'
          : 'Could not create plan. Try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (createdPlan) {
    return (
      <SubscriptionPlanReadySuccess
        plan={createdPlan}
        onContinue={() => {
          router.push(ROUTES.DASHBOARD.SUBSCRIPTIONS);
          router.refresh();
        }}
      />
    );
  }

  const meta = stepMeta[step];

  return (
    <main className="flex-1 overflow-x-hidden overflow-y-auto bg-[var(--dashboard-bg)] min-h-screen w-full px-4 pt-8 pb-28 sm:px-6 sm:pt-10 sm:pb-10 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-6xl">
        <Link
          href={backHref}
          className="mb-6 inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-gray-400 transition-colors hover:text-white"
        >
          <ChevronLeftIcon className="h-4 w-4" aria-hidden />
          {isEdit ? 'Plan' : 'Subscriptions'}
        </Link>

        <div className="mx-auto w-full max-w-xl pt-6 sm:pt-10">
          <div className="mb-6 flex gap-1.5" aria-hidden>
            {WIZARD_STEPS.map((item, index) => (
              <span
                key={item}
                className={`h-1.5 flex-1 rounded-full ${
                  index <= stepIndex ? 'bg-white/80' : 'bg-white/10'
                }`}
              />
            ))}
          </div>

          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
            {meta.title}
          </h1>
          <p className="mt-1 text-sm leading-snug text-gray-500">{meta.lead}</p>

          {step === 'name' || step === 'pricing' ? (
            <GlassCard
              padding="lg"
              rounded="rounded-2xl"
              className="mt-6 !h-auto w-full"
            >
              {step === 'name' ? (
                <div className="space-y-5">
                  <Input
                    label="Plan name"
                    placeholder="e.g. Maintenance upkeep"
                    value={name}
                    onChange={setName}
                    required
                  />
                  <Button
                    type="button"
                    variant="inverse"
                    fullWidth
                    disabled={!canContinueName}
                    onClick={() => setStep('pricing')}
                  >
                    Continue
                  </Button>
                </div>
              ) : (
                <SubscriptionPlanPricingStep
                  mode={pricingMode}
                  onModeChange={setPricingMode}
                  visitDurationHHmm={visitDurationHHmm}
                  onVisitDurationChange={setVisitDurationHHmm}
                  cadences={cadences}
                  onCadencesChange={setCadences}
                  schedules={schedules}
                  onSchedulesChange={setSchedules}
                  drafts={priceOptionDrafts}
                  onDraftsChange={setPriceOptionDrafts}
                  defaultDurationHHmm={defaultDurationHHmm}
                  salesTaxEnabled={salesTaxEnabled}
                  salesTaxRateBps={salesTaxRateBps}
                  onBack={() => setStep('name')}
                  onContinue={() => setStep('description')}
                />
              )}
            </GlassCard>
          ) : null}

          {step === 'description' ? (
            <div className="mt-6 space-y-5">
              <TextArea
                ref={descriptionTextareaRef}
                aria-label="Description"
                placeholder="Tell customers what they get."
                footerStart={
                  <IconButton
                    variant="ghost"
                    size="sm"
                    className="rounded-lg text-emerald-400/90 hover:text-emerald-300 hover:bg-emerald-500/10 -mr-1"
                    title="Insert bullet"
                    aria-label="Insert bullet"
                    icon={<ListBulletIcon className="h-5 w-5" />}
                    onClick={handleInsertDescriptionBullet}
                  />
                }
                value={description}
                onChange={setDescription}
                rows={5}
                maxLength={SERVICE_DESCRIPTION_MAX_LENGTH}
                inputClassName="resize-y min-h-[7.5rem]"
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="secondary"
                  className="sm:flex-1"
                  onClick={() => setStep('pricing')}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  variant="inverse"
                  className="sm:flex-1"
                  onClick={handleSave}
                  disabled={isSaving}
                  loading={isSaving}
                >
                  {isEdit ? 'Save changes' : 'Create plan'}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
};
