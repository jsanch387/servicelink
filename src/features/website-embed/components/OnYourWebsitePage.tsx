'use client';

import { Button } from '@/components/shared';
import { ROUTES } from '@/constants/routes';
import {
  ArrowTopRightOnSquareIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ClipboardDocumentIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import { CheckIcon } from '@heroicons/react/24/solid';
import Link from 'next/link';
import React, { useMemo, useState } from 'react';
import {
  WEBSITE_EMBED_MODES,
  buildWebsiteEmbedInstall,
  websiteEmbedPlatformSteps,
  type WebsiteEmbedMode,
} from '../buildEmbedInstall';
import { WebsiteEmbedPreviewModal } from './WebsiteEmbedPreviewModal';
import { WebsiteEmbedStage } from './WebsiteEmbedStage';

export interface OnYourWebsitePageProps {
  businessName: string;
  slug: string | null;
}

export const OnYourWebsitePage: React.FC<OnYourWebsitePageProps> = ({
  businessName,
  slug,
}) => {
  const [mode, setMode] = useState<WebsiteEmbedMode>('inline');
  const [copied, setCopied] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);

  const install = useMemo(
    () => (slug ? buildWebsiteEmbedInstall(slug, mode) : null),
    [slug, mode]
  );

  const copyCode = async () => {
    if (!install) return;
    try {
      await navigator.clipboard.writeText(install.code);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = install.code;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const openLivePage = () => {
    if (!slug) return;
    window.open(
      `/${encodeURIComponent(slug)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const preview = () => {
    if (!slug) return;
    if (mode === 'popup' || mode === 'floating') {
      setPreviewOpen(true);
      return;
    }
    openLivePage();
  };

  return (
    <main className="min-h-screen w-full flex-1 overflow-x-hidden overflow-y-auto bg-[var(--dashboard-bg)] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-3xl">
        <Link
          href={ROUTES.DASHBOARD.SETTINGS_BOOKING}
          className="mb-6 inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-white/60 transition-colors hover:text-white"
        >
          <ChevronLeftIcon className="h-4 w-4" aria-hidden />
          Booking page
        </Link>

        <p className="text-sm text-white/60">
          Let customers book without leaving your site.
        </p>

        {!slug || !install ? (
          <div className="mt-4 rounded-[22px] border border-white/[0.08] bg-white/[0.03] p-4">
            <p className="text-sm text-white/80">
              Create your booking link first. Then you can add it to your
              website.
            </p>
            <Link
              href={ROUTES.DASHBOARD.SETTINGS}
              className="mt-3 inline-flex cursor-pointer text-sm font-medium text-white underline underline-offset-2"
            >
              Go to your link
            </Link>
          </div>
        ) : (
          <>
            <div
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
              role="radiogroup"
              aria-label="How to add booking to your website"
            >
              {WEBSITE_EMBED_MODES.map(option => {
                const selected = option.id === mode;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setMode(option.id);
                      setCopied(false);
                      setPreviewOpen(false);
                    }}
                    className={`cursor-pointer rounded-[10px] border p-4 text-left transition-colors ${
                      selected
                        ? 'border-white bg-white/[0.06]'
                        : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="block text-sm font-semibold text-white">
                      {option.title}
                    </span>
                    <span className="mt-1 block text-sm text-white/60">
                      {option.description}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6">
              <WebsiteEmbedStage
                mode={mode}
                bookingHost={`myservicelink.app/${slug}`}
              />
            </div>

            <div className="mt-8">
              <h2 className="text-sm font-semibold text-white">Code</h2>
              <pre className="mt-3 overflow-x-auto rounded-[10px] border border-white/[0.08] bg-white/[0.03] p-4 font-mono text-[13px] leading-relaxed text-white/80">
                <code>{install.code}</code>
              </pre>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    void copyCode();
                  }}
                  icon={
                    copied ? (
                      <CheckIcon className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <ClipboardDocumentIcon className="h-4 w-4" />
                    )
                  }
                >
                  {copied
                    ? 'Copied'
                    : mode === 'link'
                      ? 'Copy link'
                      : 'Copy code'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={preview}
                  icon={
                    mode === 'popup' || mode === 'floating' ? (
                      <EyeIcon className="h-4 w-4" />
                    ) : (
                      <ArrowTopRightOnSquareIcon className="h-4 w-4" />
                    )
                  }
                >
                  Preview
                </Button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/60">
                {install.note}
              </p>
              <button
                type="button"
                aria-expanded={howToOpen}
                aria-controls="website-embed-how-to"
                onClick={() => setHowToOpen(open => !open)}
                className="mt-6 flex w-full cursor-pointer items-center justify-between rounded-[10px] border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-left"
              >
                <span className="text-sm font-semibold text-white">
                  How to add it
                </span>
                <ChevronDownIcon
                  className={`h-4 w-4 shrink-0 text-white/60 transition-transform duration-200 motion-reduce:transition-none ${
                    howToOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden
                />
              </button>
              {howToOpen ? (
                <ul id="website-embed-how-to" className="mt-3 space-y-3 px-1">
                  {websiteEmbedPlatformSteps(install.bookingUrl).map(step => (
                    <li
                      key={step.name}
                      className="break-words text-sm leading-relaxed text-white/70"
                    >
                      <span className="font-semibold text-white">
                        {step.name}:{' '}
                      </span>
                      {step.detail}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <WebsiteEmbedPreviewModal
              isOpen={previewOpen}
              businessName={businessName || 'Book'}
              frameSrc={`/${encodeURIComponent(slug)}/book/v2?embed=1&mode=${mode}`}
              onClose={() => setPreviewOpen(false)}
            />
          </>
        )}
      </div>
    </main>
  );
};
