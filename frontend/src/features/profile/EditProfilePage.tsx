import type { Goal, MacroGoals, MacroKey, PhysicalActivity, UserResponse } from "@/api/types";

import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button, GhostButton, Input, OptionButton, Spinner, WheelColumn } from "@/ui";
import { ArrowLeftIcon } from "@/ui/icons";
import { BottomAction } from "@/ui/BottomAction";
import { QueryNotice } from "@/ui/QueryNotice";
import { useLeaveGuard, useNavigationGuard, useTelegramBack } from "@/app/Navigation";
import { profileErrors, type FormErrors } from "@/lib/formValidation";
import { useUpdateUser, useUser } from "@/hooks/useUser";
import { apiErrorMessage } from "@/api/client";
import { MONTHS_RU, LIMITS } from "@/constants";
import { haptic } from "@/lib/telegram";
import { MACROS } from "@/lib/nutrition";

interface EditProfilePageProps {
  utgid: number;
}

interface Draft {
  name: string;
  date_of_birth: number;
  goal: Goal;
  height: number;
  weight: number;
  physical_activity: PhysicalActivity;
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const HEIGHTS = Array.from(
  { length: LIMITS.height.max - LIMITS.height.min + 1 },
  (_, i) => LIMITS.height.min + i,
);
const WEIGHTS = Array.from(
  { length: LIMITS.weight.max - LIMITS.weight.min + 1 },
  (_, i) => LIMITS.weight.min + i,
);

const ACTIVITY_OPTIONS: { value: PhysicalActivity; title: string; subtitle: string }[] = [
  { value: "Low", title: "Низкая", subtitle: "Сидячий образ жизни" },
  { value: "Medium", title: "Умеренная", subtitle: "Тренировки 2–4 раза в неделю" },
  { value: "High", title: "Интенсивная", subtitle: "Тренировки 5–7 раз в неделю" },
];

const GOAL_OPTIONS: { value: Goal; label: string }[] = [
  { value: "LoseWeight", label: "Похудеть" },
  { value: "Maintain", label: "Поддерживать вес" },
  { value: "GainMuscleMass", label: "Набрать вес" },
];

export function EditProfilePage({ utgid }: EditProfilePageProps) {
  const { data: user, isLoading, isError, refetch } = useUser(utgid);

  if (!user || isLoading) {
    if (isError) return <div className="px-5 pt-6"><QueryNotice retry={() => void refetch()}>Не удалось загрузить профиль.</QueryNotice></div>;

    return <div aria-live="polite" className="flex flex-1 items-center justify-center"><Spinner size={40} /></div>;
  }

  return <EditProfileForm user={user} utgid={utgid} />;
}

function EditProfileForm({ utgid, user }: EditProfilePageProps & { user: UserResponse }) {
  const navigate = useNavigate();
  const [source] = useState(user);
  const updateUser = useUpdateUser(utgid);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [macroDraft, setMacroDraft] = useState<Partial<Record<MacroKey, string>> | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const fields = useRef<HTMLDivElement>(null);
  const { requestLeave } = useNavigationGuard();

  const current = useMemo<Draft | null>(() => {
    if (draft) return draft;
    if (!source) return null;

    return {
      name: source.name,
      date_of_birth: source.date_of_birth,
      goal: source.goal,
      height: source.height,
      weight: source.weight,
      physical_activity: source.physical_activity,
    };
  }, [draft, source]);
  const macroValues = Object.fromEntries(MACROS.map(({ key }) => [key, macroDraft?.[key] ?? source?.macro_goals?.[key]?.toString() ?? ""]));
  const originalDraft = source && { name: source.name, date_of_birth: source.date_of_birth, goal: source.goal, height: source.height, weight: source.weight, physical_activity: source.physical_activity };
  const dirty = JSON.stringify(current) !== JSON.stringify(originalDraft) || MACROS.some(({ key }) => macroValues[key] !== (source?.macro_goals?.[key]?.toString() ?? ""));

  useLeaveGuard(!!source && dirty, updateUser.isPending);
  useTelegramBack(() => requestLeave(() => navigate("/profile")), true, 10);

  if (!current) return null;

  const patch = (next: Partial<Draft>) => setDraft({ ...current, ...next });
  const birthday = new Date(current.date_of_birth * 1000);
  const day = birthday.getDate();
  const month = birthday.getMonth();
  const year = birthday.getFullYear();
  const updateBirthday = (d: number, m: number, y: number) => {
    const date = new Date(y, m, Math.min(d, daysInMonth(y, m)));

    patch({ date_of_birth: Math.floor(date.getTime() / 1000) });
  };

  const save = () => {
    const invalid = profileErrors(current.name, macroValues);

    setErrors(invalid);
    const first = Object.keys(invalid)[0];

    if (first) {
      haptic("warning");
      requestAnimationFrame(() => fields.current?.querySelector<HTMLInputElement>(`[data-profile-field="${first}"]`)?.focus());

      return;
    }
    let goals: MacroGoals | undefined;

    if (macroDraft) {
      goals = { ...source?.macro_goals };
      for (const { key } of MACROS) {
        const text = macroDraft[key]?.trim();

        if (text === undefined) continue;
        if (text === "") delete goals[key];
        else goals[key] = Number(text);
      }
    }
    updateUser.mutate(
      {
        patch: {
          name: current.name.trim(),
          gender: user.gender,
          date_of_birth: current.date_of_birth,
          weight: current.weight,
          height: current.height,
          goal: current.goal,
          physical_activity: current.physical_activity,
          macro_goals: goals,
        },
        previousMeasurements: { weight: source.weight, height: source.height },
      },
      {
        onSuccess: () => {
          haptic("success");
          void navigate("/profile");
        },
        onError: () => haptic("error"),
      },
    );
  };

  const labelClass = "mb-3 block text-h2 text-on";
  const fieldError = (key: string) => errors[key] && <p className="mt-2 text-caption text-danger" id={`profile-error-${key}`} role="alert">{errors[key]}</p>;

  return (
    <div ref={fields} className="flex flex-col px-5 pt-6 pb-24">
      <div className="mb-4 flex items-center justify-between">
        <GhostButton aria-label="Назад" className="-ml-2 text-on" onClick={() => requestLeave(() => navigate("/profile"))}>
          <ArrowLeftIcon size={27} />
        </GhostButton>
        <h1 className="min-w-0 flex-1 text-h2 text-on">Изменить профиль</h1>
      </div>

      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-6 pb-8">
        <fieldset className="contents" disabled={updateUser.isPending}>
          <label className="block" htmlFor="profile-name">
            <span className={labelClass} id="profile-name-label">Имя</span>
            <Input
              aria-describedby={errors.name ? "profile-error-name" : undefined}
              aria-invalid={!!errors.name}
              aria-labelledby="profile-name-label"
              autoComplete="name"
              data-profile-field="name"
              id="profile-name"
              maxLength={50}
              value={current.name}
              onChange={(event) => patch({ name: event.target.value })}
            />
            {fieldError("name")}
          </label>

          <section aria-label="Рост">
            <h2 className={labelClass}>Рост</h2>
            <MeasurementPicker
              disabled={updateUser.isPending}
              unit="см"
              value={current.height}
              values={HEIGHTS}
              onChange={(height) => patch({ height })}
            />
          </section>

          <section aria-label="Вес">
            <h2 className={labelClass}>Вес</h2>
            <MeasurementPicker
              disabled={updateUser.isPending}
              unit="кг"
              value={current.weight}
              values={WEIGHTS}
              onChange={(weight) => patch({ weight })}
            />
          </section>

          <section aria-label="Дата рождения">
            <h2 className={labelClass}>Дата рождения</h2>
            <div className="flex w-full justify-between gap-1 rounded-card bg-surface px-2 py-4">
              <WheelColumn
                ariaLabel="День рождения"
                disabled={updateUser.isPending}
                label="День"
                selected={day}
                valueClassName="text-[22px]"
                values={DAYS}
                viewportClassName="w-full"
                onSelect={(value) => updateBirthday(value, month, year)}
              />
              <WheelColumn
                ariaLabel="Месяц рождения"
                disabled={updateUser.isPending}
                label="Месяц"
                selected={MONTHS_RU[month]}
                valueClassName="truncate text-[clamp(15px,4.8vw,22px)]"
                values={MONTHS_RU}
                viewportClassName="w-full"
                onSelect={(value) => updateBirthday(day, MONTHS_RU.indexOf(value), year)}
              />
              <WheelColumn
                ariaLabel="Год рождения"
                disabled={updateUser.isPending}
                label="Год"
                selected={year}
                valueClassName="text-[22px]"
                values={Array.from({ length: 101 }, (_, i) => new Date().getFullYear() - i)}
                viewportClassName="w-full"
                onSelect={(value) => updateBirthday(day, month, value)}
              />
            </div>
          </section>

          <section aria-label="Цель">
            <h2 className={labelClass}>Цель</h2>
            <div className="flex flex-col gap-3">
              {GOAL_OPTIONS.map((goal) => (
                <OptionButton
                  key={goal.value}
                  className="min-h-[64px] justify-between"
                  selected={current.goal === goal.value}
                  onClick={() => patch({ goal: goal.value })}
                >
                  <span>{goal.label}</span>
                </OptionButton>
              ))}
            </div>
          </section>

          <section aria-label="Уровень физической активности">
            <h2 className={labelClass}>Уровень физической активности</h2>
            <div className="flex flex-col gap-3">
              {ACTIVITY_OPTIONS.map((activity) => (
                <OptionButton
                  key={activity.value}
                  className="min-h-[76px]"
                  selected={current.physical_activity === activity.value}
                  onClick={() => patch({ physical_activity: activity.value })}
                >
                  <span className="flex flex-col gap-1">
                    <span className="text-[20px] font-medium">{activity.title}</span>
                    <span className="text-[15px] text-on/70">{activity.subtitle}</span>
                  </span>
                </OptionButton>
              ))}
            </div>
          </section>

          <section aria-label="Суточные цели по БЖУ">
            <h2 className={labelClass}>Суточные цели по БЖУ</h2>
            <p className="mb-3 text-bodySm text-on/75">Оставь поле пустым, чтобы использовать автоматическую цель.</p>
            <div className="grid grid-cols-1 gap-4 min-[390px]:grid-cols-3">
              {MACROS.map(({ key, label }) => (
                <label key={key} className="min-w-0 space-y-1">
                  <span className="text-bodySm text-on" id={`profile-label-${key}`}>{label}, г</span>
                  <Input
                    aria-describedby={errors[key] ? `profile-error-${key}` : undefined}
                    aria-invalid={!!errors[key]}
                    aria-labelledby={`profile-label-${key}`}
                    data-profile-field={key}
                    inputMode="numeric"
                    placeholder="Авто"
                    value={macroValues[key]}
                    onChange={(event) => {
                      const text = event.target.value;

                      setMacroDraft((previous) => ({ ...previous, [key]: text }));
                    }}
                  />
                  {fieldError(key)}
                </label>
              ))}
            </div>
          </section>
        </fieldset>

      </div>
      <BottomAction>
        {updateUser.isError && <p className="mb-3 max-h-24 overflow-y-auto break-words text-bodySm text-danger" role="alert">{apiErrorMessage(updateUser.error)}</p>}
        <Button fullWidth className="text-body font-medium" disabled={updateUser.isPending} onClick={save}>
          {updateUser.isPending ? <><Spinner size={22} /> Сохраняем…</> : "Сохранить изменения"}
        </Button>
      </BottomAction>
    </div>
  );
}

function MeasurementPicker({
  disabled,
  value,
  unit,
  values,
  onChange,
}: {
  disabled: boolean;
  value: number;
  unit: string;
  values: number[];
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex min-h-[150px] justify-center rounded-card bg-surface px-4 py-3">
      <WheelColumn
        ariaLabel={unit === "см" ? "Рост в сантиметрах" : "Вес в килограммах"}
        disabled={disabled}
        label={unit}
        selected={value}
        values={values}
        viewportClassName="w-[110px]"
        onSelect={onChange}
      />
    </div>
  );
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}
