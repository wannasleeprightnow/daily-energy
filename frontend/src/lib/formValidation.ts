export type FormErrors = Partial<Record<string, string>>;

/** Parse a date-only value locally, rejecting dates normalised by Date. */
export function localEntryDate(value: string, hour: number, minute: number): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, hour, minute);

  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

interface EntryValues {
  isFood: boolean;
  title: string;
  hasPhoto: boolean;
  date: string;
  hour: number;
  minute: number;
  duration: number;
  calories: number;
  weight?: number;
  macros: Partial<Record<string, number | undefined>>;
  scaleUnconfirmed: boolean;
  staleEstimate: boolean;
}

export function entryErrors(values: EntryValues, mode: "estimate" | "save"): FormErrors {
  const errors: FormErrors = {};

  if (!values.title.trim() && (mode === "save" || !values.isFood || !values.hasPhoto)) {
    errors.title = values.isFood
      ? mode === "save" ? "Укажи название блюда перед сохранением." : "Укажи название блюда или добавь фото для расчёта."
      : "Укажи название активности.";
  }
  if (mode === "save" && !localEntryDate(values.date, values.hour, values.minute)) errors.date = "Выбери корректную дату записи.";
  if (!values.isFood) {
    if (values.duration < 1) errors.duration = "Выбери длительность активности.";
    else if (mode === "save" && values.staleEstimate) errors.duration = "Длительность изменилась — пересчитай калории.";
  } else {
    if (values.weight !== undefined && (!Number.isFinite(values.weight) || values.weight <= 0 || values.weight > 20000)) errors.weight = "Укажи вес от 1 до 20 000 г или оставь поле пустым.";
    if (mode === "save") {
      if (values.scaleUnconfirmed) errors.scale = "Подтверди вес без тарелки или исправь его вручную.";
      for (const [key, value] of Object.entries(values.macros)) {
        if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 20000)) errors[key] = "Укажи значение от 0 до 20 000 г или оставь поле пустым.";
      }
    }
  }
  if (mode === "save" && (!Number.isSafeInteger(values.calories) || values.calories <= 0)) errors.calories = "Укажи количество калорий больше нуля.";

  return errors;
}

export function profileErrors(name: string, macros: Partial<Record<string, string>>): FormErrors {
  const errors: FormErrors = {};

  if (!name.trim() || name.trim().length > 50) errors.name = "Укажи имя от 1 до 50 символов.";
  for (const [key, value] of Object.entries(macros)) {
    const text = value?.trim() ?? "";

    if (text && (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > 1000)) errors[key] = "Укажи целое число от 1 до 1000 г или оставь поле пустым.";
  }

  return errors;
}
