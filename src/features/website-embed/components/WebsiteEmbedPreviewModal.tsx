'use client';

import { IconButton } from '@/components/shared';
import { XMarkIcon } from '@heroicons/react/24/outline';
import React, { useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';

const PREVIEW_SCROLL_STYLE_ID = 'servicelink-preview-scroll';

/** Hide scrollbars inside the preview frame. Wheel, trackpad, and touch still scroll. */
function hidePreviewScrollbars(frame: HTMLIFrameElement) {
  const doc = frame.contentDocument;
  if (!doc?.head || doc.getElementById(PREVIEW_SCROLL_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = PREVIEW_SCROLL_STYLE_ID;
  style.textContent = `
    html, body, * {
      scrollbar-width: none;
      -ms-overflow-style: none;
    }
    html::-webkit-scrollbar,
    body::-webkit-scrollbar,
    *::-webkit-scrollbar {
      display: none;
      width: 0;
      height: 0;
    }
  `;
  doc.head.appendChild(style);
}

interface WebsiteEmbedPreviewModalProps {
  isOpen: boolean;
  businessName: string;
  frameSrc: string;
  onClose: () => void;
}

export const WebsiteEmbedPreviewModal: React.FC<
  WebsiteEmbedPreviewModalProps
> = ({ isOpen, businessName, frameSrc, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const scrollY = window.scrollY;
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      document.body.style.overflow = '';
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const onFrameLoad = useCallback(
    (event: React.SyntheticEvent<HTMLIFrameElement>) => {
      hidePreviewScrollbars(event.currentTarget);
    },
    []
  );

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-stretch justify-center bg-black/60 sm:items-center sm:p-6"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={businessName}
        className="flex h-full w-full min-w-0 flex-col bg-[#0f0f0f] sm:h-[min(90vh,880px)] sm:max-w-[760px] sm:overflow-hidden sm:rounded-[22px] sm:border sm:border-white/[0.08]"
      >
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.08] px-4">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
            {businessName}
          </p>
          <IconButton
            icon={<XMarkIcon />}
            aria-label="Close"
            variant="ghost"
            onClick={onClose}
          />
        </div>
        <iframe
          title={`Book with ${businessName}`}
          src={frameSrc}
          onLoad={onFrameLoad}
          className="min-h-0 w-full flex-1 border-0 bg-[#0f0f0f]"
        />
      </div>
    </div>,
    document.body
  );
};
