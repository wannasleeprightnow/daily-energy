import type { ActionRequest, ActionResponse, ActionType, MealEstimate, MealMeasurements } from "@/api/types";
import type { NutrientEdit, NutrientKey } from "@/lib/nutrition";

import { useEffect, useRef, useState } from "react";

import { MealPhotoPicker } from "./MealPhotoPicker";
import { EntryInput } from "./EntryInput";

import { Button, Spinner, WheelColumn } from "@/ui";
import { Modal } from "@/ui/Modal";
import { useLeaveGuard, useNavigationGuard, useTelegramBack } from "@/app/Navigation";
import { entryErrors, localEntryDate, type FormErrors } from "@/lib/formValidation";
import { CrossIcon } from "@/ui/icons";
import { useCreateAction, useDeleteAction, useUpdateAction } from "@/hooks/useActions";
import { estimateActivityCalories, estimateMeal } from "@/api/ai";
import { apiErrorMessage } from "@/api/client";
import { useUser } from "@/hooks/useUser";
import { haptic } from "@/lib/telegram";
import calendarIcon from "@/assets/icons/calendar.svg";
import { compressMealPhoto } from "@/lib/mealPhoto";
import { MACROS, mealEditsFromAction, mealPortion, nutrientAtWeight, parseGrams } from "@/lib/nutrition";


interface AddEntrySheetProps {
  open: boolean;
  onClose: () => void;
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
  disabled,
}: {
  hours: number;
  minutes: number;
  onHoursChange: (value: number) => void;
  onMinutesChange: (value: number) => void;
  hourValues: number[];
  ariaPrefix: string;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center justify-center gap-0">
      <div className="min-w-0 flex-1">
        <WheelColumn
          ariaLabel={`${ariaPrefix}: часы`}
          disabled={disabled}
          displayValue={(value) => String(value).padStart(2, "0")}
          selected={hours}
          valueClassName="text-[27px] leading-8"
          values={hourValues}
          viewportClassName="w-full"
          onSelect={onHoursChange}
        />
      </div>
      <span className="self-start pt-11 text-[26px] leading-[44px] text-on">:</span>
      <div className="min-w-0 flex-1">
        <WheelColumn
          ariaLabel={`${ariaPrefix}: минуты`}
          disabled={disabled}
          displayValue={(value) => String(value).padStart(2, "0")}
          selected={minutes}
          valueClassName="text-[27px] leading-8"
          values={MINUTES}
          viewportClassName="w-full"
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
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const fieldsRef = useRef<HTMLDivElement>(null);
  const { requestLeave } = useNavigationGuard();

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
  const snapshot = JSON.stringify({ title, entryDate, hour, minute, durationHours, durationMinutes, calories, comment, weight, weightSource, scaleConfirmed, nutrientInputs, density });
  const [initialSnapshot] = useState(snapshot);
  const dirty = snapshot !== initialSnapshot || photo !== null;
  const validate = (mode: "estimate" | "save") => {
    const errors = entryErrors({
      isFood, title, hasPhoto: !!photo, date: entryDate, hour, minute,
      duration: durationHours * 60 + durationMinutes,
      calories: isFood ? Math.round(parseGrams(valueFor("calories")) ?? 0) : calories,
      weight: grams,
      macros: Object.fromEntries(MACROS.map(({ key }) => [key, parseGrams(valueFor(key))])),
      scaleUnconfirmed: weightSource === "scale" && !scaleConfirmed,
      staleEstimate: estimatedForDuration !== null && estimatedForDuration !== durationHours * 60 + durationMinutes,
    }, mode);

    setFieldErrors(errors);
    const first = Object.keys(errors)[0];

    if (!first) return true;
    if (first === "date") setShowDate(true);
    haptic("warning");
    requestAnimationFrame(() => {
      const wrapper = fieldsRef.current?.querySelector<HTMLElement>(`[data-entry-field="${first}"]`);
      const target = wrapper?.matches("input,textarea,[role=listbox]") ? wrapper : wrapper?.querySelector<HTMLElement>("input,textarea,[role=listbox]");

      wrapper?.scrollIntoView({ block: "center", behavior: "instant" });
      target?.focus({ preventScroll: true });
    });

    return false;
  };
  const fieldProps = (key: string) => ({
    id: `entry-input-${key}`,
    "data-entry-field": key,
    "aria-invalid": !!fieldErrors[key],
    "aria-describedby": fieldErrors[key] ? `entry-error-${key}` : undefined,
  });
  const fieldError = (key: string) => fieldErrors[key] && <p className="mt-2 text-caption text-danger" id={`entry-error-${key}`} role="alert">{fieldErrors[key]}</p>;

  useEffect(() => () => mealRequest.current?.abort(), []);
  useEffect(() => {
    if (!open) mealRequest.current?.abort();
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

  const close = () => requestLeave(() => {
    mealRequest.current?.abort();
    reset();
    onClose();
  });

  const estimate = async () => {
    const name = title.trim();

    if (!validate("estimate")) return;
    const controller = new AbortController();

    mealRequest.current = controller;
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

      if (controller.signal.aborted) return;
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
      if (mealRequest.current === controller) mealRequest.current = null;
      if (!controller.signal.aborted) setIsEstimating(false);
    }
  };

  const submit = async () => {
    const name = title.trim();

    if (!validate("save")) return;
    const at = localEntryDate(entryDate, hour, minute)!;

    if (entry) at.setSeconds(now.getSeconds());

    try {
      setIsSubmitting(true);
      setError(null);
      const kcal = isFood ? Math.round(parseGrams(valueFor("calories")) ?? 0) : calories;
      const measurements: MealMeasurements = {};

      if (isFood) {
        measurements.weight_grams = grams;
        for (const { key } of MACROS) {
          const value = parseGrams(valueFor(key));

          measurements[key] = value;
        }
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

  useLeaveGuard(dirty, isSubmitting || isDeleting, open);
  useTelegramBack(close, open, 100);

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
    <Modal label={entry ? "Изменить блюдо" : isFood ? "Добавить блюдо" : "Добавить активность"} open={open} onClose={close}>
      <header className="flex shrink-0 items-center gap-2 border-b border-white/10 px-3 py-2">
        <button
          aria-label="Закрыть"
          className="flex h-11 w-11 shrink-0 items-center justify-center text-on active:opacity-60"
          disabled={isSubmitting || isDeleting}
          type="button"
          onClick={close}
        >
          <CrossIcon size={24} />
        </button>
        <h1 className="min-w-0 flex-1 text-center text-body font-medium text-on">
          {entry ? "Изменить блюдо" : isFood ? "Добавить блюдо" : "Добавить активность"}
        </h1>
        <button
          aria-expanded={showDate}
          aria-label="Выбрать дату"
          className="flex h-11 w-11 shrink-0 items-center justify-center active:opacity-60"
          disabled={busy}
          type="button"
          onClick={() => setShowDate((show) => !show)}
        >
          <img alt="" aria-hidden="true" className="h-7 w-7" src={calendarIcon} />
        </button>
      </header>

      <div ref={fieldsRef} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 [scroll-padding-block:24px]">
        <p className="text-center text-caption text-muted">{new Date(`${entryDate}T12:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}</p>
        {showDate && (
          <label className="space-y-2 rounded-card bg-card px-4 py-3">
            <span className="text-bodySm text-on" id="entry-date-label">Дата записи</span>
            <EntryInput {...fieldProps("date")} aria-labelledby="entry-date-label" disabled={busy} type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} />
            {fieldError("date")}
          </label>
        )}
        {isFood && (
          <MealPhotoPicker comment={comment} disabled={busy} photo={photo} onComment={setComment} onPhoto={changePhoto} />
        )}
        <section className="rounded-card bg-card px-4 py-3">
          <h2 className="text-h2 text-on">Время</h2>
          <TimeWheelPair
            ariaPrefix="Время записи"
            disabled={busy}
            hourValues={HOURS}
            hours={hour}
            minutes={minute}
            onHoursChange={setHour}
            onMinutesChange={setMinute}
          />
        </section>

        <section className="rounded-card bg-card px-4 py-3">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-h2 text-on">Название</h2>
          </div>
          <EntryInput
            {...fieldProps("title")}
            aria-describedby={fieldErrors.title ? "entry-error-title" : isFood ? "meal-title-hint" : undefined}
            aria-label={isFood ? "Название блюда" : "Название активности"}
            disabled={busy}
            maxLength={isFood ? 200 : undefined}
            placeholder={isFood ? "Например: овсянка с бананом" : "Например: бег"}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          {isFood && <p className="mt-2 text-caption text-muted" id="meal-title-hint">Можно определить по фото. Проверь название перед сохранением.</p>}
          {fieldError("title")}
        </section>

        {!isFood && (
          <section className="rounded-card bg-card px-4 py-3" data-entry-field="duration">
            <h2 className="text-h2 text-on">
              Длительность
            </h2>
            <TimeWheelPair
              ariaPrefix="Длительность активности"
              disabled={busy}
              hourValues={DURATION_HOURS}
              hours={durationHours}
              minutes={durationMinutes}
              onHoursChange={setDurationHours}
              onMinutesChange={setDurationMinutes}
            />
            {fieldError("duration")}
          </section>
        )}

        <Button
          fullWidth
          className="shrink-0 px-3 py-3 text-bodySm font-medium"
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
          <section className="space-y-3 rounded-card bg-card px-4 py-4">
            <h2 className="text-h2 text-on">Порция и КБЖУ</h2>
            <label className="block space-y-1">
              <span className="text-bodySm text-on" id="entry-weight-label">Вес блюда, г</span>
              <EntryInput {...fieldProps("weight")} aria-labelledby="entry-weight-label" disabled={busy} inputMode="decimal" value={weight} onChange={(event) => changeWeight(event.target.value)} />
              {fieldError("weight")}
            </label>
            {weightSource === "scale" && (
              <label className="flex min-h-11 items-center gap-3 text-bodySm text-on" data-entry-field="scale">
                <input checked={scaleConfirmed} className="h-5 w-5 shrink-0" disabled={busy} type="checkbox" onChange={(event) => setScaleConfirmed(event.target.checked)} />
                <span>Проверил: на дисплее вес блюда без тарелки</span>
              </label>
            )}
            {fieldError("scale")}
            {weightSource === "estimated" && <p className="text-bodySm text-accent" role="status">Примерный вес</p>}
            {weightSource === "unreadable" && <p className="text-bodySm text-accent" role="status">Не удалось прочитать вес — укажи его вручную</p>}
            <div className="grid grid-cols-2 gap-3">
              {[{ key: "calories" as const, label: "Калории, ккал" }, ...MACROS.map((macro) => ({ ...macro, label: `${macro.label}, г` }))].map(({ key, label }) => (
                <label key={key} className="min-w-0 space-y-1">
                  <span className="text-bodySm text-on" id={`entry-label-${key}`}>{label}</span>
                  <EntryInput {...fieldProps(key)} aria-labelledby={`entry-label-${key}`} disabled={busy} inputMode="decimal" value={valueFor(key)} onChange={(event) => {
                    const edit = { text: event.target.value, atWeight: validWeight(grams) ? grams : undefined };

                    setNutrientInputs((fields) => ({ ...fields, [key]: edit }));
                  }} />
                  {fieldError(key)}
                </label>
              ))}
            </div>
          </section>
        ) : <section
          className="rounded-card bg-card px-4 py-3" data-entry-field="calories"
        >
          <h2 className="text-h2 text-on">
            Потрачено калорий
          </h2>
          <div className="mt-2 flex justify-center">
            <WheelColumn
              ariaLabel="Калории"
              disabled={busy}
              selected={calories}
              valueClassName="text-[27px] leading-8"
              values={CALORIES}
              viewportClassName="w-full max-w-[180px]"
              onSelect={(value) => {
                setCalories(value);
                setEstimatedForDuration(null);
              }}
            />
          </div>
          {fieldError("calories")}
        </section>}

        {entry && (
          <Button fullWidth className="shrink-0 text-bodySm text-danger" disabled={busy} variant="ghost" onClick={() => void remove()}>
            {isDeleting ? <Spinner size={22} /> : "Удалить запись"}
          </Button>
        )}
      </div>
      <footer className="shrink-0 border-t border-white/10 px-4 py-3">
        {error && <p className="mb-3 max-h-24 overflow-y-auto break-words text-bodySm text-danger" role="alert">{error}</p>}
        <Button
          fullWidth
          className="text-body font-medium"
          disabled={busy}
          onClick={() => void submit()}
        >
          {isSubmitting ? <Spinner className="shrink-0" size={24} /> : entry ? "Сохранить запись" : "Добавить запись"}
        </Button>
      </footer>
    </Modal>
  );
}

function validWeight(grams: number | undefined) {
  return grams === undefined || (Number.isFinite(grams) && grams > 0 && grams <= 20000);
}
