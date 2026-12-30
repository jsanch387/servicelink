'use client';

import { Button } from '@/components/shared';
import { API_ROUTES } from '@/constants/routes';
import { useState } from 'react';

const PRIMARY_BUTTON =
  '!bg-[#141210] !text-white hover:!bg-black focus-visible:ring-[#141210]/30 focus-visible:ring-offset-[#f2f0eb]';

export function AppointmentHubPayDepositButton({
  hubCode,
  previewOnly,
}: {
  hubCode: string;
  previewOnly: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    if (busy) return;
    if (previewOnly) {
      setError('Preview only. Checkout is off on this page.');
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const response = await fetch(API_ROUTES.PUBLIC_APPOINTMENT_HUB_CHECKOUT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: hubCode }),
      });
      const json = (await response.json().catch(() => null)) as {
        success?: boolean;
        url?: string;
        alreadyPaid?: boolean;
        error?: string;
      } | null;

      if (json?.alreadyPaid) {
        window.location.reload();
        return;
      }

      if (!response.ok || !json?.url) {
        setError(json?.error || 'Could not start checkout.');
        setBusy(false);
        return;
      }

      window.location.assign(json.url);
    } catch {
      setError('Could not start checkout.');
      setBusy(false);
    }
  };

  return (
    <div>
      <Button
        type="button"
        variant="solid"
        size="lg"
        fullWidth
        loading={busy}
        disabled={busy}
        className={PRIMARY_BUTTON}
        onClick={() => void pay()}
      >
        Pay deposit
      </Button>
      {error ? (
        <p className="mt-3 text-center text-sm text-[#8a3b32]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
