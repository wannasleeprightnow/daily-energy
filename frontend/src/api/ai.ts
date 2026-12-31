import type {
  ActivityCaloriesRequest,
  CaloriesRequest,
  CaloriesResponse,
  MealEstimate,
} from "./types";

import { http } from "./client";

export async function estimateMeal(
  description: string,
  weight: number | undefined,
  photo: Blob | null,
  signal: AbortSignal,
): Promise<MealEstimate | null> {
  const options = { timeout: 50000, signal };

  if (!photo) {
    const { data } = await http.post<MealEstimate | null>("/api/ai/meal", {
      description,
      weight_grams: weight,
    }, options);

    return data;
  }

  const form = new FormData();

  form.append("photo", photo, "meal.jpg");
  form.append("description", description);
  if (weight !== undefined) form.append("weight_grams", String(weight));

  const { data } = await http.post<MealEstimate | null>("/api/ai/meal", form, {
    ...options,
    headers: { "Content-Type": undefined },
  });

  return data;
}

/** POST /api/ai/calories — estimate the calorie count for a food title. */
export async function estimateCalories(
  req: CaloriesRequest,
): Promise<CaloriesResponse> {
  const { data } = await http.post<CaloriesResponse>("/api/ai/calories", req);

  return data;
}

/** POST /api/ai/activity-calories — approximate calories for an activity session. */
export async function estimateActivityCalories(
  req: ActivityCaloriesRequest,
): Promise<CaloriesResponse> {
  const { data } = await http.post<CaloriesResponse>(
    "/api/ai/activity-calories",
    req,
  );

  return data;
}
