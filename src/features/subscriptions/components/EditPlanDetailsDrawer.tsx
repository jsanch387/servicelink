'use client';

import { Button, Input, TextArea, toast } from '@/components/shared';
import { API_ROUTES } from '@/constants/routes';
import { SERVICE_DESCRIPTION_MAX_LENGTH } from '@/features/business-profile/utils/serviceDescriptionDisplay';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import type { OwnerSubscriptionPlan } from '../types/ownerSubscriptionPlan';
import { planUpdateWithDetails } from '../utils/planDetailPrices';
import { planDescriptionForDisplay } from '../utils/planDescription';

interface EditPlanDetailsDrawerProps {
  plan: OwnerSubscriptionPlan;
  isOpen: boolean;
  onClose: () => void;
}

export const EditPlanDetailsDrawer: React.FC<EditPlanDetailsDrawerProps> = ({
  plan,
  isOpen,
  onClose,
}) => {
  const router = useRouter();
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(
    planDescriptionForDisplay(plan.description)
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setVisible(false);
      const timeout = window.setTimeout(() => setMounted(false), 280);
      return () => window.clearTimeout(timeout);
    }
    setName(plan.name);
    setDescription(planDescriptionForDisplay(plan.description));
    setError(null);
    setMounted(true);
    const frame = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, plan]);

  useEffect(() => {
    if (!mounted) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mounted]);

  useEffect(() => {
    if (!isOpen || isSaving) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSaving, onClose]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Plan name is required.');
      return;
    }
    const payload = planUpdateWithDetails(plan, {
      name: trimmed,
      description,
    });
    if (!payload) {
      setError('Add a price before saving this plan.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch(API_ROUTES.MEMBERSHIPS_PLAN(plan.id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.success) {
        setError(json?.error ?? 'Could not save plan. Try again.');
        setIsSaving(false);
        return;
      }
      toast.success('Plan updated.');
      setIsSaving(false);
      onClose();
      router.refresh();
    } catch {
      setError('Could not save plan. Try again.');
      setIsSaving(false);
    }
  };

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        className={`absolute inset-0 cursor-pointer bg-black/60 transition-opacity duration-300 motion-reduce:transition-none ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
        aria-label="Close edit plan"
        onClick={() => {
          if (!isSaving) onClose();
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-white/[0.08] bg-[#141414]/95 shadow-[0_24px_80px_rgba(0,0,0,0.45)] backdrop-blur-md transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none sm:inset-y-3 sm:right-3 sm:rounded-[22px] sm:border ${
          visible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <h2
            id={titleId}
            className="text-base font-semibold tracking-tight text-white"
          >
            Edit plan
          </h2>
          <button
            type="button"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Close"
            disabled={isSaving}
            onClick={onClose}
          >
            <XMarkIcon className="h-5 w-5" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4 sm:px-5">
          <Input
            label="Plan name"
            value={name}
            onChange={setName}
            placeholder="e.g. Maintenance upkeep"
            required
            maxLength={80}
          />
          <TextArea
            label="Description"
            value={description}
            onChange={setDescription}
            placeholder="Tell customers what they get."
            rows={6}
            maxLength={SERVICE_DESCRIPTION_MAX_LENGTH}
            inputClassName="resize-y min-h-[8rem]"
          />
          {error ? (
            <div className="rounded-lg border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
              {error}
            </div>
          ) : null}
        </div>

        <footer className="flex gap-2 px-4 py-4 sm:px-5">
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="inverse"
            className="flex-1"
            onClick={() => void save()}
            disabled={isSaving || name.trim().length === 0}
            loading={isSaving}
          >
            Save
          </Button>
        </footer>
      </div>
    </div>,
    document.body
  );
};
