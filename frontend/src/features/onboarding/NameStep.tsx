import { useId, useState } from "react";

import { OnboardingLayout } from "./OnboardingLayout";

import { Input } from "@/ui";
import { useLeaveGuard } from "@/app/Navigation";

interface NameStepProps {
  onNext: (name: string) => void;
  onBack: () => void;
  step: number;
  total: number;
  initialName?: string;
}

/** "Как вас зовут?" — Figma `28:4`. */
export function NameStep({
  onNext,
  onBack,
  step,
  total,
  initialName = "",
}: NameStepProps) {
  const [name, setName] = useState(initialName.slice(0, 50));
  const id = useId();
  const canContinue = name.trim().length > 0 && name.trim().length <= 50;

  useLeaveGuard(name !== initialName);


  return (
    <OnboardingLayout
      showBack
      canContinue={canContinue}
      step={step}
      title="Как тебя зовут?"
      total={total}
      onBack={onBack}
      onNext={() => canContinue && onNext(name.trim())}
    >
      <Input
        aria-label="Имя"
        autoComplete="name"
        id={id}
        maxLength={50}
        placeholder="Имя"
        sizeVariant="large"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
    </OnboardingLayout>
  );
}
