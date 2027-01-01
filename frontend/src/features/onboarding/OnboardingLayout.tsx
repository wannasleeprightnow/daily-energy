import type { ReactNode } from "react";

import { AppShell, Button, OnboardingProgressBar } from "@/ui";
import { colors } from "@/design/tokens";
import { useTelegramBack } from "@/app/Navigation";

interface OnboardingLayoutProps {
  /** Current step index (0-based). */
  step: number;
  total: number;
  title: string;
  onBack?: () => void;
  onNext?: () => void;
  canContinue?: boolean;
  children: ReactNode;
  /** Show the back arrow (all steps except the first support going back). */
  showBack?: boolean;
}

/**
 * Shared frame for all onboarding steps.
 * Figma `рега` frames: back arrow 20×20 at top-left, progress bar at top,
 * title fs32, then the control, then an orange "→" pill bottom-right.
 */
export function OnboardingLayout({
  step,
  total,
  title,
  onBack,
  onNext,
  canContinue = true,
  children,
  showBack = false,
}: OnboardingLayoutProps) {
  useTelegramBack(() => onBack?.(), showBack && !!onBack, 10);

  return (
    <AppShell className="flex-col px-5 safe-bottom">
      {/* top row: back arrow + progress bar */}
      <div className="flex items-center gap-3 pt-5">
        {showBack && onBack ? (
          <button
            aria-label="Назад"
            className="flex h-11 w-11 shrink-0 items-center justify-center text-on"
            type="button"
            onClick={onBack}
          >
            <svg fill="none" height="20" viewBox="0 0 20 20" width="20">
              <path
                d="M12.5 4.5 7 10l5.5 5.5"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          </button>
        ) : (
          <div className="w-11" />
        )}
        <div className="min-w-0 flex-1">
          <p className="mb-2 text-caption text-muted">Шаг {step + 1} из {total}</p>
          <OnboardingProgressBar total={total} value={step + 1} />
        </div>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col items-center px-1 pt-10"
        style={{ color: colors.on }}
      >
        <h1 className="mb-6 text-center text-h1">{title}</h1>
        <div className="flex w-full max-w-[340px] flex-col gap-4">
          {children}
        </div>
      </div>

      {/* next/continue pill */}
      {onNext && (
        <div className="flex justify-end pt-6 pb-6">
          <Button
            aria-label="Далее"
            className="min-w-[112px] px-5 text-body font-medium"
            disabled={!canContinue}
            onClick={onNext}
          >
            {step === total - 1 ? "Готово" : "Далее"}
          </Button>
        </div>
      )}
    </AppShell>
  );
}
