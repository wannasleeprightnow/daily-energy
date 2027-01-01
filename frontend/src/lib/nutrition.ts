import type { ActionResponse, MacroKey, MealEstimate, UserResponse } from "../api/types";

export const MACROS = [
  { key: "protein_grams", label: "Белки" },
  { key: "fat_grams", label: "Жиры" },
  { key: "carb_grams", label: "Углеводы" },
] as const;

export type NutrientKey = MacroKey | "calories";
export type NutrientEdit = { text: string; atWeight?: number };

/** Preserve unknown and known-zero values when reopening a saved meal. */
export function mealEditsFromAction(action: ActionResponse): Partial<Record<NutrientKey, NutrientEdit>> {
  const edits: Partial<Record<NutrientKey, NutrientEdit>> = {};

  for (const key of ["calories" as const, ...MACROS.map((macro) => macro.key)]) {
    const value = action[key];

    if (value != null) edits[key] = { text: String(value), atWeight: action.weight_grams };
  }

  return edits;
}

export function parseGrams(value: string) {
  return value.trim() ? Number(value.replace(",", ".")) : undefined;
}

export function mealPortion(weight: number | undefined, density: MealEstimate["per_100g"]) {
  if (weight === undefined || !Number.isFinite(weight) || weight <= 0 || weight > 20000) return {};

  return {
    calories: Math.round(density.calories * weight / 100),
    protein_grams: Math.round(density.protein_grams * weight / 10) / 10,
    fat_grams: Math.round(density.fat_grams * weight / 10) / 10,
    carb_grams: Math.round(density.carb_grams * weight / 10) / 10,
  };
}

export function nutrientAtWeight(edit: NutrientEdit, weight: number | undefined, key: NutrientKey) {
  const value = parseGrams(edit.text);

  if (value === undefined || !Number.isFinite(value) || !edit.atWeight || !weight || weight === edit.atWeight) return edit.text;
  const precision = key === "calories" ? 1 : 10;

  return String(Math.round(value * weight / edit.atWeight * precision) / precision);
}

/** Use the current food plan's energy goal to estimate carbohydrate needs. */
export function resolveMacroGoals(user: UserResponse, foodCalories?: number | null, now = new Date()) {
  const birthday = new Date(user.date_of_birth * 1000);
  const afterBirthday = now.getMonth() > birthday.getMonth() ||
    (now.getMonth() === birthday.getMonth() && now.getDate() >= birthday.getDate());
  const age = now.getFullYear() - birthday.getFullYear() - (afterBirthday ? 0 : 1);
  const overrides = user.macro_goals ?? {};

  // Adult starting estimates only; minors can enter their own targets.
  if (!Number.isFinite(age) || age < 18 || user.weight <= 0 || user.height <= 0) return overrides;

  const proteinFactor = user.goal === "GainMuscleMass" ? 1.8 : user.goal === "LoseWeight" ? 1.6 : 1.2;
  const protein = overrides.protein_grams ?? Math.round(user.weight * proteinFactor);
  const fat = overrides.fat_grams ?? Math.round(user.weight * 0.8);
  const activityFactor = { Low: 1.2, Medium: 1.55, High: 1.725 }[user.physical_activity];
  const energyAdjustment = user.goal === "LoseWeight" ? 0.9 : user.goal === "GainMuscleMass" ? 1.1 : 1;
  const basal = 10 * user.weight + 6.25 * user.height - 5 * age + (user.gender === "Male" ? 5 : -161);
  const energy = foodCalories && foodCalories > 0 ? foodCalories : basal * activityFactor * energyAdjustment;

  return {
    protein_grams: protein,
    fat_grams: fat,
    carb_grams: overrides.carb_grams ?? Math.max(0, Math.round((energy - 4 * protein - 9 * fat) / 4)),
  };
}

export function sumMealMacro(actions: ActionResponse[], key: MacroKey) {
  return actions.reduce((result, action) => {
    const grams = action[key];

    return grams == null
      ? { ...result, missing: result.missing + 1 }
      : { ...result, total: result.total + grams };
  }, { total: 0, missing: 0 });
}
