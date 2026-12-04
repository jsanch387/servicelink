'use client';

import { Button, Modal } from '@/components/shared';
import {
  ArrowPathRoundedSquareIcon,
  ChatBubbleLeftRightIcon,
  StarIcon,
} from '@heroicons/react/24/outline';
import React, { useEffect, useState } from 'react';
import { AssistantMark } from './AssistantMark';

const STEPS = [
  {
    id: 'hello',
    title: 'Hello, I’m your assistant',
    body: 'I’m here to help you grow your business, one customer at a time. Nothing sends without your say-so.',
  },
  {
    id: 'help',
    title: 'Here’s how I can help',
    body: null,
    bullets: [
      {
        icon: StarIcon,
        label: 'Request reviews from customers who haven’t left one',
      },
      {
        icon: ArrowPathRoundedSquareIcon,
        label: 'Rebook customers who haven’t booked in over 90 days',
      },
      {
        icon: ChatBubbleLeftRightIcon,
        label: 'More ways to follow up, coming soon',
      },
    ],
  },
  {
    id: 'ask',
    title: 'Ask me about your business',
    body: 'I can help you understand your data, revenue, customers, schedule, and your menu whenever you need a quick answer.',
  },
] as const;

type AssistantWelcomeModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export function AssistantWelcomeModal({
  isOpen,
  onClose,
}: AssistantWelcomeModalProps) {
  const [step, setStep] = useState(0);
  const [stepKey, setStepKey] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setStep(0);
      setStepKey(0);
    }
  }, [isOpen]);

  const goTo = (next: number) => {
    setStep(next);
    setStepKey(key => key + 1);
  };

  const isLast = step === STEPS.length - 1;
  const current = STEPS[step];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Welcome to Assistant"
      bare
      presentation="center"
      maxWidth="sm"
      panelClassName="sm:max-w-[400px]"
      panelMaxHeightClass="max-h-[min(560px,90dvh)]"
    >
      <div className="flex max-h-[min(560px,90dvh)] flex-col overflow-y-auto overscroll-contain px-5 pb-5 pt-5 sm:px-6 sm:pb-6 sm:pt-6">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer text-sm text-zinc-500 transition-colors hover:text-white"
          >
            Skip
          </button>
        </div>

        <div
          key={stepKey}
          className="assistant-welcome-step flex flex-1 flex-col items-center pt-2 text-center sm:pt-3"
        >
          <div
            className={`mb-5 sm:mb-6 ${
              step === 0 ? 'assistant-welcome-mark' : 'assistant-rise'
            }`}
          >
            <AssistantMark size="xl" />
          </div>

          <h2 className="max-w-[18rem] text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {current.title}
          </h2>

          {'body' in current && current.body ? (
            <p className="mt-3 max-w-[20rem] text-sm leading-relaxed text-white/60 sm:text-[15px]">
              {current.body}
            </p>
          ) : null}

          {'bullets' in current && current.bullets ? (
            <ul className="mt-5 w-full max-w-[22rem] space-y-3 text-left">
              {current.bullets.map((bullet, index) => {
                const Icon = bullet.icon;
                return (
                  <li
                    key={bullet.label}
                    className={`assistant-rise flex items-center gap-3 rounded-[14px] border border-white/[0.08] bg-white/[0.03] px-3.5 py-3 ${
                      index === 0
                        ? 'assistant-delay-1'
                        : index === 1
                          ? 'assistant-delay-2'
                          : 'assistant-delay-3'
                    }`}
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="text-sm leading-snug text-zinc-200">
                      {bullet.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <div className="mt-7 flex flex-col gap-4 sm:mt-8">
          <div
            className="flex items-center justify-center gap-1.5"
            role="tablist"
            aria-label="Welcome steps"
          >
            {STEPS.map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={index === step}
                aria-label={`Step ${index + 1} of ${STEPS.length}`}
                onClick={() => goTo(index)}
                className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                  index === step
                    ? 'w-5 bg-white'
                    : 'w-1.5 bg-white/25 hover:bg-white/45'
                }`}
              />
            ))}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            {step > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => goTo(step - 1)}
                className="sm:min-w-[5.5rem]"
              >
                Back
              </Button>
            ) : (
              <span className="hidden sm:block sm:min-w-[5.5rem]" />
            )}

            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                if (isLast) onClose();
                else goTo(step + 1);
              }}
              className="w-full sm:ml-auto sm:w-auto sm:min-w-[8.5rem]"
            >
              {isLast ? 'Get started' : 'Next'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
