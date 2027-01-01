import type { ActionRequest, ActionResponse, ActionType, MealEstimate, MealMeasurements } from "@/api/types";
import type { NutrientEdit, NutrientKey } from "@/lib/nutrition";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";

import { Button, Spinner, WheelColumn } from "@/ui";
import { easings } from "@/ui/motion";
import { CrossIcon } from "@/ui/icons";
import { useCreateAction, useDeleteAction, useUpdateAction } from "@/hooks/useActions";
import { estimateActivityCalories, estimateMeal } from "@/api/ai";
import { apiErrorMessage } from "@/api/client";
import { useUser } from "@/hooks/useUser";
import { haptic } from "@/lib/telegram";
import calendarIcon from "@/assets/icons/calendar.svg";
import { compressMealPhoto } from "@/lib/mealPhoto";
import { MACROS, mealEditsFromAction, mealPortion, nutrientAtWeight, parseGrams } from "@/lib/nutrition";

import { MealPhotoPicker } from "./MealPhotoPicker";
import { EntryInput } from "./EntryInput";

interface AddEntrySheetProps {
  open: boolean;
  onClose: () => void;
  onCalendar: () => void;
  utgid: number;
  type: ActionType;
  /** Day the entry belongs to (local midnight). */
  date: Date;
  entry?: ActionResponse;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const DURATION_HOURS = Array.from({ length: 10 }, (_, i) => i);
const CALORIES = Array.from({ length: 3001 }, (_, i) => i);

function TimeWheelPair({
  hours,
  minutes,
  onHoursChange,
  onMinutesChange,
  hourValues,
  ariaPrefix,
}: {
  hours: number;
  minutes: number;
  onHoursChange: (value: number) => void;
  onMinutesChange: (value: number) => void;
  hourValues: number[];
  ariaPrefix: string;
}) {
  return (
    <div className="flex items-center justify-center gap-0">
      <div className="w-[88px] shrink-0">
        <WheelColumn
          ariaLabel={`${ariaPrefix}-hours`}
          displayValue={(value) => String(value).padStart(2, "0")}
          selected={hours}
          valueClassName="text-[27px] leading-8"
          values={hourValues}
          viewportClassName="h-[105px] w-[88px]"
          onSelect={onHoursChange}
        />
      </div>
      <span className="text-[26px] text-on">:</span>
      <div className="w-[88px] shrink-0">
        <WheelColumn
          ariaLabel={`${ariaPrefix}-minutes`}
          displayValue={(value) => String(value).padStart(2, "0")}
          selected={minutes}
          valueClassName="text-[27px] leading-8"
          values={MINUTES}
          viewportClassName="h-[105px] w-[88px]"
          onSelect={onMinutesChange}
        />
      </div>
    </div>
  );
}

/** Full-screen form for adding a meal or an activity. */
export function AddEntrySheet({
  open,
  onClose,
  onCalendar,
  utgid,
  type,
  date,
  entry,
}: AddEntrySheetProps) {
  const isFood = type === "Food";
  const [now] = useState(() => entry ? new Date(entry.date * 1000) : new Date());
  const [title, setTitle] = useState(entry?.activity_name ?? "");
  const [entryDate, setEntryDate] = useState(() => {
    const day = entry ? new Date(entry.date * 1000) : date;

    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  });
  const [showDate, setShowDate] = useState(false);
  const [hour, setHour] = useState(now.getHours());
  const [minute, setMinute] = useState(now.getMinutes());
  const [durationHours, setDurationHours] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [calories, setCalories] = useState(entry?.calories ?? 235);
  const [photo, setPhoto] = useState<File | null>(null);
  const [comment, setComment] = useState("");
  const [weight, setWeight] = useState(entry?.weight_grams?.toString() ?? "");
  const [weightSource, setWeightSource] = useState<MealEstimate["weight_source"] | null>(entry?.weight_grams != null ? "manual" : null);
  const [scaleConfirmed, setScaleConfirmed] = useState(false);
  const [recognizedTitle, setRecognizedTitle] = useState<string | null>(null);
  const [density, setDensity] = useState<MealEstimate["per_100g"] | null>(null);
  const [nutrientInputs, setNutrientInputs] = useState<Partial<Record<NutrientKey, NutrientEdit>>>(() => entry ? mealEditsFromAction(entry) : {});
  const mealRequest = useRef<AbortController | null>(null);
  const [estimatedForDuration, setEstimatedForDuration] = useState<number | null>(null);
  const [isEstimating, setIsEstimating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createAction = useCreateAction(utgid);
  const updateAction = useUpdateAction(utgid);
  const deleteAction = useDeleteAction(utgid);
  const { data: user } = useUser(utgid);
  const grams = parseGrams(weight);
  const portion = density ? mealPortion(grams, density) : {};
  const valueFor = (key: NutrientKey) => {
    const edit = nutrientInputs[key];

    return edit ? nutrientAtWeight(edit, validWeight(grams) ? grams : undefined, key) : String(portion[key] ?? "");
  };

  useEffect(() => () => mealRequest.current?.abort(), []);
  useEffect(() => {
    if (!open || !isFood) mealRequest.current?.abort();
  }, [open, isFood]);
  const durationMinutesTotal = durationHours * 60 + durationMinutes;
  const durationLabel =
    [durationHours > 0 ? `${durationHours} ч` : "", durationMinutes > 0 ? `${durationMinutes} мин` : ""]
      .filter(Boolean)
      .join(" ") || "0 мин";

  const reset = () => {
    setTitle("");
    setCalories(235);
    setPhoto(null);
    setComment("");
    setWeight("");
    setWeightSource(null);
    setScaleConfirmed(false);
    setRecognizedTitle(null);
    setDensity(null);
    setNutrientInputs({});
    setEstimatedForDuration(null);
    setDurationHours(0);
    setDurationMinutes(30);
    setError(null);
  };

  const close = () => {
    mealRequest.current?.abort();
    reset();
    onClose();
  };

  const estimate = async () => {
    const name = title.trim();

    if (!name && (!isFood || !photo)) {
      haptic("warning");
      setError(isFood ? "Укажи, что ты съел" : "Укажи название активности");

      return;
    }
    if (!isFood && durationMinutesTotal < 1) {
      haptic("warning");
      setError("Выбери длительность активности");

      return;
    }
    if (isFood && !validWeight(grams)) {
      setError("Укажи вес больше 0 и не больше 20 000 г");

      return;
    }
    const controller = new AbortController();

    if (isFood) mealRequest.current = controller;
    try {
      setIsEstimating(true);
      setError(null);
      if (isFood) {
        const image = photo ? await compressMealPhoto(photo) : null;

        if (controller.signal.aborted) return;
        const description = [name, comment.trim()].filter(Boolean).join(". ");
        const result = await estimateMeal(description, weightSource === "manual" ? grams : undefined, image, controller.signal);

        if (controller.signal.aborted) return;
        if (!result) throw new Error("Не удалось распознать блюдо. Попробуй другое фото или введи название.");
        setTitle(result.title);
        setRecognizedTitle(result.title);
        setWeight(result.weight_grams === null ? "" : String(result.weight_grams));
        setWeightSource(result.weight_source);
        setScaleConfirmed(false);
        setDensity(result.per_100g);
        setNutrientInputs({});
        haptic("success");

        return;
      }

      const result = user
          ? await estimateActivityCalories({
              title: name,
              weight: user.weight,
              height: user.height,
              gender: user.gender,
              date_of_birth: user.date_of_birth,
              physical_activity: user.physical_activity,
              duration_minutes: durationMinutesTotal,
            })
          : null;

      if (!result) {
        throw new Error("Не удалось загрузить данные профиля");
      }
      if (!result.calories || result.calories <= 0) {
        throw new Error("Не удалось определить калории");
      }
      setCalories(result.calories);
      setEstimatedForDuration(durationMinutesTotal);
      haptic("success");
    } catch (err) {
      if (controller.signal.aborted) return;
      haptic("error");
      setError(apiErrorMessage(err));
    } finally {
      if (isFood) mealRequest.current = null;
      setIsEstimating(false);
    }
  };

  const submit = async () => {
    const name = title.trim();

    if (!name) {
      haptic("warning");
      setError(isFood ? "Укажи, что ты съел" : "Укажи название активности");

      return;
    }
    if (!isFood && durationMinutesTotal < 1) {
      haptic("warning");
      setError("Выбери длительность активности");

      return;
    }
    if (!isFood && estimatedForDuration !== null && estimatedForDuration !== durationMinutesTotal) {
      haptic("warning");
      setError("Длительность изменилась — пересчитай калории");

      return;
    }

    const [year, month, day] = entryDate.split("-").map(Number);
    const at = new Date(
      year,
      month - 1,
      day,
      hour,
      minute,
      entry ? now.getSeconds() : 0,
    );

    if (!entryDate || !Number.isFinite(at.getTime())) {
      setError("Выбери дату записи");

      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      const kcal = isFood ? Math.round(parseGrams(valueFor("calories")) ?? 0) : calories;
      const measurements: MealMeasurements = {};

      if (isFood) {
        if (weightSource === "scale" && !scaleConfirmed) throw new Error("Подтверди, что вес указан без тарелки, или исправь его вручную");
        if (!validWeight(grams)) throw new Error("Укажи вес больше 0 и не больше 20 000 г");
        measurements.weight_grams = grams;
        for (const { key } of MACROS) {
          const value = parseGrams(valueFor(key));

          if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 20000)) {
            throw new Error("Укажи БЖУ от 0 до 20 000 г или оставь неизвестное значение пустым");
          }
          measurements[key] = value;
        }
      }
      if (!Number.isSafeInteger(kcal) || kcal <= 0) {
        setError("Укажи количество калорий");
        haptic("warning");

        return;
      }

      const action: ActionRequest = {
        date: Math.floor(at.getTime() / 1000),
        activity_name: name,
        calories: Math.round(kcal),
        type,
        ...measurements,
      };

      if (entry) await updateAction.mutateAsync({ id: entry.id, action });
      else await createAction.mutateAsync(action);

      haptic("success");
      reset();
      onClose();
    } catch (err) {
      haptic("error");
      setError(apiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const remove = async () => {
    if (!entry || !window.confirm("Удалить запись о приёме пищи? Это действие нельзя отменить.")) return;

    try {
      setIsDeleting(true);
      setError(null);
      await deleteAction.mutateAsync(entry.id);
      haptic("success");
      onClose();
    } catch (err) {
      haptic("error");
      setError(apiErrorMessage(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const busy = isEstimating || isSubmitting || isDeleting || createAction.isPending || updateAction.isPending || deleteAction.isPending;

  const changePhoto = (next: File | null) => {
    if (photo) setComment("");
    if (next && density) {
      if (title.trim() === recognizedTitle) setTitle("");
      setRecognizedTitle(null);
      setWeight("");
      setWeightSource(null);
      setScaleConfirmed(false);
      setDensity(null);
      setNutrientInputs({});
    }
    setPhoto(next);
    setError(null);
  };

  const changeWeight = (next: string) => {
    const newGrams = parseGrams(next);

    if (newGrams !== undefined && validWeight(newGrams)) {
      setNutrientInputs((previous) => {
        const anchored = { ...previous };

        for (const key of ["calories" as const, ...MACROS.map((macro) => macro.key)]) {
          const edit = previous[key];

          if (edit && edit.atWeight === undefined) anchored[key] = { ...edit, atWeight: newGrams };
        }

        return anchored;
      });
    }
    setWeight(next);
    setWeightSource(next.trim() ? "manual" : null);
    setScaleConfirmed(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <m.div
          key="add-entry"
          animate={{
            opacity: 1,
            x: 0,
            transition: { duration: 0.24, ease: easings.out },
          }}
          className="fixed inset-0 z-40 mx-auto flex w-full max-w-app min-w-0 flex-col overflow-x-hidden overflow-y-auto bg-[#212121] px-[14px] pt-4 pb-24"
          exit={{
            opacity: 0,
            x: "8%",
            transition: { duration: 0.16, ease: easings.smooth },
          }}
          initial={{ opacity: 0, x: "8%" }}
        >
      <header className="mb-5 flex min-h-10 items-center gap-2">
        <button
          aria-label="Закрыть"
          className="flex h-10 w-10 shrink-0 items-center justify-center text-on"
          disabled={isSubmitting || isDeleting}
          type="button"
          onClick={close}
        >
          <CrossIcon size={24} />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-center text-[18px] font-medium text-accent">
          {entry ? "Редактирование приёма пищи" : isFood ? "Новая запись о приёме пищи" : "Новая запись об активности"}
        </h1>
        <button
          aria-label="Выбрать дату"
          className="flex h-10 w-10 shrink-0 items-center justify-center"
          disabled={busy}
          type="button"
          onClick={entry ? () => setShowDate((show) => !show) : onCalendar}
        >
          <img alt="" aria-hidden="true" className="h-9 w-9" src={calendarIcon} />
        </button>
      </header>

      <div className="flex flex-1 flex-col gap-4">
        {entry && showDate && (
          <label className="space-y-2 rounded-card bg-[#272727] px-5 py-3">
            <span className="text-bodySm text-on">Дата записи</span>
            <EntryInput disabled={busy} type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} />
          </label>
        )}
        {isFood && (
          <MealPhotoPicker comment={comment} disabled={busy} photo={photo} onComment={setComment} onPhoto={changePhoto} />
        )}
        <section className="rounded-card bg-[#272727] px-6 py-3">
          <h2 className="text-[24px] font-medium leading-8 text-on">🕒 Время</h2>
          <TimeWheelPair
            ariaPrefix="Время записи"
            hourValues={HOURS}
            hours={hour}
            minutes={minute}
            onHoursChange={setHour}
            onMinutesChange={setMinute}
          />
        </section>

        <section className="rounded-card bg-[#272727] px-5 py-3">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[24px] font-medium leading-8 text-on">⚡ Название</h2>
            {isFood && <span className="whitespace-nowrap text-[12px] text-on/65">Необязательно</span>}
          </div>
          <EntryInput
            aria-label={isFood ? "Название блюда" : "Название активности"}
            aria-describedby={isFood ? "meal-title-hint" : undefined}
            disabled={busy}
            maxLength={isFood ? 200 : undefined}
            placeholder={isFood ? "Например: овсянка с бананом" : "Например: бег"}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          {isFood && <p id="meal-title-hint" className="mt-1 text-[12px] text-on/65">Определим по фото</p>}
        </section>

        {!isFood && (
          <section className="rounded-card bg-[#272727] px-6 py-3">
            <h2 className="text-[24px] font-medium leading-8 text-on">
              ⏱ Длительность активности
            </h2>
            <TimeWheelPair
              ariaPrefix="Длительность активности"
              hourValues={DURATION_HOURS}
              hours={durationHours}
              minutes={durationMinutes}
              onHoursChange={setDurationHours}
              onMinutesChange={setDurationMinutes}
            />
          </section>
        )}

        <Button
          fullWidth
          className="min-h-[53px] px-3 text-[16px] font-medium"
          disabled={busy}
          variant="outline"
          onClick={() => void estimate()}
        >
          {isEstimating ? (
            <Spinner className="shrink-0" size={22} />
          ) : (
            isFood ? "Рассчитать КБЖУ" : "Пусть Рафик сделает расчёт калорий"
          )}
        </Button>
        {!isFood && (
          <p className="-mt-3 text-center text-[12px] text-on/60">
            Примерная оценка для занятия длительностью {durationLabel}
          </p>
        )}

        {isFood ? (
          <section className="space-y-3 rounded-card bg-[#272727] px-5 py-4">
            <h2 className="text-[24px] font-medium leading-8 text-on">Порция и КБЖУ</h2>
            <label className="block space-y-1">
              <span className="text-bodySm text-on">Вес блюда, г</span>
              <EntryInput disabled={busy} inputMode="decimal" value={weight} onChange={(event) => changeWeight(event.target.value)} />
            </label>
            {weightSource === "scale" && (
              <label className="flex min-h-11 items-center gap-3 text-bodySm text-on">
                <input checked={scaleConfirmed} className="h-5 w-5 shrink-0" disabled={busy} type="checkbox" onChange={(event) => setScaleConfirmed(event.target.checked)} />
                <span>Проверил: на дисплее вес блюда без тарелки</span>
              </label>
            )}
            {weightSource === "estimated" && <p role="status" className="text-bodySm text-accent">Примерный вес</p>}
            {weightSource === "unreadable" && <p role="status" className="text-bodySm text-accent">Не удалось прочитать вес — укажи его вручную</p>}
            <div className="grid grid-cols-2 gap-3">
              {[{ key: "calories" as const, label: "Калории, ккал" }, ...MACROS.map((macro) => ({ ...macro, label: `${macro.label}, г` }))].map(({ key, label }) => (
                <label key={key} className="min-w-0 space-y-1">
                  <span className="text-bodySm text-on">{label}</span>
                  <EntryInput disabled={busy} inputMode="decimal" value={valueFor(key)} onChange={(event) => {
                    const edit = { text: event.target.value, atWeight: validWeight(grams) ? grams : undefined };

                    setNutrientInputs((fields) => ({ ...fields, [key]: edit }));
                  }} />
                </label>
              ))}
            </div>
          </section>
        ) : <section
          className="rounded-card bg-[#272727] px-5 py-3"
        >
          <h2 className="text-[24px] font-medium leading-8 text-on">
            🔥 Потреблено калорий
          </h2>
          <div className="mt-2 flex justify-center">
            <WheelColumn
              ariaLabel="Калории"
              selected={calories}
              valueClassName="text-[27px] leading-8"
              values={CALORIES}
              viewportClassName="h-[105px] w-full max-w-[180px]"
              onSelect={(value) => {
                setCalories(value);
                setEstimatedForDuration(null);
              }}
            />
          </div>
        </section>}

        {error && (
          <p className="px-2 text-center text-bodySm text-danger" role="alert">
            {error}
          </p>
        )}

        <Button
          fullWidth
          className="mt-auto min-h-[50px] text-[23px] font-medium"
          disabled={busy}
          variant="outline"
          onClick={() => void submit()}
        >
          {isSubmitting ? <Spinner className="shrink-0" size={24} /> : entry ? "Сохранить запись" : "Добавить запись"}
        </Button>
        {entry && (
          <Button fullWidth className="min-h-[50px] text-[18px] !text-danger" disabled={busy} variant="ghost" onClick={() => void remove()}>
            {isDeleting ? <Spinner size={22} /> : "Удалить запись"}
          </Button>
        )}
      </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}

function validWeight(grams: number | undefined) {
  return grams === undefined || (Number.isFinite(grams) && grams > 0 && grams <= 20000);
}
