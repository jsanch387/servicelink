'use client';

import { Button, Modal } from '@/components/shared';
import { SLUG_MAX_LENGTH, sanitizeSlugInput } from '@/constants/slug';
import React, { useEffect, useState } from 'react';

export interface UpdateBusinessLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  appDomain: string;
  currentSlug: string;
  businessProfileId: string;
  onSaved?: (data: { slug: string; fullLink: string }) => void;
}

export const UpdateBusinessLinkModal: React.FC<
  UpdateBusinessLinkModalProps
> = ({
  isOpen,
  onClose,
  appDomain,
  currentSlug,
  businessProfileId,
  onSaved,
}) => {
  const [draft, setDraft] = useState(currentSlug);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(currentSlug);
      setSaveError(null);
    }
  }, [isOpen, currentSlug]);

  const normalizedDraft = sanitizeSlugInput(draft);
  const normalizedCurrent = sanitizeSlugInput(currentSlug);
  const canSave =
    normalizedDraft.length > 0 && normalizedDraft !== normalizedCurrent;

  const handleClose = () => {
    if (saving) return;
    onClose();
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaveError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/business-profile/slug', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessProfileId,
          slugInput: normalizedDraft,
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        setSaveError(result.error ?? 'Could not update your link.');
        return;
      }
      onSaved?.({
        slug: result.data.slug,
        fullLink: result.data.fullLink,
      });
      onClose();
    } catch {
      setSaveError('Something went wrong. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Edit your link"
      maxWidth="md"
      preventClose={saving}
      fitKeyboard
      panelMaxHeightClass="h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] max-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] sm:h-auto sm:max-h-[90vh]"
      contentClassName="flex flex-col max-sm:min-h-0 max-sm:flex-1"
    >
      <div className="space-y-4 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:pb-0">
        <p className="text-sm leading-relaxed text-white/60">
          Your old link will stop working. Choose a new ending, then save.
        </p>

        {saveError ? (
          <p className="text-sm text-red-400" role="alert">
            {saveError}
          </p>
        ) : null}

        <div className="flex min-w-0 flex-col overflow-hidden rounded-[10px] border border-white/10 bg-white/[0.04] focus-within:border-white/30 focus-within:ring-1 focus-within:ring-white/20 sm:flex-row">
          <span className="shrink-0 border-b border-white/10 px-3 py-2.5 text-sm text-white/45 sm:border-b-0 sm:border-r sm:py-3">
            {appDomain}/
          </span>
          <input
            type="text"
            value={draft}
            onChange={e => setDraft(sanitizeSlugInput(e.target.value))}
            placeholder="my-business"
            maxLength={SLUG_MAX_LENGTH}
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base text-white outline-none placeholder:text-white/35 sm:py-3"
            aria-label="New link slug"
            autoComplete="off"
            autoFocus
            disabled={saving}
          />
        </div>

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={handleClose}
            disabled={saving}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSave}
            disabled={!canSave || saving}
            loading={saving}
            className="w-full sm:w-auto"
          >
            Save
          </Button>
        </div>
      </div>
    </Modal>
  );
};
