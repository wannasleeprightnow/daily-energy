import type { Goal } from "@/api/types";

import { OnboardingLayout } from "./OnboardingLayout";

import { OptionButton } from "@/ui";

interface GoalStepProps {
  selected: Goal | null;
  onChange: (v: Goal) => void;
  onNext: () => void;
  onBack: () => void;
  step: number;
  total: number;
}

interface GoalOption {
  value: Goal;
  label: string;
  hint?: string;
}

const GOALS: GoalOption[] = [
  { value: "LoseWeight", label: "Похудеть" },
  { value: "Maintain", label: "Поддерживать вес" },
  { value: "GainMuscleMass", label: "Набрать вес" },
];

/** "Какая у вас цель?" — Figma `68:24`. */
export function GoalStep({
  selected,
  onChange,
  onNext,
  onBack,
  step,
  total,
}: GoalStepProps) {
  return (
    <OnboardingLayout
      showBack
      canContinue={!!selected}
      step={step}
      title="Какая у тебя цель?"
      total={total}
      onBack={onBack}
      onNext={onNext}
    >
      {GOALS.map((g) => (
        <OptionButton
          key={g.value}
          className="justify-between"
          selected={selected === g.value}
          onClick={() => onChange(g.value)}
        >
          <span>{g.label}</span>
        </OptionButton>
      ))}
    </OnboardingLayout>
  );
}
