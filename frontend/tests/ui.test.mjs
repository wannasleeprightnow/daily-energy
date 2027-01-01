import assert from "node:assert/strict";
import test from "node:test";

import { entryErrors, profileErrors, localEntryDate } from "../src/lib/formValidation.ts";
import { usableViewportHeight } from "../src/lib/viewport.ts";

const meal = {
  isFood: true, title: "Овсянка", hasPhoto: false, date: "2027-01-15", hour: 12, minute: 30,
  duration: 30, calories: 300, weight: undefined, macros: {}, scaleUnconfirmed: false, staleEstimate: false,
};

test("inline entry date uses local time and rejects rollover dates", () => {
  const date = localEntryDate("2027-01-15", 12, 30);

  assert.equal(date.getFullYear(), 2027);
  assert.equal(date.getMonth(), 0);
  assert.equal(date.getDate(), 15);
  assert.equal(date.getHours(), 12);
  assert.equal(localEntryDate("2027-02-30", 12, 30), null);
  assert.equal(localEntryDate("", 12, 30), null);
  assert.equal(localEntryDate("2027-01-15", 24, 0), null);
});

test("recognition permits photo without title or weight; saving requires a title", () => {
  assert.deepEqual(entryErrors({ ...meal, title: "", hasPhoto: true }, "estimate"), {});
  assert.ok(entryErrors({ ...meal, title: "", hasPhoto: true }, "save").title);
  assert.deepEqual(entryErrors(meal, "save"), {});
});

test("entry validation keeps unknown macros distinct from zero and identifies each bad field", () => {
  assert.deepEqual(entryErrors({ ...meal, macros: { fat_grams: 0 } }, "save"), {});
  const errors = entryErrors({ ...meal, weight: NaN, calories: 0, macros: { fat_grams: -1 }, scaleUnconfirmed: true }, "save");
  assert.ok(errors.weight);
  assert.ok(errors.calories);
  assert.ok(errors.fat_grams);
  assert.ok(errors.scale);
});

test("activity duration and stale estimates have field errors", () => {
  assert.ok(entryErrors({ ...meal, isFood: false, duration: 0 }, "estimate").duration);
  assert.ok(entryErrors({ ...meal, isFood: false, staleEstimate: true }, "save").duration);
});

test("profile errors identify invalid macro targets independently", () => {
  assert.deepEqual(profileErrors("Александр", { protein_grams: "", fat_grams: "0", carb_grams: "1001" }), {
    fat_grams: "Укажи целое число от 1 до 1000 г или оставь поле пустым.",
    carb_grams: "Укажи целое число от 1 до 1000 г или оставь поле пустым.",
  });
  assert.ok(profileErrors("  ", {}).name);
  assert.deepEqual(profileErrors("Анна", { protein_grams: "125" }), {});
});

test("viewport uses the visible height without subtracting keyboard twice or treating zoom as a keyboard", () => {
  assert.equal(usableViewportHeight(800, 780, 480), 480);
  assert.equal(usableViewportHeight(800, 0, undefined), 800);
  assert.equal(usableViewportHeight(800, 780, 390, 2), 780);
  assert.equal(usableViewportHeight(800, undefined, 0), 800);
});
