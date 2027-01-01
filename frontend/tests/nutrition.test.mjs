import assert from "node:assert/strict";
import test from "node:test";

import { mealEditsFromAction, mealPortion, nutrientAtWeight, resolveMacroGoals, sumMealMacro } from "../src/lib/nutrition.ts";

test("known mass converts per-100g values to one portion", () => {
  const density = { calories: 150, protein_grams: 18, fat_grams: 0, carb_grams: 19 };

  assert.deepEqual(mealPortion(undefined, density), {});
  assert.deepEqual(mealPortion(250, density), { calories: 375, protein_grams: 45, fat_grams: 0, carb_grams: 47.5 });
});

test("reopening a meal preserves original values, unknown macros and known zero", () => {
  const edits = mealEditsFromAction({ calories: 300, weight_grams: 200, fat_grams: 0, protein_grams: 25 });

  assert.deepEqual(edits.calories, { text: "300", atWeight: 200 });
  assert.deepEqual(edits.fat_grams, { text: "0", atWeight: 200 });
  assert.equal(edits.carb_grams, undefined);
  assert.equal(nutrientAtWeight(edits.protein_grams, 400, "protein_grams"), "50");
  assert.deepEqual(mealEditsFromAction({ calories: 300 }), { calories: { text: "300", atWeight: undefined } });
});

test("editing the weight rescales a corrected value without accumulating rounding", () => {
  const edit = { text: "9,5", atWeight: 200 };

  assert.equal(nutrientAtWeight(edit, 300, "protein_grams"), "14.3");
  assert.equal(nutrientAtWeight(edit, 400, "protein_grams"), "19");
  assert.equal(nutrientAtWeight(edit, 200, "protein_grams"), "9,5");
});

test("meal totals distinguish entries missing macros from a known zero", () => {
  assert.deepEqual(sumMealMacro([{}, { fat_grams: 0 }, { fat_grams: 8 }], "fat_grams"), { total: 8, missing: 1 });
});

test("macro goals follow the profile and can be overridden independently", () => {
  const user = {
    weight: 75, height: 175, gender: "Male", goal: "LoseWeight", physical_activity: "Low",
    date_of_birth: new Date(1990, 0, 1).getTime() / 1000,
  };
  const today = new Date(2027, 0, 1);

  assert.deepEqual(resolveMacroGoals(user, 2000, today), { protein_grams: 120, fat_grams: 60, carb_grams: 245 });
  assert.deepEqual(resolveMacroGoals({ ...user, macro_goals: { protein_grams: 130 } }, 2000, today), { protein_grams: 130, fat_grams: 60, carb_grams: 235 });
});
